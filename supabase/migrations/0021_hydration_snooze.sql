-- 0021: "Not yet" on the drink-water prompt schedules a reminder 15 minutes later.

alter table public.profiles add column if not exists hydration_snooze_until timestamptz;

-- Customer taps "Not yet": prompt again after 15 minutes (the cron runs every 15 minutes).
create or replace function public.snooze_hydration() returns timestamptz
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_until timestamptz := now() + interval '15 minutes';
begin
  if not exists (select 1 from public.profiles where id = v_uid and role = 'customer') then
    raise exception 'Only customers can snooze the water prompt';
  end if;
  update public.profiles set hydration_snooze_until = v_until where id = v_uid;
  return v_until;
end $$;

revoke execute on function public.snooze_hydration() from public, anon;
grant execute on function public.snooze_hydration() to authenticated;

-- Snoozed customers are skipped by the normal schedules. When a snooze expires,
-- the prompt is sent once and the snooze is cleared.
create or replace function public.send_hydration_reminders() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0;
begin
  -- Snooze expired: prompt again.
  for r in
    select p.id from public.profiles p
     where p.role = 'customer' and p.deleted_at is null and not p.hydration_off
       and p.hydration_snooze_until is not null and p.hydration_snooze_until <= now()
  loop
    perform public._notify(r.id, 'HYDRATION', 'Did you drink water?',
                           'Tap to log it. Aim for 3 drinks today.', null);
    update public.profiles set hydration_snooze_until = null, last_hydration_at = now() where id = r.id;
    n := n + 1;
  end loop;

  -- Customers who chose an interval (override).
  for r in
    select p.id, p.hydration_hours from public.profiles p
     where p.role = 'customer' and p.hydration_hours is not null and p.deleted_at is null
       and (p.hydration_snooze_until is null or p.hydration_snooze_until <= now())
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
         and (p.hydration_snooze_until is null or p.hydration_snooze_until <= now())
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
