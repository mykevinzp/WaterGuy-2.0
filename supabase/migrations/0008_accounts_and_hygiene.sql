-- 0008_accounts_and_hygiene.sql
-- Order-request lock, dashboard permissions, pricing from config, account
-- recovery by passphrase, account deletion, 12-month inactivity cleanup,
-- and hydration reminders.

-- ---------- columns and constraints ----------

alter table public.profiles
  add column if not exists last_seen_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists hydration_hours int,
  add column if not exists last_hydration_at timestamptz;

alter table public.profiles drop constraint if exists profiles_hydration_check;
alter table public.profiles add constraint profiles_hydration_check
  check (hydration_hours is null or hydration_hours in (2, 3, 4, 6, 12));

-- Deleted accounts keep a placeholder phone so the unique constraint still holds.
alter table public.profiles drop constraint if exists profiles_phone_check;
alter table public.profiles add constraint profiles_phone_check
  check (phone ~ '^\+234[0-9]{10}$' or phone like 'deleted:%');

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('ACCEPTED','EN_ROUTE','ARRIVED','DELIVERED','CANCELLED','RELISTED','REMINDER','HYDRATION'));

create table if not exists public.account_recovery (
  user_id         uuid primary key references public.profiles(id) on delete cascade,
  passphrase_hash text not null,
  failed_attempts int not null default 0,
  locked_until    timestamptz,
  updated_at      timestamptz not null default now()
);
alter table public.account_recovery enable row level security;
revoke all on public.account_recovery from anon, authenticated;

-- ---------- 1. order request: lock the customer row so two taps cannot both pass ----------

create or replace function public.request_order(p_bags int, p_landmark text, p_access_note text,
                                                p_lat float8, p_lng float8)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; v_id uuid; v_lm text := trim(coalesce(p_landmark, ''));
begin
  p := public._me();
  if p.role <> 'customer' then raise exception 'Only customers can request water'; end if;
  -- Row lock: a second request from the same customer waits here, then sees the first order.
  perform 1 from public.profiles where id = p.id for update;
  if exists (select 1 from public.orders
             where customer_id = p.id and status in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED')) then
    raise exception 'You already have an active request';
  end if;
  if p_bags is null or p_bags < public._cfg('min_bags') or p_bags > public._cfg('max_bags') then
    raise exception 'Minimum is % bags', public._cfg('min_bags')::int;
  end if;
  if char_length(v_lm) < 3 then raise exception 'Add a landmark (e.g. opposite the yellow gate)'; end if;
  if (select count(*) from public.orders
      where customer_id = p.id and created_at > now() - interval '1 hour') >= public._cfg('order_rate_per_hour') then
    raise exception 'Too many requests this hour. Try again later.';
  end if;

  insert into public.orders (customer_id, bags, price_ngn, landmark, access_note, house_no, street,
                             customer_phone, customer_name, lat, lng, accept_deadline)
  values (p.id, p_bags, p_bags * public._cfg('price_per_bag')::int, v_lm,
          left(trim(coalesce(p_access_note, '')), 200), p.house_no, p.street,
          p.phone, nullif(p.full_name, ''),
          case when p_lat between 3 and 15 then p_lat end,
          case when p_lng between 2 and 16 then p_lng end,
          now() + make_interval(secs => public._cfg('accept_ttl')::float8))
  returning id into v_id;

  perform public._log(v_id, 'customer', p.id, 'REQUESTED');
  return v_id;
end $$;

-- ---------- 2. dashboard: explicit permissions ----------

revoke all on function public.dashboard_summary() from public, anon;
grant execute on function public.dashboard_summary() to authenticated;

-- ---------- 3. pricing from configuration (the app reads this, not hardcoded values) ----------

create or replace function public.pricing() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('pricePerBag', public._cfg('price_per_bag')::int,
                            'minBags', public._cfg('min_bags')::int,
                            'maxBags', public._cfg('max_bags')::int)
$$;

-- ---------- profile: last seen, hydration in my_profile ----------

-- Writes last-seen at most once a day. Volatile, because it writes.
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
                            'hydrationHours', p.hydration_hours);
end $$;

-- ---------- password and passphrase rules ----------

create or replace function public._password_ok(p text) returns boolean
language sql immutable as $$
  select char_length(coalesce(p, '')) >= 10 and p ~ '[A-Z]' and p ~ '[a-z]' and p ~ '[0-9]' and p ~ '[^A-Za-z0-9]'
$$;

create or replace function public._passphrase_ok(p text) returns boolean
language sql immutable as $$
  select char_length(trim(coalesce(p, ''))) >= 20
     and array_length(regexp_split_to_array(trim(coalesce(p, '')), '\s+'), 1) >= 4
$$;

-- Set or change the recovery passphrase (signed-in customers and suppliers).
create or replace function public.set_recovery_passphrase(p_passphrase text) returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare p public.profiles := public._me();
begin
  if p.role = 'admin' then raise exception 'Admin accounts do not use a recovery passphrase'; end if;
  if not public._passphrase_ok(p_passphrase) then
    raise exception 'Use at least 4 words, 20 characters or more';
  end if;
  insert into public.account_recovery (user_id, passphrase_hash)
  values (p.id, crypt(trim(p_passphrase), gen_salt('bf', 10)))
  on conflict (user_id) do update
     set passphrase_hash = excluded.passphrase_hash, failed_attempts = 0, locked_until = null, updated_at = now();
