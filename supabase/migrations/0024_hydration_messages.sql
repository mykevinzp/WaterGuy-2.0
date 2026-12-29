-- 0024: the drink-water notification text follows the time of day (Lagos).

create or replace function public._hydration_message(p_at timestamptz) returns text
language sql stable set search_path = public, pg_temp as $$
  select 'Let''s drink some water ' || case
    when t < time '07:30' then 'before breakfast.'
    when t < time '09:30' then 'after breakfast.'
    when t < time '12:30' then 'before lunch.'
    when t < time '15:00' then 'after lunch.'
    when t < time '18:00' then 'before dinner.'
    when t < time '20:30' then 'after dinner.'
    else 'before bed.'
  end
  from (select (p_at at time zone 'Africa/Lagos')::time as t) x
$$;

revoke execute on function public._hydration_message(timestamptz) from public, anon;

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
    perform public._notify(r.id, 'HYDRATION', 'Water time', public._hydration_message(now()), null);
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
    perform public._notify(r.id, 'HYDRATION', 'Water time', public._hydration_message(now()), null);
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
      perform public._notify(r.id, 'HYDRATION', 'Water time', public._hydration_message(now()), null);
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;
