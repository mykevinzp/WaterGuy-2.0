-- water_intake_test.sql: drink log, streak and stats, RLS, bag-based buy reminders.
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

create or replace function pg_temp.try_select(q text) returns text
language plpgsql as $$
begin
  execute q;
  return null;
exception when others then
  return sqlerrm;
end $$;

do $$
declare
  c uuid := '00000000-0000-0000-0000-00000000c201';
  v_today date := public._lagos_today();
  v_n int;
  v_stats jsonb;
  v_sent int;
  v_count int;
  v_err text;
begin
  -- Fixture (superuser): one customer, two past days at 3 drinks, one day at 2.
  insert into auth.users (id) values (c);
  insert into public.profiles (id, role, full_name, phone, consent_at, consent_version)
  values (c, 'customer', 'Water Tester', '+2348000000201', now(), 'test');
  insert into public.water_intake_days (user_id, day, drinks) values
    (c, v_today - 1, 3), (c, v_today - 2, 3), (c, v_today - 3, 2);

  -- Act as the customer.
  perform set_config('request.jwt.claim.sub', c::text, false);
  set local role authenticated;

  v_n := public.log_drink();
  perform pg_temp.chk_eq(v_n, 1, 'first tap starts today at 1');
  v_n := public.log_drink();
  v_n := public.log_drink();
  perform pg_temp.chk_eq(public.my_water_today(), 3, 'three taps reach 3 today');

  v_stats := public.my_water_stats();
  perform pg_temp.chk_eq((v_stats->>'streak')::int, 3, 'streak counts today plus two prior days');
  perform pg_temp.chk_eq(jsonb_array_length(v_stats->'week'), 7, 'week view has 7 days');
  perform pg_temp.chk_eq((v_stats->>'metThisWeek')::int, 3, 'three days met this week');

  -- Clients cannot read the table directly.
  v_err := pg_temp.try_select('select 1 from public.water_intake_days');
  perform pg_temp.chk_eq(v_err is not null, true, 'direct select on water_intake_days is refused');

  -- Today below target: streak counts back from yesterday.
  reset role;
  update public.water_intake_days set drinks = 2 where user_id = c and day = v_today;
  perform set_config('request.jwt.claim.sub', c::text, false);
  set local role authenticated;
  v_stats := public.my_water_stats();
  perform pg_temp.chk_eq((v_stats->>'streak')::int, 2, 'streak runs from yesterday until today reaches 3');
  reset role;

  -- Buy reminders: 5 bags lasts 4 days. Delivered 4 days ago -> running low.
  insert into public.orders (customer_id, bags, price_ngn, status, landmark, house_no, street, accept_deadline, ended_at)
  values (c, 5, 2000, 'DELIVERED', 'Test landmark', '1', 'Test St', now(), now() - interval '4 days');

  v_sent := public.send_reminders();
  perform pg_temp.chk_eq(v_sent, 1, 'day 4 sends one reminder');
  select count(*) into v_count from public.notifications
   where user_id = c and kind = 'REMINDER' and title = 'Running low on water soon';
  perform pg_temp.chk_eq(v_count, 1, 'day 4 is the running-low prompt');

  v_sent := public.send_reminders();
  perform pg_temp.chk_eq(v_sent, 0, 'second run the same day sends nothing');

  -- Delivered 5 days ago, reminder reset -> time to buy (day 5).
  update public.orders set ended_at = now() - interval '5 days' where customer_id = c;
  update public.profiles set last_reminded_at = null where id = c;
  v_sent := public.send_reminders();
  perform pg_temp.chk_eq(v_sent, 1, 'day 5 sends one reminder');
  select count(*) into v_count from public.notifications
   where user_id = c and kind = 'REMINDER' and title = 'Time to buy water?';
  perform pg_temp.chk_eq(v_count, 1, 'day 5 is the buy prompt');

  -- Delivered 7 days ago -> past the buy window, nothing sent.
  update public.orders set ended_at = now() - interval '7 days' where customer_id = c;
  update public.profiles set last_reminded_at = null where id = c;
  v_sent := public.send_reminders();
  perform pg_temp.chk_eq(v_sent, 0, 'day 7 is past the buy window');
end $$;

rollback;
