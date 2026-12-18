-- 0012_nearby_request_push.sql
-- Pushes each new request to online suppliers close to the customer.
-- Suppliers share their location while online; it counts as fresh for 2 hours.
-- Requests without a customer location are not pushed (suppliers still see them on the board).
-- The alert names no customer, address or landmark.

alter table public.profiles
  add column if not exists loc_lat float8,
  add column if not exists loc_lng float8,
  add column if not exists loc_at timestamptz;

create or replace function public.set_supplier_location(p_lat float8, p_lng float8) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  if p.role <> 'supplier' then raise exception 'Only suppliers share a location'; end if;
  if p_lat is null or p_lng is null or p_lat not between 3 and 15 or p_lng not between 2 and 16 then
    raise exception 'Invalid location';
  end if;
  update public.profiles set loc_lat = p_lat, loc_lng = p_lng, loc_at = now() where id = p.id;
end $$;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('ACCEPTED','EN_ROUTE','ARRIVED','DELIVERED','CANCELLED','RELISTED','REMINDER','HYDRATION','REQUEST'));

create or replace function public._notify_nearby_suppliers() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare s record;
begin
  if new.status <> 'REQUESTED' or new.lat is null or new.lng is null then return new; end if;
  for s in
    select id from public.profiles
     where role = 'supplier' and online and deleted_at is null
       and loc_lat is not null and loc_at > now() - interval '2 hours'
       and public._km(loc_lat, loc_lng, new.lat, new.lng) <= 5
  loop
    perform public._notify(s.id, 'REQUEST', 'New water request nearby',
                           new.bags::text || ' bags. Open the app to accept.', new.id);
  end loop;
  return new;
end $$;

drop trigger if exists orders_nearby_request on public.orders;
create trigger orders_nearby_request after insert on public.orders
  for each row execute function public._notify_nearby_suppliers();

revoke all on function public._notify_nearby_suppliers() from public, anon, authenticated;
revoke all on function public.set_supplier_location(float8, float8) from public, anon;
grant execute on function public.set_supplier_location(float8, float8) to authenticated;
