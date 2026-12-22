-- pin_reassign_hydration_test.sql: PIN tries, hydration default schedule, admin reassign guards.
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
  ('bbbbbbbb-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002');

select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000001');
select public.register_profile('customer', '', '', '0809 000 0011', '5', 'Ajah Road, Lekki', true);

-- PIN: 5 tries.
reset role;
select pg_temp.chk((select value from public.app_config where key = 'max_pin_tries') = 5, 'max_pin_tries is 5');

-- Default schedule, Lagos time (UTC+1). 07:05 WAT = 06:05 UTC.
select pg_temp.chk(public._hydration_slot_due('2026-12-22 06:05:00+00'), '07:05 Lagos is a slot');
select pg_temp.chk(public._hydration_slot_due('2026-12-22 14:30:00+00'), '15:30 Lagos is a slot');
select pg_temp.chk(not public._hydration_slot_due('2026-12-22 06:20:00+00'), '07:20 Lagos is not a slot');
select pg_temp.chk(not public._hydration_slot_due('2026-12-22 11:00:00+00'), '12:00 Lagos is not a slot');

-- Customer hydration choices.
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000001');
select pg_temp.chk(pg_temp.err('select public.set_hydration_reminder(7)') is not null, 'invalid interval rejected');
select public.set_hydration_reminder(3);
reset role;
select pg_temp.chk((select hydration_hours = 3 and not hydration_off from public.profiles where id = 'bbbbbbbb-0000-0000-0000-000000000001'), 'interval override saved');
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000001');
select public.set_hydration_default();
reset role;
select pg_temp.chk((select hydration_hours is null and not hydration_off from public.profiles where id = 'bbbbbbbb-0000-0000-0000-000000000001'), 'default schedule restored');
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000001');
select public.set_hydration_reminder(null);
reset role;
select pg_temp.chk((select hydration_off from public.profiles where id = 'bbbbbbbb-0000-0000-0000-000000000001'), 'reminders off stored separately');

-- Admin reassign is refused for a non-admin.
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000001');
select pg_temp.chk(pg_temp.err($q$select public.admin_reassign('00000000-0000-0000-0000-000000000000', 'test reason')$q$) is not null, 'reassign refused for non-admin');

-- my_profile reports hydrationOff for the UI.
select pg_temp.as('bbbbbbbb-0000-0000-0000-000000000001');
select pg_temp.chk((public.my_profile()->>'hydrationOff')::boolean = true, 'my_profile exposes hydrationOff (off)');
select public.set_hydration_default();
select pg_temp.chk((public.my_profile()->>'hydrationOff')::boolean = false, 'my_profile exposes default schedule (not off)');

rollback;
