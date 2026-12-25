-- 0023: after "Yes", the drink water prompt stays hidden until the next scheduled prompt.
-- The prompt counts as answered when the customer logged a drink after the latest HYDRATION notification.

alter table public.profiles add column if not exists last_drink_at timestamptz;

create or replace function public.log_drink() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_n int;
begin
  if not exists (select 1 from public.profiles where id = v_uid and role = 'customer') then
    raise exception 'Only customers can log water';
  end if;
  insert into public.water_intake_days (user_id, day, drinks)
       values (v_uid, public._lagos_today(), 1)
  on conflict (user_id, day)
    do update set drinks = least(public.water_intake_days.drinks + 1, 50)
  returning drinks into v_n;
  update public.profiles set last_drink_at = now() where id = v_uid;
  return v_n;
end $$;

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
    'promptAnswered', v_last_drink is not null and (v_last_prompt is null or v_last_drink > v_last_prompt)
  );
end $$;

revoke all on function public.log_drink(), public.my_water_stats() from public, anon;
grant execute on function public.log_drink(), public.my_water_stats() to authenticated;
