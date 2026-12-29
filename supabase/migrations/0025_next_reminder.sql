-- 0025: the customer's next buy-water reminder, for the countdown in the app.
-- Mirrors send_reminders(): running low on delivered day + supply, buy prompts on the next two days.
-- send_reminders() runs from the wg-reminders cron at 08:00 UTC.

create or replace function public._next_buy_reminder(p_uid uuid) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_today date := public._lagos_today();
  v_bags int;
  v_delivered date;
  v_last_reminded timestamptz;
  v_supply int;
  v_first date;
  v_day date;
begin
  if exists (select 1 from public.orders o
              where o.customer_id = p_uid and o.status in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED')) then
    return null;
  end if;

  select o.bags, (o.ended_at at time zone 'Africa/Lagos')::date, p.last_reminded_at
    into v_bags, v_delivered, v_last_reminded
    from public.orders o join public.profiles p on p.id = o.customer_id
   where o.customer_id = p_uid and o.status = 'DELIVERED'
   order by o.ended_at desc limit 1;
  if v_bags is null then return null; end if;

  v_supply := ceil(v_bags * public._cfg('days_per_bag'))::int;
  v_first := v_delivered + v_supply;
  v_day := greatest(v_today, v_first);

  -- Today's send already went out, or its 08:00 UTC run has passed: use the next day.
  if v_day = v_today and (
       (v_last_reminded is not null and (v_last_reminded at time zone 'Africa/Lagos')::date = v_today)
       or now() >= (v_today + time '08:00') at time zone 'UTC') then
    v_day := v_today + 1;
  end if;

  if v_day > v_first + 2 then return null; end if;

  return jsonb_build_object(
    'at', (v_day + time '08:00') at time zone 'UTC',
    'kind', case when v_day = v_first then 'running_low' else 'buy' end
  );
end $$;

revoke all on function public._next_buy_reminder(uuid) from public, anon, authenticated;

create or replace function public.my_water_stats() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := public._lagos_today();
  v_streak int := 0;
  d       date;
  v_week  jsonb;
  v_snooze timestamptz;
  v_last_drink timestamptz;
  v_last_prompt timestamptz;
begin
  if not exists (select 1 from public.profiles where id = v_uid and role = 'customer') then
    raise exception 'Only customers can view water stats';
  end if;

  d := case when public.my_water_today() >= 3 then v_today else v_today - 1 end;
  while v_streak < 3650 and exists (
      select 1 from public.water_intake_days w
       where w.user_id = v_uid and w.day = d and w.drinks >= 3) loop
    v_streak := v_streak + 1;
    d := d - 1;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('day', x.day, 'drinks', x.drinks, 'met', x.drinks >= 3)
                            order by x.day), '[]'::jsonb)
    into v_week
    from (
      select g.day::date as day, coalesce(w.drinks, 0) as drinks
        from generate_series(v_today - 6, v_today, interval '1 day') as g(day)
        left join public.water_intake_days w
          on w.user_id = v_uid and w.day = g.day::date
    ) x;

  select p.hydration_snooze_until, p.last_drink_at into v_snooze, v_last_drink
    from public.profiles p where p.id = v_uid;

  select max(n.created_at) into v_last_prompt
    from public.notifications n where n.user_id = v_uid and n.kind = 'HYDRATION';

  return jsonb_build_object(
    'today', public.my_water_today(),
    'target', 3,
    'streak', v_streak,
    'week', v_week,
    'metThisWeek', (select count(*) from public.water_intake_days w
                     where w.user_id = v_uid and w.day > v_today - 7 and w.drinks >= 3),
    'metThisMonth', (select count(*) from public.water_intake_days w
                      where w.user_id = v_uid and w.day > v_today - 30 and w.drinks >= 3),
    'snoozedUntil', case when v_snooze > now() then v_snooze end,
    'promptAnswered', v_last_drink is not null and (v_last_prompt is null or v_last_drink > v_last_prompt),
    'nextReminder', public._next_buy_reminder(v_uid)
  );
end $$;

revoke all on function public.my_water_stats() from public, anon;
grant execute on function public.my_water_stats() to authenticated;
