-- 0015: UI support.
-- 1) Customer view includes their own saved coordinates (for "Share my location").
-- 2) Supplier board lists requests another supplier took in the last 10 minutes ("Taken by another supplier").
--    Only bags, street, price and rounded distance are returned. No supplier identity or coordinates.

create or replace function public._customer_view(o public.orders) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare v_sup jsonb;
begin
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
    'lat', o.lat, 'lng', o.lng,
    'createdAt', extract(epoch from o.created_at),
    'acceptDeadline', extract(epoch from o.accept_deadline),
    'supplyDeadline', extract(epoch from o.supply_deadline),
    'bufferDeadline', extract(epoch from o.buffer_deadline),
    'bufferExpired', o.status = 'ARRIVED' and now() > o.buffer_deadline,
    'reason', o.reason, 'bagsConfirmed', o.bags_confirmed,
    'pin', case when o.status in ('ACCEPTED','EN_ROUTE','ARRIVED') and not o.pin_locked then public._open_pin(o.pin) end,
    'pinLocked', o.pin_locked,
    'canRegen', o.status = 'ARRIVED' and o.pin_locked and o.pin_regens < 1 and now() <= o.buffer_deadline,
    'triesLeft', greatest(0, public._cfg('max_pin_tries') - o.pin_attempts),
    'cancelReasons', public._reasons('customer', o),
    'supplier', v_sup,
    'rated', exists (select 1 from public.ratings r where r.order_id = o.id),
    'log', public._log_json(o.id));
end $$;

create or replace function public.supplier_board(p_lat float8 default null, p_lng float8 default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p public.profiles;
  v_start timestamptz := (date_trunc('day', now() at time zone 'Africa/Lagos')) at time zone 'Africa/Lagos';
  v_cnt bigint; v_val bigint; v_avg numeric; v_rc bigint;
  v_open jsonb := '[]'::jsonb; v_taken jsonb := '[]'::jsonb; v_jobs jsonb;
begin
  p := public._me();
  if p.role <> 'supplier' then raise exception 'Supplier accounts only'; end if;

  -- Use the stored location when the app did not send one.
  if p_lat is null and p.loc_lat is not null and p.loc_at > now() - interval '2 hours' then
    p_lat := p.loc_lat;
    p_lng := p.loc_lng;
  end if;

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

    -- Requests another supplier accepted in the last 10 minutes.
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', o.id, 'bags', o.bags, 'price', o.price_ngn, 'street', o.street,
             'takenAt', extract(epoch from o.accepted_at),
             'distanceKm', case when p_lat is null or o.lat is null then null
                                else round(public._km(p_lat, p_lng, o.lat, o.lng)::numeric) end)
           order by o.accepted_at desc), '[]'::jsonb)
      into v_taken
      from (select * from public.orders
             where supplier_id <> p.id and accepted_at is not null
               and accepted_at > now() - interval '10 minutes'
             order by accepted_at desc limit 5) o;
  end if;

  select coalesce(jsonb_agg(s.v order by s.c desc), '[]'::jsonb) into v_jobs
  from (select public._supplier_view(o) as v, o.created_at as c
        from public.orders o where o.supplier_id = p.id
        order by o.created_at desc limit 15) s;

  return jsonb_build_object(
    'online', p.online,
    'stats', jsonb_build_object('deliveredToday', v_cnt, 'valueToday', v_val, 'avg', v_avg, 'count', v_rc),
    'open', v_open,
    'taken', v_taken,
    'jobs', v_jobs);
end $$;
