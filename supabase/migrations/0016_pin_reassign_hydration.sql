-- 0016_pin_reassign_hydration.sql
-- 1. Handover PIN: 5 wrong tries before lock (was 3). Regeneration stays at 1 per order.
-- 2. Admin reassign: move an active trip to the nearest online supplier, keeping the PIN.
-- 3. Hydration: default Lagos-time schedule for customers who have not chosen an interval;
--    choosing an interval is an override; "off" is stored separately.

-- ---------- 1. PIN tries ----------
update public.app_config set value = 5 where key = 'max_pin_tries';

-- ---------- 3a. Hydration state ----------
alter table public.profiles
  add column if not exists hydration_off boolean not null default false;

-- Customers who already had reminders off (null interval) keep them off.
update public.profiles set hydration_off = true
 where role = 'customer' and hydration_hours is null;

create or replace function public.set_hydration_reminder(p_hours int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  if p.role <> 'customer' then raise exception 'Only customers set hydration reminders'; end if;
  if p_hours is not null and p_hours not in (2, 3, 4, 6, 12) then
    raise exception 'Choose 2, 3, 4, 6 or 12 hours, the default schedule, or turn reminders off';
  end if;
  -- null = off; an interval is an override of the default schedule.
  update public.profiles
     set hydration_hours = p_hours,
         hydration_off = (p_hours is null),
         last_hydration_at = case when p_hours is null then null else now() end
   where id = p.id;
end $$;

create or replace function public.set_hydration_default() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  if p.role <> 'customer' then raise exception 'Only customers set hydration reminders'; end if;
  update public.profiles
     set hydration_hours = null, hydration_off = false, last_hydration_at = null
   where id = p.id;
end $$;

-- True when p_at falls inside a 15-minute window that starts at a default slot (Lagos time).
-- Slots: 07:00, 08:00, 10:00, 13:00, 15:30, 19:00, 21:00.
create or replace function public._hydration_slot_due(p_at timestamptz) returns boolean
language sql stable set search_path = public as $$
  with t as (
    select extract(hour from p_at at time zone 'Africa/Lagos') * 60
         + extract(minute from p_at at time zone 'Africa/Lagos') as m
  )
  select exists (
    select 1 from unnest(array[420, 480, 600, 780, 930, 1140, 1260]) as s(slot), t
     where t.m >= s.slot and t.m < s.slot + 15
  );
$$;

create or replace function public.send_hydration_reminders() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0;
begin
  -- Customers who chose an interval (override).
  for r in
    select p.id, p.hydration_hours from public.profiles p
     where p.role = 'customer' and p.hydration_hours is not null and p.deleted_at is null
       and (p.last_hydration_at is null or p.last_hydration_at <= now() - make_interval(hours => p.hydration_hours))
  loop
    perform public._notify(r.id, 'HYDRATION', 'Time to drink water',
                           'Your reminder is every ' || r.hydration_hours || ' hours. Drink a glass now.', null);
    update public.profiles set last_hydration_at = now() where id = r.id;
    n := n + 1;
  end loop;

  -- Default schedule: only inside a slot window, and at most once per window.
  if public._hydration_slot_due(now()) then
    for r in
      select p.id from public.profiles p
       where p.role = 'customer' and p.hydration_hours is null and not p.hydration_off
         and p.deleted_at is null
         and not exists (
           select 1 from public.notifications x
            where x.user_id = p.id and x.kind = 'HYDRATION' and x.created_at > now() - interval '14 minutes')
    loop
      perform public._notify(r.id, 'HYDRATION', 'Time to drink water',
                             'Scheduled reminder: drink a glass now.', null);
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;

-- ---------- 2. Admin reassign ----------
alter table public.admin_actions drop constraint if exists admin_actions_action_check;
alter table public.admin_actions add constraint admin_actions_action_check
  check (action in ('UNLOCK_PIN','COMPLETE','CANCEL','REASSIGN'));

create or replace function public.admin_reassign(p_order uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders; s public.profiles; v_reason text := public._require_reason(p_reason); v_admin uuid := auth.uid();
begin
  perform public._require_admin();
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status not in ('ACCEPTED','EN_ROUTE','ARRIVED') then raise exception 'Only an accepted, en-route or arrived order can be reassigned'; end if;
  if o.lat is null or o.lng is null then raise exception 'Order has no map location to measure from'; end if;

  -- Nearest online supplier with a fresh location, other than the current one.
  select * into s from public.profiles
   where role = 'supplier' and online and deleted_at is null
     and id is distinct from o.supplier_id
     and loc_lat is not null and loc_at > now() - interval '2 hours'
   order by public._km(loc_lat, loc_lng, o.lat, o.lng)
   limit 1;
  if not found then raise exception 'No online supplier with a fresh location; the order was not changed'; end if;

  -- The PIN is kept, so the customer does not need a new one.
  update public.orders
     set supplier_id = s.id,
         status = 'ACCEPTED',
         accepted_at = now(),
         arrived_at = null,
         buffer_deadline = null,
         supply_deadline = now() + make_interval(secs => public._cfg('supply_ttl')::float8),
         last_supplier_id = coalesce(o.supplier_id, o.last_supplier_id)
   where id = o.id;

  perform public._log(o.id, 'support', v_admin, 'Support reassigned the trip to a nearby supplier');
  perform public._notify(o.customer_id, 'ACCEPTED', 'Supplier changed',
                         'A new supplier is on the way. Your PIN is unchanged.', o.id);
  if o.supplier_id is not null then
    perform public._notify(o.supplier_id, 'CANCELLED', 'Trip reassigned',
                           'Support moved this trip to another supplier.', o.id);
  end if;
  perform public._notify(s.id, 'REQUEST', 'Order assigned to you',
                         'Support assigned you a nearby order. Open the app.', o.id);

  insert into public.admin_actions (order_id, admin_id, action, reason)
  values (o.id, v_admin, 'REASSIGN', v_reason);
  return s.id;
end $$;

-- ---------- grants ----------
revoke all on function
  public._hydration_slot_due(timestamptz),
  public.send_hydration_reminders()
from public, anon, authenticated;

revoke all on function public.set_hydration_default(), public.admin_reassign(uuid, text) from public, anon;
grant execute on function public.set_hydration_default() to authenticated;
grant execute on function public.admin_reassign(uuid, text) to authenticated;
