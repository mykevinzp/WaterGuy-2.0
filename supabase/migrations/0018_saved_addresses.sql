-- 0018_saved_addresses.sql
-- Saved delivery addresses (add, edit, delete, default) and ordering for another person.
-- The default address is mirrored into profiles.house_no / street, so existing code paths keep working.

-- ---------- table ----------
create table if not exists public.saved_addresses (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  label       text not null check (char_length(label) between 1 and 30),
  house_no    text not null check (char_length(house_no) between 1 and 20),
  street      text not null check (char_length(street) between 3 and 120),
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);

create unique index if not exists saved_addresses_one_default
  on public.saved_addresses (owner_id) where is_default;
create index if not exists saved_addresses_owner_idx on public.saved_addresses (owner_id);

alter table public.saved_addresses enable row level security;
revoke all on public.saved_addresses from anon, authenticated;

-- Orders record whether the orderer chose someone else as the recipient.
alter table public.orders add column if not exists ordered_for_other boolean not null default false;

-- Backfill: every customer with a home address gets it as their default saved address.
insert into public.saved_addresses (owner_id, label, house_no, street, is_default)
select p.id, 'Home', p.house_no, p.street, true
  from public.profiles p
 where p.role = 'customer' and coalesce(p.house_no, '') <> '' and coalesce(p.street, '') <> ''
   and not exists (select 1 from public.saved_addresses s where s.owner_id = p.id);

-- ---------- helpers ----------
create or replace function public._check_address(p_label text, p_house_no text, p_street text)
returns table (label text, house_no text, street text)
language plpgsql immutable set search_path = public as $$
begin
  label := trim(coalesce(p_label, ''));
  house_no := trim(coalesce(p_house_no, ''));
  street := trim(coalesce(p_street, ''));
  if char_length(label) = 0 or char_length(label) > 30 then raise exception 'Give this address a short name (up to 30 characters)'; end if;
  if char_length(house_no) = 0 or char_length(house_no) > 20 then raise exception 'Enter the house number'; end if;
  if char_length(street) < 3 or char_length(street) > 120 then raise exception 'Enter the street and area'; end if;
  return next;
end $$;

-- Makes p_id the default and mirrors it into the profile.
create or replace function public._set_default_address(p_owner uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.saved_addresses;
begin
  select * into a from public.saved_addresses where id = p_id and owner_id = p_owner;
  if not found then raise exception 'Address not found'; end if;
  update public.saved_addresses set is_default = false where owner_id = p_owner and is_default and id <> p_id;
  update public.saved_addresses set is_default = true where id = p_id;
  update public.profiles set house_no = a.house_no, street = a.street where id = p_owner;
end $$;

-- New customers get their sign-up address as the default saved address.
create or replace function public._profile_home_to_address() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.role = 'customer' and coalesce(new.house_no, '') <> '' and coalesce(new.street, '') <> '' then
    insert into public.saved_addresses (owner_id, label, house_no, street, is_default)
    values (new.id, 'Home', new.house_no, new.street, true);
  end if;
  return new;
end $$;

drop trigger if exists profiles_home_address on public.profiles;
create trigger profiles_home_address after insert on public.profiles
  for each row execute function public._profile_home_to_address();

revoke all on function public._profile_home_to_address() from public, anon, authenticated;

-- ---------- address book RPCs ----------
create or replace function public.list_saved_addresses() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  if p.role <> 'customer' then raise exception 'Only customers have saved addresses'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'houseNo', s.house_no,
                                        'street', s.street, 'isDefault', s.is_default)
                     order by s.is_default desc, s.created_at)
      from public.saved_addresses s where s.owner_id = p.id
  ), '[]'::jsonb);
end $$;

create or replace function public.add_saved_address(p_label text, p_house_no text, p_street text, p_make_default boolean)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me(); c record; v_id uuid; v_default boolean;
begin
  if p.role <> 'customer' then raise exception 'Only customers have saved addresses'; end if;
  select * into c from public._check_address(p_label, p_house_no, p_street);
  if (select count(*) from public.saved_addresses where owner_id = p.id) >= 10 then
    raise exception 'You can save up to 10 addresses';
  end if;
  v_default := coalesce(p_make_default, false) or not exists (select 1 from public.saved_addresses where owner_id = p.id);
  insert into public.saved_addresses (owner_id, label, house_no, street, is_default)
  values (p.id, c.label, c.house_no, c.street, false)
  returning id into v_id;
  if v_default then perform public._set_default_address(p.id, v_id); end if;
  return v_id;
