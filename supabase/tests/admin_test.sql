-- admin_test.sql: admin access, support actions and private audit trail.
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

create or replace function pg_temp.err(q text) returns text
language plpgsql as $$
begin
  execute q;
  return null;
exception when others then
  return sqlerrm;
end $$;

insert into auth.users values
  ('aaaaaaaa-0000-0000-0000-000000000001'),
  ('aaaaaaaa-0000-0000-0000-000000000002'),
  ('aaaaaaaa-0000-0000-0000-000000000003'),
  ('aaaaaaaa-0000-0000-0000-000000000004');

-- Users: customer, supplier, and an admin promoted by hand (as the README describes).
select pg_temp.as('aaaaaaaa-0000-0000-0000-000000000001');
select public.register_profile('customer', '', '', '0809 000 0001', '5', 'Ajah Road, Lekki', true);
select pg_temp.as('aaaaaaaa-0000-0000-0000-000000000002');
select public.register_profile('supplier', 'Ngozi Eze', 'Blue Drop', '0809 000 0002', '', '', true);
select pg_temp.as('aaaaaaaa-0000-0000-0000-000000000003');
select public.register_profile('customer', '', '', '0809 000 0003', '1', 'Admin Street', true);
reset role;
update public.profiles set role = 'admin' where id = 'aaaaaaaa-0000-0000-0000-000000000003';

-- Non-admins are refused.
select pg_temp.as('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.chk(pg_temp.err($$select public.admin_summary()$$) like '%Admins only%', 'customer cannot read admin summary');
reset role;

-- Admin reads the summary; live contacts visible only for live orders.
select set_config('test.cust', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select pg_temp.as('aaaaaaaa-0000-0000-0000-000000000001');
select set_config('test.o1', public.request_order(5, 'gate one', '', null, null)::text, false);
reset role;
select pg_temp.as('aaaaaaaa-0000-0000-0000-000000000003');
select pg_temp.chk(jsonb_array_length(public.admin_summary()->'orders') = 1, 'admin sees orders');
select pg_temp.chk((public.admin_summary()->'metrics'->>'total')::int = 1, 'admin metrics count orders');

-- Admin reason is required.
select pg_temp.chk(pg_temp.err($$select public.admin_cancel(current_setting('test.o1')::uuid, '')$$) like '%Enter a reason%', 'admin action needs a reason');

-- Cancel by support: customer sees a generic reason, not the admin's words.
select public.admin_cancel(current_setting('test.o1')::uuid, 'customer asked by phone, confirmed identity');
select pg_temp.chk((public.admin_summary()->'orders'->0->>'status') = 'CANCELLED', 'support cancel ends the order');
reset role;
select pg_temp.chk((select count(*) from public.order_events where event like '%confirmed identity%') = 0, 'admin reason kept out of order timeline');
select pg_temp.chk((select count(*) from public.admin_actions where action = 'CANCEL') = 1, 'admin action written to private audit table');

-- Clients cannot read the private audit table.
select pg_temp.as('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.chk(pg_temp.err($$select count(*) from public.admin_actions$$) like '%permission denied%', 'clients cannot read admin audit table');
reset role;

-- Support completion: flagged FAST_PIN and excluded from supplier stats.
select pg_temp.as('aaaaaaaa-0000-0000-0000-000000000001');
select set_config('test.o2', public.request_order(5, 'gate two', '', null, null)::text, false);
reset role;
select pg_temp.as('aaaaaaaa-0000-0000-0000-000000000002');
select public.set_online(true);
select public.accept_order(current_setting('test.o2')::uuid);
select public.start_trip(current_setting('test.o2')::uuid);
select public.mark_arrived(current_setting('test.o2')::uuid);
reset role;
select pg_temp.as('aaaaaaaa-0000-0000-0000-000000000003');
select public.admin_complete(current_setting('test.o2')::uuid, 'customer confirmed by phone call');
select pg_temp.chk((select r->'flags' from jsonb_array_elements(public.admin_summary()->'orders') r where r->>'id' = current_setting('test.o2')) @> '["SUPPORT_COMPLETED"]', 'support completion flagged SUPPORT_COMPLETED');
reset role;
select pg_temp.chk((select status = 'DELIVERED' and support_completed from public.orders where id = current_setting('test.o2')::uuid), 'support completion delivers the order');
reset role;
select pg_temp.as('aaaaaaaa-0000-0000-0000-000000000002');
select pg_temp.chk((public.supplier_board(null, null)->'stats'->>'deliveredToday')::int = 0, 'support completion not counted in supplier stats');
reset role;

rollback;
\echo ADMIN TESTS PASSED
