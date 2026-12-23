-- 0019_recipient_address.sql
-- Ordering for someone else takes a typed delivery address (house number and street)
-- instead of one of the orderer's saved addresses.

drop function if exists public.request_order_at(int, text, text, float8, float8, uuid, text, text);

create or replace function public.request_order_at(p_bags int, p_landmark text, p_access_note text,
                                                   p_lat float8, p_lng float8,
                                                   p_address uuid default null,
                                                   p_recipient_name text default null,
                                                   p_recipient_phone text default null,
                                                   p_recipient_house text default null,
                                                   p_recipient_street text default null)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; a public.saved_addresses; c record; v_id uuid; v_lm text := trim(coalesce(p_landmark, ''));
  v_rname text := trim(coalesce(p_recipient_name, '')); v_rphone text := regexp_replace(coalesce(p_recipient_phone, ''), '[\s\-().]', '', 'g');
  v_other boolean := (p_recipient_name is not null or p_recipient_phone is not null);
  v_house text; v_street text;
begin
  p := public._me();
  if p.role <> 'customer' then raise exception 'Only customers can request water'; end if;
  perform 1 from public.profiles where id = p.id for update;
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

  if v_other then
    if char_length(v_rname) < 2 or char_length(v_rname) > 60 then raise exception 'Enter the recipient''s name'; end if;
    if v_rphone ~ '^0[0-9]{10}$' then v_rphone := '+234' || substr(v_rphone, 2); end if;
    if v_rphone !~ '^\+234[0-9]{10}$' then raise exception 'Enter a valid Nigerian phone number for the recipient'; end if;
  else
    v_rname := nullif(p.full_name, '');
    v_rphone := p.phone;
  end if;

  if v_other and (p_recipient_house is not null or p_recipient_street is not null) then
    -- Typed delivery address for the recipient, validated like a saved address.
    select * into c from public._check_address('Recipient', p_recipient_house, p_recipient_street);
    v_house := c.house_no;
    v_street := c.street;
  else
    -- Your saved address (the default when none is picked).
    select * into a from public.saved_addresses where id = p_address and owner_id = p.id;
    if not found then raise exception 'Choose one of your saved addresses'; end if;
    v_house := a.house_no;
    v_street := a.street;
  end if;

  insert into public.orders (customer_id, bags, price_ngn, landmark, access_note, house_no, street,
                             customer_phone, customer_name, lat, lng, accept_deadline, ordered_for_other)
  values (p.id, p_bags, p_bags * public._cfg('price_per_bag')::int, v_lm,
          left(trim(coalesce(p_access_note, '')), 200), v_house, v_street,
          v_rphone, v_rname,
          case when p_lat between 3 and 15 then p_lat end,
          case when p_lng between 2 and 16 then p_lng end,
          now() + make_interval(secs => public._cfg('accept_ttl')::float8), v_other)
  returning id into v_id;

  perform public._log(v_id, 'customer', p.id, 'REQUESTED');
  return v_id;
end $$;

revoke all on function public.request_order_at(int, text, text, float8, float8, uuid, text, text, text, text) from public, anon;
grant execute on function public.request_order_at(int, text, text, float8, float8, uuid, text, text, text, text) to authenticated;
