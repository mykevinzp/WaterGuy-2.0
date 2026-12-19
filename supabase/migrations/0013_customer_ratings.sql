-- 0013_customer_ratings.sql
-- Suppliers rate customers after a delivery: one rating per order, 1-5 stars,
-- optional short comment, within 7 days of delivery, never edited.
-- Customers see their average only once they have at least 5 ratings.
-- Comments are never shown to customers.

create table if not exists public.customer_ratings (
  id          bigint generated always as identity primary key,
  order_id    uuid not null unique,
  supplier_id uuid not null references public.profiles(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  stars       int not null check (stars between 1 and 5),
  comment     text not null default '' check (char_length(comment) <= 200),
  created_at  timestamptz not null default now()
);
create index if not exists customer_ratings_customer_idx on public.customer_ratings (customer_id);

alter table public.customer_ratings enable row level security;
revoke all on public.customer_ratings from anon, authenticated;

create or replace function public.rate_customer(p_order uuid, p_stars int, p_comment text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me(); o public.orders; v_comment text := trim(coalesce(p_comment, ''));
begin
  if p.role <> 'supplier' then raise exception 'Only suppliers can rate customers'; end if;
  select * into o from public.orders where id = p_order and supplier_id = p.id and status = 'DELIVERED';
  if not found then raise exception 'Cannot rate this order'; end if;
  if o.ended_at is null or o.ended_at < now() - interval '7 days' then
    raise exception 'The rating window for this order has closed';
  end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Choose 1 to 5 stars'; end if;
  if char_length(v_comment) > 200 then raise exception 'Keep the comment under 200 characters'; end if;
  if exists (select 1 from public.customer_ratings where order_id = o.id) then raise exception 'Already rated'; end if;
  insert into public.customer_ratings (order_id, supplier_id, customer_id, stars, comment)
  values (o.id, p.id, o.customer_id, p_stars, v_comment);
end $$;

create or replace function public.supplier_rateable_orders() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  if p.role <> 'supplier' then raise exception 'Supplier accounts only'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', o.id, 'bags', o.bags, 'endedAt', extract(epoch from o.ended_at))
                     order by o.ended_at desc)
      from public.orders o
     where o.supplier_id = p.id and o.status = 'DELIVERED'
       and o.ended_at > now() - interval '7 days'
       and not exists (select 1 from public.customer_ratings r where r.order_id = o.id)
  ), '[]'::jsonb);
end $$;

create or replace function public.my_rating() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me(); v_avg numeric; v_count bigint;
begin
  if p.role <> 'customer' then raise exception 'Customer accounts only'; end if;
  select round(avg(stars), 1), count(*) into v_avg, v_count from public.customer_ratings where customer_id = p.id;
  return jsonb_build_object('count', v_count, 'minimum', 5, 'avg', case when v_count >= 5 then v_avg end);
end $$;

revoke all on function public.rate_customer(uuid, int, text), public.supplier_rateable_orders(), public.my_rating()
  from public, anon;
grant execute on function public.rate_customer(uuid, int, text), public.supplier_rateable_orders(), public.my_rating()
  to authenticated;
