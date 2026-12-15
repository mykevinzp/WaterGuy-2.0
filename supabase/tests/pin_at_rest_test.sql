-- pin_at_rest_test.sql: the handover PIN is stored encrypted, but the customer
-- still sees it and the supplier can still complete the handover.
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

insert into auth.users values
  ('dddddddd-0000-0000-0000-000000000001'),
  ('dddddddd-0000-0000-0000-000000000002');

select pg_temp.as('dddddddd-0000-0000-0000-000000000001');
select public.register_profile('customer', '', '', '0809 200 0001', '7', 'Lekki Phase 1', true);
select pg_temp.as('dddddddd-0000-0000-0000-000000000002');
select public.register_profile('supplier', 'Ada Okafor', 'Sea Splash', '0809 200 0002', '', '', true);
select public.set_online(true);
reset role;

select pg_temp.as('dddddddd-0000-0000-0000-000000000001');
select public.request_order(5, 'Beside the blue gate', '', 6.45, 3.45);
reset role;
select id::text as oid from public.orders limit 1 \gset

select pg_temp.as('dddddddd-0000-0000-0000-000000000002');
select public.accept_order(:'oid');
select public.start_trip(:'oid');
select public.mark_arrived(:'oid');
reset role;

-- The stored value is not the 6-digit PIN.
select pin as stored_pin from public.orders where id = :'oid' \gset
select pg_temp.chk(:'stored_pin' is not null and :'stored_pin' !~ '^[0-9]{6}$', 'PIN is stored encrypted, not as 6 digits');

-- The customer still sees the 6-digit PIN.
select pg_temp.as('dddddddd-0000-0000-0000-000000000001');
select public.customer_status()->'order'->>'pin' as cpin \gset
reset role;
select pg_temp.chk(:'cpin' ~ '^[0-9]{6}$', 'customer sees a 6-digit PIN');

-- Decrypting the stored value gives the same PIN the customer sees.
select pg_temp.chk(public._open_pin(:'stored_pin') = :'cpin', 'stored PIN decrypts to the customer PIN');

-- A wrong PIN is refused and counted; the right PIN completes the handover.
select pg_temp.as('dddddddd-0000-0000-0000-000000000002');
select public.verify_pin(:'oid', '000000') \gset wrong_
select pg_temp.chk((:'wrong_verify_pin'::jsonb->>'ok')::boolean = false, 'wrong PIN is refused');
select public.verify_pin(:'oid', :'cpin') as right \gset
reset role;
select pg_temp.chk(
  (select status from public.orders where id = :'oid') = 'DELIVERED',
  'correct PIN completes the handover');

rollback;
\echo PIN at rest checks passed
