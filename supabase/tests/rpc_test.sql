-- rpc_test.sql: end-to-end check of the order lifecycle, PIN rules, privacy and RLS.
-- Runs in one transaction and rolls back. Any failed check stops the script.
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

-- Returns the error message, or null if the statement succeeded.
create or replace function pg_temp.err(q text) returns text
language plpgsql as $$
begin
  execute q;
  return null;
exception when others then
  return sqlerrm;
end $$;

insert into auth.users values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222'),
  ('33333333-3333-3333-3333-333333333333');

-- ---- registration ----
select pg_temp.as('11111111-1111-1111-1111-111111111111');
select pg_temp.chk(pg_temp.err($$select public.register_profile('customer','','','0801 234 5678','12','Admiralty Way, Lekki',false)$$) like '%terms%', 'consent required');
select public.register_profile('customer', '', '', '0801 234 5678', '12', 'Admiralty Way, Lekki', true);
select pg_temp.chk((public.my_profile()->>'phone') = '+2348012345678', 'phone normalised to +234');

select pg_temp.as('22222222-2222-2222-2222-222222222222');
select public.register_profile('supplier', 'Ada Okafor', 'Pure Aqua', '0803 111 2222', '', '', true);
select pg_temp.as('33333333-3333-3333-3333-333333333333');
select public.register_profile('supplier', 'Tunde Bello', 'Crystal Wave', '+2348053334444', '', '', true);
select pg_temp.chk(pg_temp.err($$select public.register_profile('supplier','Tunde Bello','Crystal Wave','0803 111 2222','','',true)$$) like '%already registered%', 'duplicate phone or account refused');

-- ---- customer requests ----
select pg_temp.as('11111111-1111-1111-1111-111111111111');
select pg_temp.chk(pg_temp.err($$select public.request_order(4,'opposite the blue gate','',6.52,3.37)$$) like '%Minimum is 5%', 'minimum 5 bags enforced');
select set_config('test.o1', public.request_order(5, 'opposite the blue gate', 'call at gate', 6.52, 3.37)::text, false);

-- ---- supplier: offline, then online ----
select pg_temp.as('22222222-2222-2222-2222-222222222222');
select pg_temp.chk((public.supplier_board(6.5, 3.4)->'open') = '[]'::jsonb, 'offline supplier sees no requests');
select pg_temp.chk(pg_temp.err($$select public.accept_order(current_setting('test.o1')::uuid)$$) like '%Go online%', 'offline supplier cannot accept');
select public.set_online(true);
select pg_temp.chk(jsonb_array_length(public.supplier_board(6.5, 3.4)->'open') = 1, 'online supplier sees the open request');
select pg_temp.chk(public.supplier_board(6.5, 3.4)::text not like '%8012345678%', 'open request exposes no customer phone');
select pg_temp.chk((public.supplier_board(6.5, 3.4)->'open'->0->>'street') = 'Admiralty Way, Lekki', 'open request shows street only, not house number');

-- ---- first supplier accepts, second is refused ----
select public.accept_order(current_setting('test.o1')::uuid);
select pg_temp.as('33333333-3333-3333-3333-333333333333');
select public.set_online(true);
select pg_temp.chk(pg_temp.err($$select public.accept_order(current_setting('test.o1')::uuid)$$) like '%no longer available%', 'second supplier blocked');

-- ---- after acceptance: customer sees PIN and supplier phone ----
select pg_temp.as('11111111-1111-1111-1111-111111111111');
select pg_temp.chk((public.customer_status()->'order'->>'status') = 'ACCEPTED', 'order is ACCEPTED');
select set_config('test.pin', public.customer_status()->'order'->>'pin', false);
select pg_temp.chk(length(current_setting('test.pin')) = 6, 'customer sees 6-digit PIN after accept');
select pg_temp.chk((public.customer_status()->'order'->'supplier'->>'phone') = '+2348031112222', 'customer sees supplier phone after accept');

-- ---- supplier job: full details only while live ----
select pg_temp.as('22222222-2222-2222-2222-222222222222');
select pg_temp.chk((public.supplier_board(6.5, 3.4)->'jobs'->0->>'address') = '12, Admiralty Way, Lekki', 'accepted supplier sees house number');
select public.start_trip(current_setting('test.o1')::uuid);
select public.mark_arrived(current_setting('test.o1')::uuid);

