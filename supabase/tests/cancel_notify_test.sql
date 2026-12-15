-- cancel_notify_test.sql: supplier trip cancel (re-list), cancellation log,
-- notifications, admin follow-up and the reminder job. Runs in one transaction.
\set ON_ERROR_STOP on
begin;

create or replace function pg_temp.chk(ok boolean, label text) returns void
language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', label; end if;
  raise notice 'ok: %', label;
end $$;

create or replace function pg_temp.as(u uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, false);
  set role authenticated;
end $$;

-- Each helper returns the error text, or null when the call succeeds.
create or replace function pg_temp.err_text(q text) returns text
language plpgsql as $$
begin execute q; return null;
exception when others then return sqlerrm; end $$;

create or replace function pg_temp.try_cancel_trip(o uuid, r text, n text) returns text
language plpgsql as $$
begin perform public.supplier_cancel_trip(o, r, n); return null;
exception when others then return sqlerrm; end $$;

create or replace function pg_temp.try_accept(o uuid) returns text
language plpgsql as $$
begin perform public.accept_order(o); return null;
exception when others then return sqlerrm; end $$;

create or replace function pg_temp.try_cancel_order(o uuid, r text) returns text
language plpgsql as $$
begin perform public.cancel_order(o, r); return null;
exception when others then return sqlerrm; end $$;

insert into auth.users values
  ('bbbbbbbb-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002'),
  ('bbbbbbbb-0000-0000-0000-000000000003'),
  ('bbbbbbbb-0000-0000-0000-000000000004');

-- Customer, two suppliers, and an admin promoted by hand (as the README describes).
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000001');
select public.register_profile('customer', '', '', '0809 100 0001', '5', 'Ajah Road, Lekki', true);
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000002');
select public.register_profile('supplier', 'Ngozi Eze', 'Blue Drop', '0809 100 0002', '', '', true);
select public.set_online(true);
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000003');
select public.register_profile('supplier', 'Tunde Ade', 'Clear Pure', '0809 100 0003', '', '', true);
select public.set_online(true);
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000004');
select public.register_profile('customer', '', '', '0809 100 0004', '1', 'Admin Street', true);
reset role;
update public.profiles set role = 'admin' where id = 'bbbbbbbb-0000-0000-0000-000000000004';

-- Customer requests 5 bags; supplier A accepts and starts the trip.
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000001');
select public.request_order(5, 'Opposite the yellow gate', '', 6.45, 3.45);
reset role;
select id::text as oid from public.orders limit 1 \gset

select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000002');
select public.accept_order(:'oid');
select public.start_trip(:'oid');
select pg_temp.chk(pg_temp.try_cancel_trip(:'oid', 'TRIP_OTHER', '') is not null, 'other reason needs a note');
select pg_temp.chk(pg_temp.try_cancel_trip(:'oid', 'CUSTOMER_UNAVAILABLE', 'x') is not null, 'non-trip reason is refused for trip cancel');
select public.supplier_cancel_trip(:'oid', 'TRIP_VEHICLE_BREAKDOWN', '');
reset role;

select pg_temp.chk(
  (select status from public.orders where id = :'oid') = 'REQUESTED'
  and (select supplier_id from public.orders where id = :'oid') is null,
  'trip cancel re-lists the request');
select pg_temp.chk(
  exists (select 1 from public.notifications where user_id = 'bbbbbbbb-0000-0000-0000-000000000001' and kind = 'RELISTED'),
  'customer is told the request was re-listed');
select pg_temp.chk(
  exists (select 1 from public.cancellations where order_id = :'oid' and actor_role = 'supplier'
          and to_status = 'REQUESTED' and reason_key = 'TRIP_VEHICLE_BREAKDOWN'),
  'trip cancel is written to the admin log');

-- The supplier who cancelled cannot take the same request again; another supplier can.
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.chk(pg_temp.try_accept(:'oid') like '%another supplier%', 'cancelling supplier cannot re-accept');
reset role;

select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000003');
select public.accept_order(:'oid');
select public.start_trip(:'oid');
select public.cancel_order(:'oid', 'CANNOT_SUPPLY');
reset role;

select pg_temp.chk(
  (select status from public.orders where id = :'oid') = 'CANCELLED',
  'supplier cancel through cancel_order still ends the order');

select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000001');
select pg_temp.chk(pg_temp.try_cancel_order(:'oid', 'TRIP_OTHER') is not null, 'customer cannot use supplier trip reasons');
select pg_temp.chk((public.my_notifications()->>'unread')::int >= 2, 'customer has unread notifications');
reset role;

-- Admin: the log lists both cancellations, and follow-up can be marked done.
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000004');
select pg_temp.chk(jsonb_array_length(public.admin_cancellations(true)) = 2, 'admin sees two open cancellations');
select public.admin_mark_followup(
  (public.admin_cancellations(true)->0->>'id')::bigint, true);
select pg_temp.chk(jsonb_array_length(public.admin_cancellations(true)) = 1, 'marked follow-up leaves the open list');
reset role;

select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000001');
select pg_temp.chk(pg_temp.err_text('select public.admin_cancellations(true)') is not null, 'customer cannot read the admin log');
reset role;

-- Reminder: a delivery 6 days old (reminder interval is 5) triggers one reminder, then none.
update public.orders set status = 'DELIVERED', ended_at = now() - interval '6 days' where id = :'oid';
select pg_temp.chk(public.send_reminders() = 1, 'reminder is sent once');
select pg_temp.chk(public.send_reminders() = 0, 'reminder is not repeated the same day');

rollback;
\echo cancel/notify checks passed
