-- 0002_rls_and_functions.sql
-- Clients (anon, authenticated) get no table access. Every read and write goes
-- through a security-definer function that checks auth.uid() and the caller's role.

alter table public.app_config     enable row level security;
alter table public.cancel_reasons enable row level security;
alter table public.profiles       enable row level security;
alter table public.orders         enable row level security;
alter table public.ratings        enable row level security;
alter table public.order_events   enable row level security;
alter table public.admin_actions  enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;

-- ---------- internal helpers (not granted to clients) ----------

create or replace function public._me()
returns public.profiles
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid();
  if not found then raise exception 'Sign in and register first'; end if;
  return p;
end $$;

create or replace function public._cfg(k text) returns numeric
language sql stable set search_path = public as $$
  select value from public.app_config where key = k
$$;

create or replace function public._gen_pin() returns text
language sql volatile set search_path = public, extensions, pg_temp as $$
  select lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0')
$$;

create or replace function public._km(a_lat float8, a_lng float8, b_lat float8, b_lng float8) returns float8
language sql immutable as $$
  select 6371 * 2 * asin(sqrt(
    power(sin(radians(b_lat - a_lat) / 2), 2) +
    cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2)))
$$;

create or replace function public._log(p_order uuid, p_actor text, p_actor_id uuid, p_event text) returns void
language sql set search_path = public as $$
  insert into public.order_events (order_id, actor, actor_id, event) values (p_order, p_actor, p_actor_id, p_event)
$$;

-- Ends an order and erases contact, location and PIN fields.
create or replace function public._finish(p_id uuid, p_status text, p_actor text, p_reason text, p_by text) returns void
language plpgsql set search_path = public as $$
begin
  update public.orders
     set status = p_status, reason = p_reason, cancelled_by = p_by, ended_at = now(),
         customer_phone = null, customer_name = null, lat = null, lng = null, pin = null
   where id = p_id;
  perform public._log(p_id, p_actor, null, p_status || coalesce(': ' || p_reason, ''));
end $$;

create or replace function public._log_json(p_id uuid) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', extract(epoch from e.occurred_at), 'actor', e.actor, 'event', e.event)
                  order by e.occurred_at), '[]'::jsonb)
  from public.order_events e where e.order_id = p_id
$$;

create or replace function public._reasons(p_role text, o public.orders) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', c.key, 'label', c.label) order by c.label), '[]'::jsonb)
  from public.cancel_reasons c
  where c.role = p_role
    and o.status = any (c.statuses)
    and (not c.after_buffer_only or (o.status = 'ARRIVED' and now() > o.buffer_deadline))
$$;

create or replace function public._history(o public.orders) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', o.id, 'bags', o.bags, 'price', o.price_ngn, 'status', o.status,
    'address', o.house_no || ', ' || o.street,
    'createdAt', extract(epoch from o.created_at), 'reason', o.reason,
    'bagsConfirmed', o.bags_confirmed,
    'supplier', (select jsonb_build_object('fullName', pr.full_name, 'company', pr.company)
                 from public.profiles pr where pr.id = o.supplier_id),
    'rating', (select r.stars from public.ratings r where r.order_id = o.id))
$$;

create or replace function public._customer_view(o public.orders) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare v_sup jsonb;
begin
  -- Supplier name and rating after acceptance; supplier phone only while the job is live.
  select jsonb_build_object(
           'fullName', pr.full_name, 'company', pr.company,
           'phone', case when o.status in ('ACCEPTED','EN_ROUTE','ARRIVED') then pr.phone end,
           'rating', (select jsonb_build_object('avg', round(avg(r.stars), 1), 'count', count(*))
                      from public.ratings r where r.supplier_id = pr.id))
    into v_sup
    from public.profiles pr where pr.id = o.supplier_id;

  return jsonb_build_object(
    'id', o.id, 'bags', o.bags, 'price', o.price_ngn, 'status', o.status,
    'address', o.house_no || ', ' || o.street, 'landmark', o.landmark, 'accessNote', o.access_note,
    'createdAt', extract(epoch from o.created_at),
    'acceptDeadline', extract(epoch from o.accept_deadline),
    'supplyDeadline', extract(epoch from o.supply_deadline),
    'bufferDeadline', extract(epoch from o.buffer_deadline),
    'bufferExpired', o.status = 'ARRIVED' and now() > o.buffer_deadline,
    'reason', o.reason, 'bagsConfirmed', o.bags_confirmed,
    'pin', case when o.status in ('ACCEPTED','EN_ROUTE','ARRIVED') and not o.pin_locked then o.pin end,
    'pinLocked', o.pin_locked,
    'canRegen', o.status = 'ARRIVED' and o.pin_locked and o.pin_regens < 1 and now() <= o.buffer_deadline,
    'triesLeft', greatest(0, public._cfg('max_pin_tries') - o.pin_attempts),
    'cancelReasons', public._reasons('customer', o),
    'supplier', v_sup,
    'rated', exists (select 1 from public.ratings r where r.order_id = o.id),
    'log', public._log_json(o.id));
