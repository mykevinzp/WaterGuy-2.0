-- 0006_cancel_notify.sql
-- Supplier trip cancel (re-lists the request), a cancellation log for admin
-- follow-up, in-app notifications, and a "time to buy water" reminder.

-- ---------- config, columns, reasons ----------

insert into public.app_config (key, value) values ('reminder_days', 5)
  on conflict (key) do nothing;

alter table public.profiles add column if not exists last_reminded_at timestamptz;
alter table public.orders   add column if not exists last_supplier_id uuid;

-- Trip-cancel reasons for suppliers. Their keys start with TRIP_ so cancel_order can refuse them.
insert into public.cancel_reasons (key, label, role, statuses, after_buffer_only) values
  ('TRIP_CUSTOMER_UNREACHABLE', 'Customer unreachable',        'supplier', array['ACCEPTED','EN_ROUTE'], false),
  ('TRIP_WRONG_ADDRESS',        'Wrong address',               'supplier', array['ACCEPTED','EN_ROUTE'], false),
  ('TRIP_VEHICLE_BREAKDOWN',    'Vehicle breakdown',           'supplier', array['ACCEPTED','EN_ROUTE'], false),
  ('TRIP_CUSTOMER_ASKED',       'Customer asked me to cancel', 'supplier', array['ACCEPTED','EN_ROUTE'], false),
  ('TRIP_OTHER',                'Other (note required)',       'supplier', array['ACCEPTED','EN_ROUTE'], false)
on conflict (key) do nothing;

-- ---------- tables (no client access; RPCs only) ----------

create table if not exists public.cancellations (
  id             bigint generated always as identity primary key,
  order_id       uuid not null,
  actor_role     text not null,
  actor_id       uuid,
  from_status    text not null,
  to_status      text not null,
  reason_key     text not null,
  reason_label   text not null,
  note           text not null default '',
  occurred_at    timestamptz not null default now(),
  follow_up_done boolean not null default false,
  follow_up_at   timestamptz,
  follow_up_by   uuid
);
create index if not exists cancellations_open_idx on public.cancellations (follow_up_done, occurred_at desc);

create table if not exists public.notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('ACCEPTED','EN_ROUTE','ARRIVED','DELIVERED','CANCELLED','RELISTED','REMINDER')),
  title      text not null,
  body       text not null default '',
  order_id   uuid,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.cancellations enable row level security;
alter table public.notifications enable row level security;
-- Supabase grants table access to anon/authenticated by default; remove it.
revoke all on public.cancellations, public.notifications from anon, authenticated;

-- ---------- internal helpers ----------

create or replace function public._notify(p_user uuid, p_kind text, p_title text, p_body text, p_order uuid) returns void
language sql set search_path = public as $$
  insert into public.notifications (user_id, kind, title, body, order_id)
  select p_user, p_kind, p_title, p_body, p_order where p_user is not null
$$;

-- Writes a notification whenever an order's status changes.
create or replace function public._order_notify() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status is not distinct from old.status then return new; end if;

  if new.status = 'ACCEPTED' then
    perform public._notify(new.customer_id, 'ACCEPTED', 'Supplier accepted', 'A supplier is coming with your water.', new.id);
  elsif new.status = 'EN_ROUTE' then
    perform public._notify(new.customer_id, 'EN_ROUTE', 'Supplier on the way', 'Your water is on its way.', new.id);
  elsif new.status = 'ARRIVED' then
    perform public._notify(new.customer_id, 'ARRIVED', 'Supplier has arrived', 'Give the supplier your handover PIN.', new.id);
  elsif new.status = 'DELIVERED' then
    perform public._notify(new.customer_id, 'DELIVERED', 'Delivered', 'Confirm the bags you received and rate the supplier.', new.id);
  elsif new.status = 'REQUESTED' and old.status in ('ACCEPTED','EN_ROUTE') then
    perform public._notify(new.customer_id, 'RELISTED', 'Finding another supplier',
                           'Your supplier could not continue. We are finding another one.', new.id);
  elsif new.status in ('CANCELLED','EXPIRED') then
    if new.cancelled_by is distinct from 'customer' then
      perform public._notify(new.customer_id, 'CANCELLED', 'Order ended', coalesce(new.reason, 'This order has ended.'), new.id);
    end if;
    if new.supplier_id is not null and new.cancelled_by is distinct from 'supplier' then
      perform public._notify(new.supplier_id, 'CANCELLED', 'Order ended', coalesce(new.reason, 'This order has ended.'), new.id);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists orders_notify on public.orders;