end $$;

create or replace function public.update_saved_address(p_id uuid, p_label text, p_house_no text, p_street text)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me(); c record; v_default boolean;
begin
  if p.role <> 'customer' then raise exception 'Only customers have saved addresses'; end if;
  select * into c from public._check_address(p_label, p_house_no, p_street);
  update public.saved_addresses set label = c.label, house_no = c.house_no, street = c.street
   where id = p_id and owner_id = p.id returning is_default into v_default;
  if not found then raise exception 'Address not found'; end if;
  -- Editing the default changes the home address on the profile too.
  if v_default then
    update public.profiles set house_no = c.house_no, street = c.street where id = p.id;
  end if;
end $$;

create or replace function public.set_default_address(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  if p.role <> 'customer' then raise exception 'Only customers have saved addresses'; end if;
  perform public._set_default_address(p.id, p_id);
end $$;

create or replace function public.delete_saved_address(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me(); v_default boolean;
begin
  if p.role <> 'customer' then raise exception 'Only customers have saved addresses'; end if;
  select is_default into v_default from public.saved_addresses where id = p_id and owner_id = p.id;
  if not found then raise exception 'Address not found'; end if;
  if v_default then raise exception 'Choose another default address before deleting this one'; end if;
  delete from public.saved_addresses where id = p_id and owner_id = p.id;
end $$;

-- ---------- ordering ----------
-- Orders from a chosen saved address. Recipient name/phone are optional; when omitted, the orderer receives.
create or replace function public.request_order_at(p_bags int, p_landmark text, p_access_note text,
                                                   p_lat float8, p_lng float8, p_address uuid,
                                                   p_recipient_name text default null,
                                                   p_recipient_phone text default null)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; a public.saved_addresses; v_id uuid; v_lm text := trim(coalesce(p_landmark, ''));
  v_rname text := trim(coalesce(p_recipient_name, '')); v_rphone text := regexp_replace(coalesce(p_recipient_phone, ''), '[\s\-().]', '', 'g');
  v_other boolean := (p_recipient_name is not null or p_recipient_phone is not null);
begin
  p := public._me();
  if p.role <> 'customer' then raise exception 'Only customers can request water'; end if;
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

  select * into a from public.saved_addresses where id = p_address and owner_id = p.id;
  if not found then raise exception 'Choose one of your saved addresses'; end if;

  if v_other then
    if char_length(v_rname) < 2 or char_length(v_rname) > 60 then raise exception 'Enter the recipient''s name'; end if;
    if v_rphone ~ '^0[0-9]{10}$' then v_rphone := '+234' || substr(v_rphone, 2); end if;
    if v_rphone !~ '^\+234[0-9]{10}$' then raise exception 'Enter a valid Nigerian phone number for the recipient'; end if;
  else
    v_rname := nullif(p.full_name, '');
    v_rphone := p.phone;
  end if;

  insert into public.orders (customer_id, bags, price_ngn, landmark, access_note, house_no, street,
                             customer_phone, customer_name, lat, lng, accept_deadline, ordered_for_other)
  values (p.id, p_bags, p_bags * public._cfg('price_per_bag')::int, v_lm,
          left(trim(coalesce(p_access_note, '')), 200), a.house_no, a.street,
          v_rphone, v_rname,
          case when p_lat between 3 and 15 then p_lat end,
          case when p_lng between 2 and 16 then p_lng end,
          now() + make_interval(secs => public._cfg('accept_ttl')::float8), v_other)
  returning id into v_id;

  perform public._log(v_id, 'customer', p.id, 'REQUESTED');
  return v_id;
end $$;

-- ---------- grants ----------
revoke all on function
  public._check_address(text, text, text),
  public._set_default_address(uuid, uuid)
from public, anon, authenticated;

revoke all on function
  public.list_saved_addresses(),
  public.add_saved_address(text, text, text, boolean),
  public.update_saved_address(uuid, text, text, text),
  public.set_default_address(uuid),
  public.delete_saved_address(uuid),
  public.request_order_at(int, text, text, float8, float8, uuid, text, text)
from public, anon;

grant execute on function
  public.list_saved_addresses(),
  public.add_saved_address(text, text, text, boolean),
  public.update_saved_address(uuid, text, text, text),
  public.set_default_address(uuid),
  public.delete_saved_address(uuid),
  public.request_order_at(int, text, text, float8, float8, uuid, text, text)
to authenticated;
