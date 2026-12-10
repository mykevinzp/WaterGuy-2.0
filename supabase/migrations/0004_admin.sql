-- 0004_admin.sql
-- Admin dashboard functions. Only accounts with role = 'admin' can call them.
-- Make someone an admin by hand in the SQL editor:
--   update public.profiles set role = 'admin' where phone = '+2348000000000';
-- Admin accounts can't be created through the app.

create or replace function public._require_admin() returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Admins only';
  end if;
end $$;

create or replace function public._require_reason(p_reason text) returns text
language plpgsql immutable as $$
begin
  if char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Enter a reason for the audit log';
  end if;
  return trim(p_reason);
end $$;

-- Flags shown to admins. These are signals to review, not punishments.
create or replace function public._flags(o public.orders) returns text[]
language sql stable set search_path = public as $$
  select array_remove(array[
    case when o.status in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED') and o.pin_locked then 'PIN_LOCKED' end,
    case when o.status in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED') and o.pin_attempts >= 2 then 'MANY_PIN_FAILS' end,
    case when o.bags_confirmed is not null and o.bags_confirmed <> o.bags then 'BAG_MISMATCH' end,
    case when o.status = 'DELIVERED' and o.arrived_at is not null
              and o.ended_at - o.arrived_at < interval '30 seconds' and not o.support_completed then 'FAST_PIN' end,
    case when o.status = 'ARRIVED' and now() > o.buffer_deadline then 'BUFFER_EXPIRED' end,
    case when o.support_completed then 'SUPPORT_COMPLETED' end
  ]::text[], null)
$$;

create or replace function public._admin_row(o public.orders) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', o.id, 'status', o.status, 'bags', o.bags, 'price', o.price_ngn,
    'createdAt', extract(epoch from o.created_at),
    'flags', to_jsonb(public._flags(o)),
    'address', o.house_no || ', ' || o.street, 'landmark', o.landmark,
    'customerPhone', case when o.status in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED') then o.customer_phone end,
    'supplier', (select pr.full_name || ' · ' || pr.company from public.profiles pr where pr.id = o.supplier_id),
    'supplierPhone', case when o.status in ('ACCEPTED','EN_ROUTE','ARRIVED') then
                       (select pr.phone from public.profiles pr where pr.id = o.supplier_id) end,
    'reason', o.reason,
    'log', public._log_json(o.id))
$$;

create or replace function public.admin_summary() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_total int; v_acc int; v_del int; v_canc int; v_exp int; v_flagged int;
  v_med numeric; v_avg numeric; v_reasons jsonb; v_rows jsonb;
begin
  perform public._require_admin();

  select count(*), count(accepted_at), count(*) filter (where status = 'DELIVERED'),
         count(*) filter (where status = 'CANCELLED'), count(*) filter (where status = 'EXPIRED')
    into v_total, v_acc, v_del, v_canc, v_exp
    from public.orders;

  select percentile_cont(0.5) within group (order by extract(epoch from ended_at - accepted_at) / 60)
    into v_med
    from public.orders where status = 'DELIVERED' and accepted_at is not null;

  select round(avg(stars), 1) into v_avg from public.ratings;

  select coalesce(jsonb_object_agg(s.reason, s.n), '{}'::jsonb) into v_reasons
  from (select reason, count(*) as n from public.orders
        where status = 'CANCELLED' and reason is not null group by reason) s;

  select count(*) into v_flagged from public.orders o where cardinality(public._flags(o)) > 0;

  select coalesce(jsonb_agg(s.v order by s.c desc), '[]'::jsonb) into v_rows
  from (select public._admin_row(o) as v, o.created_at as c
        from public.orders o order by o.created_at desc limit 100) s;

  return jsonb_build_object(
    'metrics', jsonb_build_object(
      'total', v_total,
      'acceptedPct', case when v_total > 0 then round(100.0 * v_acc / v_total) end,
      'deliveredPct', case when v_total > 0 then round(100.0 * v_del / v_total) end,
      'medianDeliveryMin', round(v_med, 1),
      'cancelled', v_canc, 'expired', v_exp,
      'avgRating', v_avg, 'flagged', v_flagged,
      'cancelReasons', v_reasons),
    'orders', v_rows);
end $$;

create or replace function public.admin_unlock_pin(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders; v_reason text := public._require_reason(p_reason); v_admin uuid := auth.uid();
begin
  perform public._require_admin();
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status <> 'ARRIVED' or not o.pin_locked then raise exception 'PIN is not locked'; end if;

  update public.orders set pin = public._gen_pin(), pin_attempts = 0, pin_locked = false where id = o.id;
  insert into public.admin_actions (order_id, admin_id, action, reason) values (o.id, v_admin, 'UNLOCK_PIN', v_reason);
  perform public._log(o.id, 'support', null, 'PIN reset by support');
end $$;

create or replace function public.admin_complete(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders; v_reason text := public._require_reason(p_reason); v_admin uuid := auth.uid();
begin
  perform public._require_admin();
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status <> 'ARRIVED' then raise exception 'Only an arrived order can be completed'; end if;

  perform public._finish(o.id, 'DELIVERED', 'support', null, null);
  update public.orders set support_completed = true where id = o.id;
  insert into public.admin_actions (order_id, admin_id, action, reason) values (o.id, v_admin, 'COMPLETE', v_reason);
end $$;

create or replace function public.admin_cancel(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders; v_reason text := public._require_reason(p_reason); v_admin uuid := auth.uid();
begin
  perform public._require_admin();
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status not in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED') then raise exception 'Order already ended'; end if;

  perform public._finish(o.id, 'CANCELLED', 'support', 'Cancelled by support', 'support');
  insert into public.admin_actions (order_id, admin_id, action, reason) values (o.id, v_admin, 'CANCEL', v_reason);
end $$;

grant execute on function
  public.admin_summary(),
  public.admin_unlock_pin(uuid, text),
  public.admin_complete(uuid, text),
  public.admin_cancel(uuid, text)
to authenticated;