create trigger orders_notify after update of status on public.orders
  for each row execute function public._order_notify();

-- ---------- supplier trip cancel: the request goes back on the board ----------

create or replace function public.supplier_cancel_trip(p_order uuid, p_reason text, p_note text default '')
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders; r public.cancel_reasons; v_note text := left(trim(coalesce(p_note, '')), 200);
begin
  p := public._me();
  if p.role <> 'supplier' then raise exception 'Only suppliers can cancel a trip'; end if;

  select * into o from public.orders where id = p_order for update;
  if not found or o.supplier_id is distinct from p.id then raise exception 'Not your order'; end if;
  if o.status not in ('ACCEPTED','EN_ROUTE') then raise exception 'Only an accepted or en-route trip can be cancelled'; end if;

  select * into r from public.cancel_reasons where key = p_reason and role = 'supplier' and key like 'TRIP\_%';
  if not found or not (o.status = any (r.statuses)) then raise exception 'That reason is not available'; end if;
  if r.key = 'TRIP_OTHER' and char_length(v_note) < 3 then raise exception 'Add a short note for "Other"'; end if;

  update public.orders
     set status = 'REQUESTED', supplier_id = null, accepted_at = null, supply_deadline = null,
         arrived_at = null, buffer_deadline = null, pin = null, pin_attempts = 0, pin_locked = false,
         pin_regens = 0, last_supplier_id = p.id,
         accept_deadline = now() + make_interval(secs => public._cfg('accept_ttl')::float8)
   where id = o.id;

  -- The customer sees a neutral event; the supplier's reason stays in the admin log.
  perform public._log(o.id, 'supplier', p.id, 'Supplier cancelled the trip; request re-listed');
  insert into public.cancellations (order_id, actor_role, actor_id, from_status, to_status, reason_key, reason_label, note)
  values (o.id, 'supplier', p.id, o.status, 'REQUESTED', r.key, r.label, v_note);
end $$;

