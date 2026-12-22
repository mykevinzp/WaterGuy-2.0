-- 0017_my_profile_hydration_off.sql
-- my_profile returns hydrationOff so the UI can tell "off" from "default schedule".

create or replace function public.my_profile() returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid();
  if not found then return null; end if;
  if p.last_seen_at is null or p.last_seen_at < now() - interval '1 day' then
    update public.profiles set last_seen_at = now() where id = p.id;
  end if;
  return jsonb_build_object('role', p.role, 'fullName', p.full_name, 'company', p.company, 'phone', p.phone,
                            'houseNo', p.house_no, 'street', p.street, 'online', p.online,
                            'hydrationHours', p.hydration_hours, 'hydrationOff', p.hydration_off);
end $$;
