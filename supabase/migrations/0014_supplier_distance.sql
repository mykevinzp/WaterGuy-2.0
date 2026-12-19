-- 0014_supplier_distance.sql
-- The supplier board measures distance from the supplier's stored location (fresh for 2 hours),
-- so the acceptance card shows distance without the app sending coordinates.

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