-- ---- PIN: wrong attempts return data (not an error), so the counter persists ----
select set_config('test.wrong', lpad(((current_setting('test.pin')::int + 1) % 1000000)::text, 6, '0'), false);
select pg_temp.chk((public.verify_pin(current_setting('test.o1')::uuid, current_setting('test.wrong'))->>'ok') = 'false', 'wrong PIN rejected (attempt 1)');
select pg_temp.chk((public.verify_pin(current_setting('test.o1')::uuid, current_setting('test.wrong'))->>'ok') = 'false', 'wrong PIN rejected (attempt 2)');
select pg_temp.chk((public.verify_pin(current_setting('test.o1')::uuid, current_setting('test.wrong'))->>'ok') = 'false', 'wrong PIN rejected (attempt 3)');
select pg_temp.chk((public.verify_pin(current_setting('test.o1')::uuid, current_setting('test.wrong'))->>'ok') = 'false', 'wrong PIN rejected (attempt 4)');
select pg_temp.chk((public.verify_pin(current_setting('test.o1')::uuid, current_setting('test.wrong'))->>'error') like '%Locked%', 'fifth wrong PIN locks the order');
select pg_temp.chk(pg_temp.err($$select public.verify_pin(current_setting('test.o1')::uuid, current_setting('test.pin'))$$) like '%PIN locked%', 'correct PIN refused while locked');

-- ---- customer regenerates once, then supplier delivers ----
select pg_temp.as('11111111-1111-1111-1111-111111111111');
select pg_temp.chk((public.customer_status()->'order'->>'canRegen')::boolean, 'customer may regenerate after lock');
select public.regenerate_pin(current_setting('test.o1')::uuid);
select set_config('test.pin', public.customer_status()->'order'->>'pin', false);
select pg_temp.chk(pg_temp.err($$select public.regenerate_pin(current_setting('test.o1')::uuid)$$) like '%PIN is not locked%', 'regeneration not allowed twice');

select pg_temp.as('22222222-2222-2222-2222-222222222222');
select pg_temp.chk((public.verify_pin(current_setting('test.o1')::uuid, current_setting('test.pin'))->>'ok') = 'true', 'correct PIN after regeneration delivers');

reset role;
select pg_temp.chk((select status = 'DELIVERED' and customer_phone is null and lat is null and pin is null
                    from public.orders where id = current_setting('test.o1')::uuid), 'contact, location and PIN erased on delivery');

-- ---- confirm bags, rate once, dismiss ----
select pg_temp.as('11111111-1111-1111-1111-111111111111');
select public.confirm_bags(current_setting('test.o1')::uuid, 5);
select public.rate_order(current_setting('test.o1')::uuid, 5, 'FRIENDLY');
select pg_temp.chk(pg_temp.err($$select public.rate_order(current_setting('test.o1')::uuid, 4, null)$$) like '%Already rated%', 'rating allowed only once');
select pg_temp.chk((public.customer_status()->'order'->'supplier'->'rating'->>'count') = '1', 'supplier rating count is 1');
select public.dismiss_order(current_setting('test.o1')::uuid);
select pg_temp.chk(jsonb_typeof(public.customer_status()->'order') = 'null', 'no current order after dismiss');
select pg_temp.chk(jsonb_array_length(public.customer_status()->'history') = 1, 'delivered order is in history');

-- ---- expiry: unaccepted request expires and is scrubbed ----
select set_config('test.o2', public.request_order(10, 'blue gate', '', null, null)::text, false);
reset role;
update public.orders set accept_deadline = now() - interval '1 minute' where id = current_setting('test.o2')::uuid;
select pg_temp.chk(public.expire_orders() = 1, 'expiry sweep expires one request');
select pg_temp.chk((select status = 'EXPIRED' and customer_phone is null and lat is null from public.orders where id = current_setting('test.o2')::uuid), 'expired order scrubbed');

-- ---- cancel reasons are role-restricted ----
select pg_temp.as('11111111-1111-1111-1111-111111111111');
select set_config('test.o3', public.request_order(5, 'opposite the yellow gate', '', null, null)::text, false);
select pg_temp.chk(pg_temp.err($$select public.cancel_order(current_setting('test.o3')::uuid,'CANNOT_SUPPLY')$$) like '%not available%', 'supplier-only reason refused for customer');
select public.cancel_order(current_setting('test.o3')::uuid, 'CHANGED_MIND');
reset role;
select pg_temp.chk((select status = 'CANCELLED' from public.orders where id = current_setting('test.o3')::uuid), 'customer can cancel with CHANGED_MIND');

-- ---- RLS: clients cannot read tables directly ----
select pg_temp.as('11111111-1111-1111-1111-111111111111');
select pg_temp.chk(pg_temp.err($$select count(*) from public.orders$$) like '%permission denied%', 'clients cannot read tables directly');
reset role;

-- ---- retention: old orders purged, ratings kept ----
update public.orders set ended_at = now() - interval '100 days' where id = current_setting('test.o1')::uuid;
select pg_temp.chk(public.purge_old_data() >= 1, 'retention purge removes old orders');
select pg_temp.chk((select count(*) from public.ratings) = 1, 'ratings survive order purge');

rollback;
\echo ALL TESTS PASSED