end $$;

-- Supplier view. Street and landmark only until accepted; house number, phone and access note only while live.
create or replace function public._supplier_view(o public.orders) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare v_live boolean := o.status in ('ACCEPTED','EN_ROUTE','ARRIVED');
begin
  return jsonb_build_object(
    'id', o.id, 'bags', o.bags, 'price', o.price_ngn, 'status', o.status, 'landmark', o.landmark,
    'address', case when v_live then o.house_no || ', ' || o.street else o.street end,
    'customerName', case when v_live then o.customer_name end,
    'phone', case when v_live then o.customer_phone end,
    'accessNote', case when v_live then o.access_note else '' end,
    'lat', case when v_live then o.lat end,
    'lng', case when v_live then o.lng end,
    'supplyDeadline', extract(epoch from o.supply_deadline),
    'bufferDeadline', extract(epoch from o.buffer_deadline),
    'bufferExpired', o.status = 'ARRIVED' and now() > o.buffer_deadline,
    'pinLocked', o.pin_locked,
    'triesLeft', greatest(0, public._cfg('max_pin_tries') - o.pin_attempts),
    'cancelReasons', public._reasons('supplier', o),
    'log', public._log_json(o.id));
end $$;

-- ---------- account ----------

create or replace function public.register_profile(
  p_role text, p_full_name text, p_company text, p_phone text,
  p_house_no text, p_street text, p_consent boolean)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare ph text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_consent is not true then raise exception 'Please accept the terms and privacy notice'; end if;
  if p_role not in ('customer', 'supplier') then raise exception 'Choose customer or supplier'; end if;

  ph := regexp_replace(coalesce(p_phone, ''), '[\s\-().]', '', 'g');
  if ph ~ '^0[0-9]{10}$' then ph := '+234' || substr(ph, 2); end if;
  if ph !~ '^\+234[0-9]{10}$' then raise exception 'Enter a valid Nigerian phone number'; end if;

  if p_role = 'customer' then
    if char_length(trim(coalesce(p_house_no, ''))) = 0 or char_length(trim(p_house_no)) > 20 then
      raise exception 'Enter your house number';
    end if;
    if char_length(trim(coalesce(p_street, ''))) < 3 then raise exception 'Enter your street and area'; end if;
  else
    if array_length(regexp_split_to_array(trim(coalesce(p_full_name, '')), '\s+'), 1) < 2 then
      raise exception 'Enter your full name (first and last name)';
    end if;
    if char_length(trim(coalesce(p_company, ''))) < 2 then raise exception 'Enter company name'; end if;
  end if;

  begin
    insert into public.profiles (id, role, full_name, company, phone, house_no, street, consent_at, consent_version)
    values (auth.uid(), p_role, trim(coalesce(p_full_name, '')), trim(coalesce(p_company, '')), ph,
            trim(coalesce(p_house_no, '')), trim(coalesce(p_street, '')), now(), '2026-10');
  exception when unique_violation then
    raise exception 'This account or phone number is already registered';
  end;
end $$;

create or replace function public.my_profile() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('role', p.role, 'fullName', p.full_name, 'company', p.company, 'phone', p.phone,
                            'houseNo', p.house_no, 'street', p.street, 'online', p.online)
  from public.profiles p where p.id = auth.uid()
$$;

