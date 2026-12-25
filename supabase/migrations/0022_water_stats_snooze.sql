-- 0022: my_water_stats() also returns snoozedUntil while a "Not yet" snooze is running,
-- so the hidden prompt follows the account across devices.

create or replace function public.my_water_stats() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := public._lagos_today();
  v_streak int := 0;
  d       date;
  v_week  jsonb;
  v_snooze timestamptz;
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

  select p.hydration_snooze_until into v_snooze from public.profiles p where p.id = v_uid;

  return jsonb_build_object(
    'today', public.my_water_today(),
    'target', 3,
    'streak', v_streak,
    'week', v_week,
    'metThisWeek', (select count(*) from public.water_intake_days w
                     where w.user_id = v_uid and w.day > v_today - 7 and w.drinks >= 3),
    'metThisMonth', (select count(*) from public.water_intake_days w
                      where w.user_id = v_uid and w.day > v_today - 30 and w.drinks >= 3),
    'snoozedUntil', case when v_snooze > now() then v_snooze end
  );
end $$;

revoke all on function public.my_water_stats() from public, anon;
grant execute on function public.my_water_stats() to authenticated;
