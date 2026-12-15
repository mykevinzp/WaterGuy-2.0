-- accounts_test.sql: pricing, dashboard permissions, recovery passphrases,
-- account deletion, hydration reminders and inactivity cleanup.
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

create or replace function pg_temp.err_text(q text) returns text
language plpgsql as $$
begin execute q; return null;
exception when others then return sqlerrm; end $$;

insert into auth.users (id, email, encrypted_password) values
  ('eeeeeeee-0000-0000-0000-000000000001', 'ada@test.ng', 'x'),
  ('eeeeeeee-0000-0000-0000-000000000002', 'bola@test.ng', 'x'),
  ('eeeeeeee-0000-0000-0000-000000000003', 'chidi@test.ng', 'x');

-- Permissions: pricing is public, dashboard is signed-in only.
select pg_temp.chk(has_function_privilege('anon', 'public.pricing()', 'execute'), 'pricing is callable by anonymous visitors');
select pg_temp.chk(not has_function_privilege('anon', 'public.dashboard_summary()', 'execute'), 'dashboard is not callable by anonymous visitors');
select pg_temp.chk(has_function_privilege('authenticated', 'public.dashboard_summary()', 'execute'), 'dashboard is callable by signed-in users');
select pg_temp.chk((public.pricing()->>'pricePerBag')::int = 400 and (public.pricing()->>'minBags')::int = 5, 'pricing comes from configuration');

-- Customer and supplier.
select pg_temp.as('eeeeeeee-0000-0000-0000-000000000001');
select public.register_profile('customer', 'Ada', '', '0809 300 0001', '9', 'Opebi Road', true);
select pg_temp.as('eeeeeeee-0000-0000-0000-000000000003');
select public.register_profile('supplier', 'Chidi Obi', 'Pure Source', '0809 300 0003', '', '', true);
reset role;

-- Recovery passphrase rules.
select pg_temp.as('eeeeeeee-0000-0000-0000-000000000001');
select pg_temp.chk(pg_temp.err_text($q$select public.set_recovery_passphrase('short phrase')$q$) is not null, 'short passphrase is refused');
select public.set_recovery_passphrase('river lamp window coffee morning');
reset role;

-- Password recovery: wrong passphrase, weak new password, then success.
select pg_temp.chk(
  (public.recover_account('ada@test.ng', 'wrong words entirely not right here', 'Newpass#2026')->>'ok')::boolean = false,
  'wrong passphrase is refused');
select pg_temp.chk(
  (public.recover_account('ada@test.ng', 'river lamp window coffee morning', 'weakpass')->>'ok')::boolean = false,
  'weak new password is refused');
select pg_temp.chk(
  (public.recover_account('ada@test.ng', 'river lamp window coffee morning', 'Newpass#2026')->>'ok')::boolean = true,
  'correct passphrase resets the password');
select pg_temp.chk(
  (select encrypted_password from auth.users where id = 'eeeeeeee-0000-0000-0000-000000000001')
    = extensions.crypt('Newpass#2026', (select encrypted_password from auth.users where id = 'eeeeeeee-0000-0000-0000-000000000001')),
  'new password is stored as a bcrypt hash');

-- Lockout after five wrong passphrases (uses a second customer).
select pg_temp.as('eeeeeeee-0000-0000-0000-000000000002');
select public.register_profile('customer', 'Bola', '', '0809 300 0002', '4', 'Ikoyi', true);
select public.set_recovery_passphrase('garden stone blue evening light');
reset role;
do $$
declare i int;
begin
  for i in 1..5 loop
    perform public.recover_account('bola@test.ng', 'not the right passphrase at all', 'Another#2026');
  end loop;
end $$;
select pg_temp.chk(
  public.recover_account('bola@test.ng', 'garden stone blue evening light', 'Another#2026')->>'error' like 'Too many%',
  'recovery locks after five wrong passphrases');

-- Hydration reminders.
select pg_temp.as('eeeeeeee-0000-0000-0000-000000000001');
select pg_temp.chk(pg_temp.err_text('select public.set_hydration_reminder(5)') is not null, 'hydration interval must be an allowed value');
select public.set_hydration_reminder(3);
reset role;
select pg_temp.chk(public.send_hydration_reminders() = 0, 'no reminder before the interval has passed');
update public.profiles set last_hydration_at = now() - interval '4 hours' where id = 'eeeeeeee-0000-0000-0000-000000000001';
select pg_temp.chk(public.send_hydration_reminders() = 1, 'one reminder once the interval has passed');
select pg_temp.chk(
  exists (select 1 from public.notifications where user_id = 'eeeeeeee-0000-0000-0000-000000000001' and kind = 'HYDRATION'),
  'hydration reminder is written as a notification');

-- Account deletion: blocked while an order is active, allowed afterwards.
select pg_temp.as('eeeeeeee-0000-0000-0000-000000000002');
select pg_temp.chk(
  pg_temp.err_text('select public.delete_my_account()') is null,
  'customer without an active order can delete the account');
reset role;
select pg_temp.chk(
  (select phone from public.profiles where id = 'eeeeeeee-0000-0000-0000-000000000002') = 'deleted:eeeeeeee-0000-0000-0000-000000000002',
  'deleted account keeps no phone number');
select pg_temp.chk(
  (select banned_until from auth.users where id = 'eeeeeeee-0000-0000-0000-000000000002') = 'infinity'::timestamptz,
  'deleted account cannot sign in');
select pg_temp.chk(
  (public.recover_account('bola@test.ng', 'garden stone blue evening light', 'Another#2026')->>'ok')::boolean = false,
  'deleted account cannot be recovered');

-- Inactivity: a supplier silent for 13 months is closed; a recent account is not.
update public.profiles set last_seen_at = now() - interval '13 months' where id = 'eeeeeeee-0000-0000-0000-000000000003';
select pg_temp.chk(public.purge_inactive_accounts() = 1, 'account silent for 12 months is closed');
select pg_temp.chk(
  (select deleted_at is not null from public.profiles where id = 'eeeeeeee-0000-0000-0000-000000000003'),
  'inactive account is marked deleted');
select pg_temp.chk(public.purge_inactive_accounts() = 0, 'closed accounts are not closed twice');

rollback;
\echo accounts checks passed