create or replace function public.set_online(p_online boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles;
begin
  p := public._me();
  if p.role <> 'supplier' then raise exception 'Supplier accounts only'; end if;
  update public.profiles set online = coalesce(p_online, false) where id = p.id;
end $$;

-- ---------- customer ----------

create or replace function public.request_order(p_bags int, p_landmark text, p_access_note text,
                                                p_lat float8, p_lng float8)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; v_id uuid; v_lm text := trim(coalesce(p_landmark, ''));
begin
  p := public._me();
  if p.role <> 'customer' then raise exception 'Only customers can request water'; end if;
  if exists (select 1 from public.orders
             where customer_id = p.id and status in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED')) then
    raise exception 'You already have an active request';
  end if;
  if p_bags is null or p_bags < public._cfg('min_bags') or p_bags > public._cfg('max_bags') then
    raise exception 'Minimum is % bags', public._cfg('min_bags')::int;
  end if;
  if char_length(v_lm) < 3 then raise exception 'Add a landmark (e.g. opposite the yellow gate)'; end if;
  if (select count(*) from public.orders
      where customer_id = p.id and created_at > now() - interval '1 hour') >= public._cfg('order_rate_per_hour') then
    raise exception 'Too many requests this hour. Try again later.';
  end if;

  insert into public.orders (customer_id, bags, price_ngn, landmark, access_note, house_no, street,
                             customer_phone, customer_name, lat, lng, accept_deadline)
  values (p.id, p_bags, p_bags * public._cfg('price_per_bag')::int, v_lm,
          left(trim(coalesce(p_access_note, '')), 200), p.house_no, p.street,
          p.phone, nullif(p.full_name, ''),
          case when p_lat between 3 and 15 then p_lat end,
          case when p_lng between 2 and 16 then p_lng end,
          now() + make_interval(secs => public._cfg('accept_ttl')::float8))
  returning id into v_id;

  perform public._log(v_id, 'customer', p.id, 'REQUESTED');
  return v_id;
end $$;

create or replace function public.customer_status() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders; v_hist jsonb;
begin
  p := public._me();
  select * into o from public.orders
   where customer_id = p.id and not customer_done
   order by created_at desc limit 1;

  select coalesce(jsonb_agg(s.v order by s.c desc), '[]'::jsonb) into v_hist
  from (select public._history(x) as v, x.created_at as c
        from public.orders x
        where x.customer_id = p.id
          and x.status in ('DELIVERED','CANCELLED','EXPIRED')
          and x.id is distinct from o.id
        order by x.created_at desc limit 10) s;

  return jsonb_build_object(
    'order', case when o.id is null then null else public._customer_view(o) end,
    'history', v_hist,
    'profile', jsonb_build_object('address', p.house_no || ', ' || p.street, 'fullName', p.full_name));
end $$;

create or replace function public.cancel_order(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders; r public.cancel_reasons;
begin
  p := public._me();
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if (p.role = 'customer' and o.customer_id <> p.id) or (p.role = 'supplier' and o.supplier_id is distinct from p.id) then
    raise exception 'Not your order';
  end if;
  if o.status not in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED') then raise exception 'Order already ended'; end if;

  select * into r from public.cancel_reasons where key = p_reason and role = p.role;
  if not found or not (o.status = any (r.statuses)) then
    raise exception 'That reason is not available at this stage';
  end if;
  if r.after_buffer_only and not (o.status = 'ARRIVED' and now() > o.buffer_deadline) then
    raise exception 'Handover time has not ended yet';
  end if;

  perform public._finish(o.id, 'CANCELLED', p.role, r.label, p.role);
end $$;

create or replace function public.regenerate_pin(p_order uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders;
begin
  p := public._me();
  select * into o from public.orders where id = p_order for update;
  if not found or o.customer_id <> p.id then raise exception 'Not your order'; end if;
  if o.status <> 'ARRIVED' or not o.pin_locked then raise exception 'PIN is not locked'; end if;
  if now() > o.buffer_deadline then raise exception 'Handover time has ended. Cancel the order instead.'; end if;
  if o.pin_regens >= 1 then raise exception 'PIN already regenerated once. Contact support for review.'; end if;

  update public.orders
     set pin = public._gen_pin(), pin_regens = pin_regens + 1, pin_attempts = 0, pin_locked = false
   where id = o.id;
  perform public._log(o.id, 'customer', p.id, 'PIN regenerated');
end $$;

create or replace function public.confirm_bags(p_order uuid, p_bags int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders;
begin
  p := public._me();
  select * into o from public.orders where id = p_order for update;
  if not found or o.customer_id <> p.id then raise exception 'Not your order'; end if;
  if o.status <> 'DELIVERED' or o.bags_confirmed is not null then raise exception 'Cannot confirm'; end if;
  if p_bags is null or p_bags < 0 or p_bags > 200 then raise exception 'Invalid number of bags'; end if;

  update public.orders set bags_confirmed = p_bags where id = o.id;
  perform public._log(o.id, 'customer', p.id,
    'Confirmed ' || p_bags || ' of ' || o.bags || ' bags received' || case when p_bags <> o.bags then ' (MISMATCH)' else '' end);
end $$;

create or replace function public.rate_order(p_order uuid, p_stars int, p_tag text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders;
begin
  p := public._me();
  select * into o from public.orders
   where id = p_order and customer_id = p.id and status = 'DELIVERED';
  if not found then raise exception 'Cannot rate this order'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Choose 1 to 5 stars'; end if;
  if exists (select 1 from public.ratings where order_id = o.id) then raise exception 'Already rated'; end if;

  insert into public.ratings (order_id, supplier_id, customer_id, stars, tag)
  values (o.id, o.supplier_id, p.id, p_stars, p_tag);
  perform public._log(o.id, 'customer', p.id, 'Rated ' || p_stars || '/5' || coalesce(' (' || p_tag || ')', ''));
end $$;

create or replace function public.dismiss_order(p_order uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders;
begin
  p := public._me();
  select * into o from public.orders where id = p_order for update;
  if not found or o.customer_id <> p.id then raise exception 'Not your order'; end if;
  if o.status not in ('DELIVERED','CANCELLED','EXPIRED') then raise exception 'Order is still active'; end if;
  update public.orders set customer_done = true where id = o.id;
end $$;

-- ---------- supplier ----------

create or replace function public.supplier_board(p_lat float8 default null, p_lng float8 default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p public.profiles;
  v_start timestamptz := (date_trunc('day', now() at time zone 'Africa/Lagos')) at time zone 'Africa/Lagos';
  v_cnt bigint; v_val bigint; v_avg numeric; v_rc bigint;
  v_open jsonb := '[]'::jsonb; v_jobs jsonb;
begin
  p := public._me();
  if p.role <> 'supplier' then raise exception 'Supplier accounts only'; end if;

  select count(*), coalesce(sum(price_ngn), 0) into v_cnt, v_val
    from public.orders where supplier_id = p.id and status = 'DELIVERED' and not support_completed and ended_at >= v_start;
  select round(avg(stars), 1), count(*) into v_avg, v_rc from public.ratings where supplier_id = p.id;

  if p.online then
    -- Distance is rounded to whole km, and coordinates are never returned.
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', o.id, 'bags', o.bags, 'price', o.price_ngn, 'street', o.street, 'landmark', o.landmark,
             'acceptDeadline', extract(epoch from o.accept_deadline),
             'distanceKm', case when p_lat is null or o.lat is null then null
                                else round(public._km(p_lat, p_lng, o.lat, o.lng)::numeric) end)
           order by o.created_at), '[]'::jsonb)
      into v_open
      from public.orders o
     where o.status = 'REQUESTED' and o.accept_deadline > now();
  end if;

  select coalesce(jsonb_agg(s.v order by s.c desc), '[]'::jsonb) into v_jobs
  from (select public._supplier_view(o) as v, o.created_at as c
        from public.orders o where o.supplier_id = p.id
        order by o.created_at desc limit 15) s;

  return jsonb_build_object(
    'online', p.online,
    'stats', jsonb_build_object('deliveredToday', v_cnt, 'valueToday', v_val, 'avg', v_avg, 'count', v_rc),
    'open', v_open,
    'jobs', v_jobs);
end $$;

create or replace function public.accept_order(p_order uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders;
begin
  p := public._me();
  if p.role <> 'supplier' then raise exception 'Only suppliers can accept requests'; end if;
  if not p.online then raise exception 'Go online to accept requests'; end if;

  -- Row lock serialises concurrent accepts: exactly one supplier wins.
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status <> 'REQUESTED' or o.accept_deadline <= now() then
    raise exception 'Request no longer available';
  end if;

  update public.orders
     set supplier_id = p.id, status = 'ACCEPTED', accepted_at = now(),
         supply_deadline = now() + make_interval(secs => public._cfg('supply_ttl')::float8),
         pin = public._gen_pin()
   where id = o.id;
  perform public._log(o.id, 'supplier', p.id, 'ACCEPTED');
end $$;

create or replace function public.start_trip(p_order uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders;
begin
  p := public._me();
  select * into o from public.orders where id = p_order for update;
  if not found or o.supplier_id is distinct from p.id then raise exception 'Not your order'; end if;
  if o.status <> 'ACCEPTED' then raise exception 'Cannot start trip'; end if;
  if now() > o.supply_deadline then raise exception 'Supply time has ended'; end if;

  update public.orders set status = 'EN_ROUTE' where id = o.id;
  perform public._log(o.id, 'supplier', p.id, 'EN_ROUTE');
end $$;

create or replace function public.mark_arrived(p_order uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders;
begin
  p := public._me();
  select * into o from public.orders where id = p_order for update;
  if not found or o.supplier_id is distinct from p.id then raise exception 'Not your order'; end if;
  if o.status <> 'EN_ROUTE' then raise exception 'Start the trip first'; end if;
  if now() > o.supply_deadline then raise exception 'Supply time has ended'; end if;

  update public.orders
     set status = 'ARRIVED', arrived_at = now(),
         buffer_deadline = now() + make_interval(secs => public._cfg('buffer_ttl')::float8)
   where id = o.id;
  perform public._log(o.id, 'supplier', p.id, 'ARRIVED');
end $$;

-- Returns jsonb rather than raising on a wrong PIN, so the attempt counter is saved.
create or replace function public.verify_pin(p_order uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders; v_max int := public._cfg('max_pin_tries')::int; v_left int;
begin
  p := public._me();
  if p.role <> 'supplier' then raise exception 'Only suppliers verify PINs'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found or o.supplier_id is distinct from p.id then raise exception 'Not your order'; end if;
  if o.status <> 'ARRIVED' then raise exception 'Mark arrived first'; end if;
  if now() > o.buffer_deadline then raise exception 'Handover time has ended. Cancel the order instead.'; end if;
  if o.pin_locked then raise exception 'PIN locked. Customer must regenerate it or contact support.'; end if;
  if (select count(*) from public.order_events e
      where e.actor_id = p.id and e.event like 'PIN failed%' and e.occurred_at > now() - interval '1 hour')
     >= public._cfg('pin_fail_per_hour') then
    raise exception 'Too many wrong PINs. Try again later.';
  end if;

  if p_pin = o.pin then
    perform public._finish(o.id, 'DELIVERED', 'supplier', null, null);
    return jsonb_build_object('ok', true);
  end if;

  v_left := v_max - (o.pin_attempts + 1);
  update public.orders
     set pin_attempts = pin_attempts + 1, pin_locked = (pin_attempts + 1 >= v_max)
   where id = o.id;
  perform public._log(o.id, 'supplier', p.id, 'PIN failed (attempt ' || (o.pin_attempts + 1) || '/' || v_max || ')');

  if v_left <= 0 then
    perform public._log(o.id, 'system', null, 'PIN locked');
    return jsonb_build_object('ok', false, 'error', 'Wrong PIN. Locked.');
  end if;
  return jsonb_build_object('ok', false, 'error', 'Wrong PIN. ' || v_left || ' attempt(s) left.');
end $$;

-- ---------- timers and retention (run by pg_cron, not by clients) ----------

create or replace function public.expire_orders() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.orders; n int := 0;
begin
  for r in
    select * from public.orders
     where (status = 'REQUESTED' and accept_deadline <= now())
        or (status in ('ACCEPTED','EN_ROUTE') and supply_deadline <= now())
        or (status = 'ARRIVED' and buffer_deadline + make_interval(secs => public._cfg('abandon_after')::float8) <= now())
    for update skip locked
  loop
    if r.status = 'REQUESTED' then
      perform public._finish(r.id, 'EXPIRED', 'system', 'No supplier accepted in time', null);
    elsif r.status in ('ACCEPTED','EN_ROUTE') then
      perform public._finish(r.id, 'CANCELLED', 'system', 'Supplier did not arrive within the supply time', 'system');
    else
      perform public._finish(r.id, 'EXPIRED', 'system', 'Handover abandoned after buffer expired', null);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Deletes orders past retention. Ratings are kept (no foreign key to orders).
create or replace function public.purge_old_data() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  delete from public.orders
   where ended_at is not null
     and ended_at < now() - make_interval(days => public._cfg('retention_days')::int);
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- grants: only these are callable by signed-in users ----------

grant execute on function
  public.register_profile(text, text, text, text, text, text, boolean),
  public.my_profile(),
  public.set_online(boolean),
  public.request_order(int, text, text, float8, float8),
  public.customer_status(),
  public.cancel_order(uuid, text),
  public.regenerate_pin(uuid),
  public.confirm_bags(uuid, int),
  public.rate_order(uuid, int, text),
  public.dismiss_order(uuid),
  public.supplier_board(float8, float8),
  public.accept_order(uuid),
  public.start_trip(uuid),
  public.mark_arrived(uuid),
  public.verify_pin(uuid, text)
to authenticated;