end $$;

-- Resets a password with email and recovery passphrase. Returns a result, not an error,
-- for wrong answers, so the failed-attempt counter is saved.
create or replace function public.recover_account(p_email text, p_passphrase text, p_new_password text)
returns jsonb
language plpgsql security definer set search_path = public, auth, extensions, pg_temp as $$
declare v_uid uuid; r public.account_recovery; v_banned timestamptz;
begin
  select id, banned_until into v_uid, v_banned from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null or (v_banned is not null and v_banned > now()) then
    return jsonb_build_object('ok', false, 'error', 'Email or passphrase is incorrect.');
  end if;

  select * into r from public.account_recovery where user_id = v_uid for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Email or passphrase is incorrect.');
  end if;
  if r.locked_until is not null and r.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'Too many attempts. Try again in an hour.');
  end if;

  if crypt(trim(p_passphrase), r.passphrase_hash) <> r.passphrase_hash then
    update public.account_recovery
       set failed_attempts = failed_attempts + 1,
           locked_until = case when failed_attempts + 1 >= 5 then now() + interval '1 hour' end
     where user_id = v_uid;
    return jsonb_build_object('ok', false, 'error', 'Email or passphrase is incorrect.');
  end if;

  if not public._password_ok(p_new_password) then
    return jsonb_build_object('ok', false, 'error', 'Password must be 10+ characters with upper and lower case letters, a number and a symbol.');
  end if;

  update auth.users set encrypted_password = crypt(p_new_password, gen_salt('bf', 10)) where id = v_uid;
  update public.account_recovery set failed_attempts = 0, locked_until = null where user_id = v_uid;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- account deletion and inactivity ----------

-- Removes personal data and blocks sign-in. Order history stays, with no personal details.
create or replace function public._close_account(p_id uuid) returns void
language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  delete from public.notifications where user_id = p_id;
  delete from public.account_recovery where user_id = p_id;
  update public.profiles
     set full_name = '', company = '', house_no = '', street = '', online = false,
         phone = 'deleted:' || id::text, deleted_at = now(),
         hydration_hours = null, last_reminded_at = null
   where id = p_id;
  update auth.users
     set email = 'deleted-' || id::text || '@deleted.invalid',
         encrypted_password = null,
         banned_until = 'infinity'::timestamptz
   where id = p_id;
end $$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  if p.role = 'admin' then raise exception 'Admin accounts cannot be deleted here'; end if;
  if exists (select 1 from public.orders
             where (customer_id = p.id or supplier_id = p.id)
               and status in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED')) then
    raise exception 'Finish or cancel your active order before deleting your account';
  end if;
  perform public._close_account(p.id);
end $$;

-- Closes customer and supplier accounts with no sign-in for 12 months and no active order.
create or replace function public.purge_inactive_accounts() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0;
begin
  for r in
    select p.id from public.profiles p
     where p.role in ('customer','supplier') and p.deleted_at is null
       and coalesce(p.last_seen_at, p.created_at) < now() - interval '12 months'
       and not exists (select 1 from public.orders o
             where (o.customer_id = p.id or o.supplier_id = p.id)
               and o.status in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED'))
  loop
    perform public._close_account(r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- hydration reminders (customers choose 2, 3, 4, 6 or 12 hours, or off) ----------

create or replace function public.set_hydration_reminder(p_hours int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  if p.role <> 'customer' then raise exception 'Only customers set hydration reminders'; end if;
  if p_hours is not null and p_hours not in (2, 3, 4, 6, 12) then
    raise exception 'Choose 2, 3, 4, 6 or 12 hours, or turn reminders off';
  end if;
  update public.profiles
     set hydration_hours = p_hours,
         last_hydration_at = case when p_hours is null then null else now() end
   where id = p.id;
end $$;

create or replace function public.send_hydration_reminders() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0;
begin
  for r in
    select p.id, p.hydration_hours from public.profiles p
     where p.role = 'customer' and p.hydration_hours is not null and p.deleted_at is null
       and (p.last_hydration_at is null or p.last_hydration_at <= now() - make_interval(hours => p.hydration_hours))
  loop
    perform public._notify(r.id, 'HYDRATION', 'Time to drink water',
                           'Your reminder is every ' || r.hydration_hours || ' hours. Drink a glass now.', null);
    update public.profiles set last_hydration_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- scheduled jobs ----------

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute $cron$select cron.schedule('wg-hydration', '*/15 * * * *', 'select public.send_hydration_reminders()')$cron$;
    execute $cron$select cron.schedule('wg-inactive-accounts', '30 2 * * *', 'select public.purge_inactive_accounts()')$cron$;
  end if;
end $$;

-- ---------- grants ----------

revoke all on function
  public._close_account(uuid),
  public._password_ok(text),
  public._passphrase_ok(text),
  public.purge_inactive_accounts(),
  public.send_hydration_reminders()
from public, anon, authenticated;

revoke all on function
  public.pricing(),
  public.recover_account(text, text, text),
  public.set_recovery_passphrase(text),
  public.delete_my_account(),
  public.set_hydration_reminder(int),
  public.request_order(int, text, text, float8, float8)
from public, anon;

grant execute on function public.pricing(), public.recover_account(text, text, text) to anon, authenticated;
grant execute on function
  public.set_recovery_passphrase(text),
  public.delete_my_account(),
  public.set_hydration_reminder(int)
to authenticated;
