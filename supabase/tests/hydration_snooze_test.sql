-- hydration_snooze_test.sql: "Not yet" snooze sends one prompt 15 minutes later.
\set ON_ERROR_STOP on
begin;

create or replace function pg_temp.chk_eq(got anyelement, want anyelement, label text) returns void
language plpgsql as $$
begin
  if got is distinct from want then
    raise exception 'FAILED: % (got %, want %)', label, got, want;
  end if;
  raise notice 'ok: %', label;
end $$;

do $$
declare
  c uuid := '00000000-0000-0000-0000-00000000c221';
  v_sent int;
  v_count int;
  v_until timestamptz;
  v_stats jsonb;
begin
  -- Customer on the 12-hour interval, just reminded, so the interval loop stays quiet.
  insert into auth.users (id) values (c);
  insert into public.profiles (id, role, full_name, phone, consent_at, consent_version, hydration_hours, last_hydration_at)
  values (c, 'customer', 'Snooze Tester', '+2348000000221', now(), 'test', 12, now());

  -- Act as the customer: Not yet.
  perform set_config('request.jwt.claim.sub', c::text, false);
  set local role authenticated;
  v_until := public.snooze_hydration();
  v_stats := public.my_water_stats();
  reset role;
  perform pg_temp.chk_eq(v_stats->>'snoozedUntil' is not null, true, 'water stats report the running snooze');
  perform pg_temp.chk_eq(v_until > now() + interval '14 minutes', true, 'snooze sets a time about 15 minutes ahead');

  -- Still snoozed: nothing sent.
  v_sent := public.send_hydration_reminders();
  select count(*) into v_count from public.notifications where user_id = c and kind = 'HYDRATION';
  perform pg_temp.chk_eq(v_count, 0, 'no prompt while snoozed');

  -- Snooze expires: one prompt, snooze cleared.
  update public.profiles set hydration_snooze_until = now() - interval '1 minute' where id = c;
  v_sent := public.send_hydration_reminders();
  select count(*) into v_count from public.notifications where user_id = c and kind = 'HYDRATION';
  perform pg_temp.chk_eq(v_count, 1, 'expired snooze sends one prompt');
  perform pg_temp.chk_eq((select hydration_snooze_until from public.profiles where id = c) is null, true, 'expired snooze is cleared');

  -- Answering Yes hides the prompt until the next scheduled prompt.
  update public.notifications set created_at = now() - interval '1 hour'
   where user_id = c and kind = 'HYDRATION';
  perform set_config('request.jwt.claim.sub', c::text, false);
  set local role authenticated;
  perform public.log_drink();
  v_stats := public.my_water_stats();
  reset role;
  perform pg_temp.chk_eq((v_stats->>'promptAnswered')::boolean, true, 'drink after the last prompt answers it');
  update public.notifications set created_at = now() + interval '1 minute'
   where user_id = c and kind = 'HYDRATION';
  perform set_config('request.jwt.claim.sub', c::text, false);
  set local role authenticated;
  v_stats := public.my_water_stats();
  reset role;
  perform pg_temp.chk_eq((v_stats->>'promptAnswered')::boolean, false, 'a newer prompt shows again');

  -- Next run: nothing more.
  v_sent := public.send_hydration_reminders();
  select count(*) into v_count from public.notifications where user_id = c and kind = 'HYDRATION';
  perform pg_temp.chk_eq(v_count, 1, 'no repeat prompt after the snooze');
end $$;

rollback;
