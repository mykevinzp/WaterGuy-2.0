-- saved_addresses_test.sql: address book, default sync, ordering for another person.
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
  ('cccccccc-0000-0000-0000-000000000001'),
  ('cccccccc-0000-0000-0000-000000000002');

select pg_temp.as('cccccccc-0000-0000-0000-000000000001');
select public.register_profile('customer', 'Ada Okafor', '', '0809 000 0031', '5', 'Ajah Road, Lekki', true);
select pg_temp.chk(jsonb_array_length(public.list_saved_addresses()) = 1, 'backfilled home address listed');

-- Add a second address without making it default.
select public.add_saved_address('Mum''s', '12', 'Admiralty Way, Lekki', false);
select pg_temp.chk(jsonb_array_length(public.list_saved_addresses()) = 2, 'second address added');
select pg_temp.chk((public.list_saved_addresses()->0->>'isDefault')::boolean, 'default listed first');

-- Change the default: profile home address follows.
select public.set_default_address((public.list_saved_addresses()->1->>'id')::uuid);
reset role;
select pg_temp.chk((select street from public.profiles where id = 'cccccccc-0000-0000-0000-000000000001') = 'Admiralty Way, Lekki', 'changing default updates home address');
select pg_temp.as('cccccccc-0000-0000-0000-000000000001');

-- Edit the default address: profile follows.
select public.update_saved_address((public.list_saved_addresses()->0->>'id')::uuid, 'Home', '7B', 'Admiralty Way, Lekki Phase 1');
reset role;
select pg_temp.chk((select house_no from public.profiles where id = 'cccccccc-0000-0000-0000-000000000001') = '7B', 'editing default updates home address');
select pg_temp.as('cccccccc-0000-0000-0000-000000000001');

-- Validation and limits.
select pg_temp.chk(pg_temp.err($q$select public.add_saved_address('', '1', 'Some Street', false)$q$) is not null, 'blank label refused');
select pg_temp.chk(pg_temp.err($q$select public.add_saved_address('Office', '', 'Some Street', false)$q$) is not null, 'blank house number refused');

-- Cannot delete the default; can delete the other.
select pg_temp.chk(pg_temp.err($q$select public.delete_saved_address((public.list_saved_addresses()->0->>'id')::uuid)$q$) is not null, 'default address cannot be deleted');
select public.delete_saved_address((public.list_saved_addresses()->1->>'id')::uuid);
select pg_temp.chk(jsonb_array_length(public.list_saved_addresses()) = 1, 'non-default address deleted');

-- Ordering: for self (no recipient) and for someone else.
select public.add_saved_address('Neighbour', '3', 'Glover Road, Ikoyi', false);
select pg_temp.chk(pg_temp.err($q$select public.request_order_at(5, 'Near the blue gate', '', null, null, (public.list_saved_addresses()->1->>'id')::uuid, 'Tunde', '0809 000 0032')$q$) is null, 'order for another person accepted');
reset role;
select pg_temp.chk((select ordered_for_other and customer_name = 'Tunde' and customer_phone = '+2348090000032' and house_no = '3' from public.orders where customer_id = 'cccccccc-0000-0000-0000-000000000001' and status = 'REQUESTED'), 'recipient name, phone and address stored');
select pg_temp.as('cccccccc-0000-0000-0000-000000000001');
select pg_temp.chk(pg_temp.err($q$select public.request_order_at(5, 'Near the gate', '', null, null, (public.list_saved_addresses()->0->>'id')::uuid, 'Tunde', '0809 000 0032')$q$) like '%active request%', 'second active request refused');

-- Another customer's address cannot be used.
select pg_temp.as('cccccccc-0000-0000-0000-000000000001');
select (public.list_saved_addresses()->0->>'id') AS c1_default \gset
reset role;
select pg_temp.as('cccccccc-0000-0000-0000-000000000002');
select public.register_profile('customer', 'Bola Adeyemi', '', '0809 000 0033', '9', 'Ikeja Road, Ikeja', true);
select pg_temp.chk(pg_temp.err(format($q$select public.request_order_at(5, 'Near the gate', '', null, null, %L::uuid)$q$, :'c1_default')) is not null, 'cannot order from another customer address');
select pg_temp.chk(pg_temp.err($q$select public.update_saved_address('00000000-0000-0000-0000-000000000000', 'X', '1', 'Some Street')$q$) is not null, 'cannot edit an unknown address');

-- Bad recipient phone refused on a fresh order by the second customer.
select pg_temp.chk(pg_temp.err($q$select public.request_order_at(5, 'Near the gate', '', null, null, (public.list_saved_addresses()->0->>'id')::uuid, 'Kemi Ade', '12345')$q$) like '%valid Nigerian phone%', 'bad recipient phone refused');

-- Ordering for someone else with a typed address (customer 2 has no active order yet).
select pg_temp.chk(pg_temp.err($q$select public.request_order_at(5, 'Near the gate', '', null, null, null, 'Kemi Ade', '0809 000 0034', '14', 'Bode Thomas Street, Surulere')$q$) is null, 'order for another with typed address accepted');
reset role;
select pg_temp.chk((select house_no = '14' and street = 'Bode Thomas Street, Surulere' and ordered_for_other from public.orders where customer_id = 'cccccccc-0000-0000-0000-000000000002'), 'typed recipient address stored');

rollback;
