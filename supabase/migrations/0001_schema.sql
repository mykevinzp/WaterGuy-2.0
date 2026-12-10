-- 0001_schema.sql
-- Tables and config for the Water Guy MVP. Clients never query these tables
-- directly; access is granted only through the functions in 0002.

create extension if not exists pgcrypto with schema extensions;

-- Business constants, editable without a deploy.
create table public.app_config (
  key   text primary key,
  value numeric not null
);

insert into public.app_config (key, value) values
  ('min_bags', 5), ('max_bags', 200), ('price_per_bag', 400),
  ('accept_ttl', 300), ('supply_ttl', 1800), ('buffer_ttl', 900),
  ('abandon_after', 3600), ('retention_days', 90), ('max_pin_tries', 3),
  ('order_rate_per_hour', 10), ('pin_fail_per_hour', 10);

-- Fixed cancel reasons, per role and allowed status.
create table public.cancel_reasons (
  key               text primary key,
  label             text not null,
  role              text not null check (role in ('customer', 'supplier')),
  statuses          text[] not null,
  after_buffer_only boolean not null default false
);

insert into public.cancel_reasons (key, label, role, statuses, after_buffer_only) values
  ('CHANGED_MIND',              'Changed my mind',                          'customer', array['REQUESTED','ACCEPTED','EN_ROUTE'], false),
  ('SUPPLIER_TOO_LATE',         'Supplier is taking too long',              'customer', array['ACCEPTED','EN_ROUTE'], false),
  ('SUPPLIER_FALSE_ARRIVAL',    'Supplier marked arrived but is not here',  'customer', array['ARRIVED'], false),
  ('SUPPLIER_FAILED_HANDOVER',  'Supplier failed handover',                 'customer', array['ARRIVED'], false),
  ('CANNOT_SUPPLY',             'Cannot supply this order',                 'supplier', array['ACCEPTED','EN_ROUTE'], false),
  ('WRONG_LOCATION',            'Customer location incorrect',              'supplier', array['EN_ROUTE','ARRIVED'], false),
  ('CUSTOMER_UNAVAILABLE',      'Customer unavailable at handover',         'supplier', array['ARRIVED'], true),
  ('CUSTOMER_REFUSED_HANDOVER', 'Customer refused handover',                'supplier', array['ARRIVED'], false),
  ('REPORTED_REFUSED_PAYMENT',  'Reported refused payment (unverified)',    'supplier', array['ARRIVED'], false);

-- One row per account. Phone is unique, so one number cannot hold two roles.
-- Supabase Auth supplies the id; email sign-in is used until an SMS provider is added.
create table public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  role              text not null check (role in ('customer', 'supplier', 'admin')),
  full_name         text not null default '',
  company           text not null default '',
  phone             text not null unique check (phone ~ '^\+234[0-9]{10}$'),
  house_no          text not null default '',
  street            text not null default '',
  online            boolean not null default false,
  consent_at        timestamptz not null,
  consent_version   text not null,
  created_at        timestamptz not null default now()
);

create table public.orders (
  id              uuid primary key default gen_random_uuid(),
  customer_id     uuid not null references public.profiles(id),
  supplier_id     uuid references public.profiles(id),
  bags            int not null check (bags between 1 and 200),
  price_ngn       int not null,
  status          text not null default 'REQUESTED'
                  check (status in ('REQUESTED','ACCEPTED','EN_ROUTE','ARRIVED','DELIVERED','CANCELLED','EXPIRED')),
  landmark        text not null check (char_length(landmark) between 3 and 150),
  access_note     text not null default '' check (char_length(access_note) <= 200),
  house_no        text not null,
  street          text not null,
  -- Contact and location fields are cleared when the order ends (see _finish).
  customer_phone  text,
  customer_name   text,
  lat             float8,
  lng             float8,
  -- 6-digit handover PIN. Never granted to clients; returned only by customer_status().
  pin             text,
  pin_attempts    int not null default 0,
  pin_locked      boolean not null default false,
  pin_regens      int not null default 0,
  accept_deadline timestamptz not null,
  accepted_at     timestamptz,
  supply_deadline timestamptz,
  arrived_at      timestamptz,
  buffer_deadline timestamptz,
  ended_at        timestamptz,
  reason          text,
  cancelled_by    text,
  bags_confirmed  int,
  customer_done   boolean not null default false,
  support_completed boolean not null default false,
  created_at      timestamptz not null default now()
);
create index orders_status_idx on public.orders (status);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_supplier_idx on public.orders (supplier_id, created_at desc);

-- Kept after the order is purged, so supplier ratings survive the 90-day retention.
create table public.ratings (
  order_id    uuid primary key,
  supplier_id uuid not null references public.profiles(id),
  customer_id uuid not null references public.profiles(id),
  stars       int not null check (stars between 1 and 5),
  tag         text check (tag in ('ON_TIME','FRIENDLY','LATE','RUDE','SHORT_BAGS')),
  created_at  timestamptz not null default now()
);
create index ratings_supplier_idx on public.ratings (supplier_id);

create table public.order_events (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  actor       text not null,
  actor_id    uuid,
  event       text not null
);
create index order_events_order_idx on public.order_events (order_id, occurred_at);
create index order_events_actor_idx on public.order_events (actor_id, occurred_at);

-- Admin reasons are kept here, not in order_events, so customers and suppliers never see them.
create table public.admin_actions (
  id          bigint generated always as identity primary key,
  order_id    uuid not null,
  admin_id    uuid not null,
  action      text not null check (action in ('UNLOCK_PIN','COMPLETE','CANCEL')),
  reason      text not null,
  occurred_at timestamptz not null default now()
);