-- Re-created: refuses trip reasons and logs every cancellation for admin follow-up.
create or replace function public.cancel_order(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders; r public.cancel_reasons;
begin
  p := public._me();
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if (p.role = 'customer' and o.customer_id <> p.id) or (p.role = 'supplier' and o.supplier_id is distinct from p.id) then
    raise exception 'Not your order';
  end if;
  if o.status not in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED') then raise exception 'Order already ended'; end if;

  select * into r from public.cancel_reasons where key = p_reason and role = p.role;
  if not found or not (o.status = any (r.statuses)) then
    raise exception 'That reason is not available at this stage';
  end if;
  if r.key like 'TRIP\_%' then raise exception 'Use the trip cancel option'; end if;
  if r.after_buffer_only and not (o.status = 'ARRIVED' and now() > o.buffer_deadline) then
    raise exception 'Handover time has not ended yet';
  end if;

  insert into public.cancellations (order_id, actor_role, actor_id, from_status, to_status, reason_key, reason_label, note)
  values (o.id, p.role, p.id, o.status, 'CANCELLED', r.key, r.label, '');
  perform public._finish(o.id, 'CANCELLED', p.role, r.label, p.role);
end $$;

-- Re-created: a supplier who cancelled a trip cannot take the same request again.
create or replace function public.accept_order(p_order uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders;
begin
  p := public._me();
  if p.role <> 'supplier' then raise exception 'Only suppliers can accept requests'; end if;
  if not p.online then raise exception 'Go online to accept requests'; end if;

  -- Row lock serialises concurrent accepts: exactly one supplier wins.
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status <> 'REQUESTED' or o.accept_deadline <= now() then
    raise exception 'Request no longer available';
  end if;
  if o.last_supplier_id = p.id then
    raise exception 'You cancelled this trip, so another supplier will take it';
  end if;

  update public.orders
     set supplier_id = p.id, status = 'ACCEPTED', accepted_at = now(),
         supply_deadline = now() + make_interval(secs => public._cfg('supply_ttl')::float8),
         pin = public._gen_pin()
   where id = o.id;
  perform public._log(o.id, 'supplier', p.id, 'ACCEPTED');
end $$;

-- ---------- client RPCs: notifications ----------

create or replace function public.my_notifications() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  return jsonb_build_object(
    'unread', (select count(*) from public.notifications where user_id = p.id and read_at is null),
    'items', coalesce((
      select jsonb_agg(s.v order by s.ts desc) from (
        select jsonb_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'body', n.body,
                                  'at', extract(epoch from n.created_at), 'read', n.read_at is not null) as v,
               n.created_at as ts
          from public.notifications n
         where n.user_id = p.id
         order by n.created_at desc
         limit 20) s), '[]'::jsonb));
end $$;

create or replace function public.mark_notifications_read() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  update public.notifications set read_at = now() where user_id = p.id and read_at is null;
end $$;

-- ---------- admin RPCs: cancellation follow-up ----------

create or replace function public.admin_cancellations(p_open_only boolean default true) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._require_admin();
  return coalesce((
    select jsonb_agg(s.v order by s.ts desc) from (
      select jsonb_build_object('id', c.id, 'orderId', c.order_id, 'actor', c.actor_role,
                                'from', c.from_status, 'to', c.to_status, 'reason', c.reason_label,
                                'note', c.note, 'at', extract(epoch from c.occurred_at),
                                'done', c.follow_up_done, 'doneAt', extract(epoch from c.follow_up_at)) as v,
             c.occurred_at as ts
        from public.cancellations c
       where not p_open_only or not c.follow_up_done
       order by c.occurred_at desc
       limit 200) s), '[]'::jsonb);
end $$;

create or replace function public.admin_mark_followup(p_id bigint, p_done boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._require_admin();
  update public.cancellations
     set follow_up_done = p_done,
         follow_up_at = case when p_done then now() end,
         follow_up_by = case when p_done then auth.uid() end
   where id = p_id;
  if not found then raise exception 'Cancellation not found'; end if;
end $$;

-- ---------- scheduled jobs (run by pg_cron, not by clients) ----------

-- Reminds a customer whose latest delivery is at least reminder_days old and who has no active order.
create or replace function public.send_reminders() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0; v_days int := public._cfg('reminder_days')::int;
begin
  for r in
    select p.id from public.profiles p
     where p.role = 'customer'
       and (select max(o.ended_at) from public.orders o
             where o.customer_id = p.id and o.status = 'DELIVERED') < now() - make_interval(days => v_days)
       and not exists (select 1 from public.orders o
             where o.customer_id = p.id and o.status in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED'))
       and (p.last_reminded_at is null or p.last_reminded_at < now() - make_interval(days => v_days))
  loop
    perform public._notify(r.id, 'REMINDER', 'Time to buy water?', 'Order again when your supply runs low.', null);
    update public.profiles set last_reminded_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.purge_notifications() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  delete from public.notifications where created_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end $$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute $cron$select cron.schedule('wg-reminders', '0 8 * * *', 'select public.send_reminders()')$cron$;
    execute $cron$select cron.schedule('wg-purge-notifications', '20 3 * * *', 'select public.purge_notifications()')$cron$;
  end if;
end $$;

-- ---------- grants ----------

-- Internal helpers and scheduled jobs are not callable by signed-in users.
revoke all on function
  public._notify(uuid, text, text, text, uuid),
  public._order_notify(),
  public.send_reminders(),
  public.purge_notifications()
from public, anon, authenticated;

-- New functions are executable by PUBLIC by default; clear that before granting.
revoke all on function
  public.supplier_cancel_trip(uuid, text, text),
  public.my_notifications(),
  public.mark_notifications_read(),
  public.admin_cancellations(boolean),
  public.admin_mark_followup(bigint, boolean)
from public, anon;

grant execute on function
  public.supplier_cancel_trip(uuid, text, text),
  public.my_notifications(),
  public.mark_notifications_read(),
  public.admin_cancellations(boolean),
  public.admin_mark_followup(bigint, boolean)
to authenticated;
