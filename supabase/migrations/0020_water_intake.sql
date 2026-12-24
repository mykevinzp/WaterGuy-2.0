-- 0020_water_intake.sql
-- Yes-then-count drink log, streak and 7/30-day stats (target: 3 drinks a day),
-- hydration prompt asks "Did you drink water?", and bag-based buy reminders.

insert into public.app_config (key, value) values ('days_per_bag', 0.8)
on conflict (key) do nothing;

-- ---------- Intake log (one row per customer per Lagos day) ----------
create table if not exists public.water_intake_days (
  user_id uuid    not null references public.profiles(id) on delete cascade,
  day     date    not null,
  drinks  int     not null default 0 check (drinks between 0 and 50),
  primary key (user_id, day)
);

-- Clients never touch the table directly; they go through the RPCs below.
alter table public.water_intake_days enable row level security;
revoke all on public.water_intake_days from anon, authenticated;

create or replace function public._lagos_today() returns date
language sql stable set search_path = public as $$
  select (now() at time zone 'Africa/Lagos')::date
$$;

-- +1 for today. Returns the new count.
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
  return v_n;
end $$;

create or replace function public.my_water_today() returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select drinks from public.water_intake_days
      where user_id = auth.uid() and day = public._lagos_today()), 0)
$$;

-- Streak = consecutive days at 3+ drinks. Until today reaches 3, the streak counts back from yesterday.
create or replace function public.my_water_stats() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := public._lagos_today();
  v_streak int := 0;
  d       date;
  v_week  jsonb;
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

  return jsonb_build_object(
    'today', public.my_water_today(),
    'target', 3,
    'streak', v_streak,
    'week', v_week,
    'metThisWeek', (select count(*) from public.water_intake_days w
                     where w.user_id = v_uid and w.day > v_today - 7 and w.drinks >= 3),
    'metThisMonth', (select count(*) from public.water_intake_days w
                      where w.user_id = v_uid and w.day > v_today - 30 and w.drinks >= 3)
  );
end $$;

revoke all on function public._lagos_today(), public.log_drink(), public.my_water_today(), public.my_water_stats()
  from public, anon;
grant execute on function public.log_drink(), public.my_water_today(), public.my_water_stats() to authenticated;

-- ---------- Hydration prompt: yes/no question (replaces "Drink a glass now") ----------
create or replace function public.send_hydration_reminders() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0;
begin
  -- Customers who chose an interval (override).
  for r in
    select p.id, p.hydration_hours from public.profiles p
     where p.role = 'customer' and p.hydration_hours is not null and p.deleted_at is null
       and (p.last_hydration_at is null or p.last_hydration_at <= now() - make_interval(hours => p.hydration_hours))
  loop
    perform public._notify(r.id, 'HYDRATION', 'Did you drink water?',
                           'Tap to log it. Your reminder is every ' || r.hydration_hours || ' hours.', null);
    update public.profiles set last_hydration_at = now() where id = r.id;
    n := n + 1;
  end loop;

  -- Default schedule: only inside a slot window, and at most once per window.
  if public._hydration_slot_due(now()) then
    for r in
      select p.id from public.profiles p
       where p.role = 'customer' and p.hydration_hours is null and not p.hydration_off
         and p.deleted_at is null
         and not exists (
           select 1 from public.notifications x
            where x.user_id = p.id and x.kind = 'HYDRATION' and x.created_at > now() - interval '14 minutes')
    loop
      perform public._notify(r.id, 'HYDRATION', 'Did you drink water?',
                             'Tap to log it. Aim for 3 drinks today.', null);
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;

-- ---------- Bag-based buy reminders (replaces the fixed 5-day rule) ----------
-- Supply lasts ceil(bags * days_per_bag) days from the last delivery (5 bags = 4 days).
-- Day = supply: "running low". Days supply+1 and supply+2: "time to buy". One prompt per Lagos day.
create or replace function public.send_reminders() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  n int := 0;
  v_today date := public._lagos_today();
  v_supply int;
  v_gap int;
begin
  for r in
    select p.id, l.bags, (l.ended_at at time zone 'Africa/Lagos')::date as delivered_day, p.last_reminded_at
      from public.profiles p
      cross join lateral (
        select o.bags, o.ended_at from public.orders o
         where o.customer_id = p.id and o.status = 'DELIVERED'
         order by o.ended_at desc limit 1
      ) l
     where p.role = 'customer' and p.deleted_at is null
       and not exists (select 1 from public.orders o
             where o.customer_id = p.id and o.status in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED'))
  loop
    if r.last_reminded_at is not null
       and (r.last_reminded_at at time zone 'Africa/Lagos')::date = v_today then
      continue;
    end if;

    v_supply := ceil(r.bags * public._cfg('days_per_bag'))::int;
    v_gap := v_today - r.delivered_day;

    if v_gap = v_supply then
      perform public._notify(r.id, 'REMINDER', 'Running low on water soon',
                             'Your bags will run out soon. Order again to avoid running out.', null);
    elsif v_gap in (v_supply + 1, v_supply + 2) then
      perform public._notify(r.id, 'REMINDER', 'Time to buy water?',
                             'Order again when your supply runs low.', null);
    else
      continue;
    end if;

    update public.profiles set last_reminded_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
