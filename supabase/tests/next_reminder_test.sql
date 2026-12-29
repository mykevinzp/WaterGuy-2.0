-- next_reminder_test.sql: the countdown's next buy-water reminder matches send_reminders().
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
  c uuid := '00000000-0000-0000-0000-00000000c225';
  v_today date := public._lagos_today();
  v_stats jsonb;
  v_next jsonb;
begin
  insert into auth.users (id) values (c);
  insert into public.profiles (id, role, full_name, phone, consent_at, consent_version)
  values (c, 'customer', 'Reminder Tester', '+2348000000225', now(), 'test');

  -- 5 bags last 4 days. Delivered 10 days ago: the reminder window has passed.
  insert into public.orders (customer_id, bags, price_ngn, landmark, house_no, street, accept_deadline, status, ended_at)
  values (c, 5, 2000, 'Test landmark', '1', 'Test street', now(), 'DELIVERED',
          ((v_today - 10) + time '12:00') at time zone 'Africa/Lagos');

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c::text, false);
  v_stats := public.my_water_stats();
  reset role;
  perform pg_temp.chk_eq(v_stats->'nextReminder' = 'null'::jsonb, true, 'no countdown once the reminder window has passed');

  -- Delivered 2 days ago: 4 days of supply end in two days, so running low is next.
  update public.orders set ended_at = ((v_today - 2) + time '12:00') at time zone 'Africa/Lagos'
   where customer_id = c;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c::text, false);
  v_stats := public.my_water_stats();
  reset role;
  v_next := v_stats->'nextReminder';
  perform pg_temp.chk_eq(v_next->>'kind', 'running_low', 'next reminder is running low');
  perform pg_temp.chk_eq(((v_next->>'at')::timestamptz at time zone 'Africa/Lagos')::date, v_today + 2, 'running-low reminder falls on the supply end day');
end $$;

rollback;
