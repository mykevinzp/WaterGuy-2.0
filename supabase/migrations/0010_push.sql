-- 0010_push.sql
-- Firebase Cloud Messaging: device tokens per signed-in user, and a sent marker
-- on notifications so the sender pushes each alert once.

create table if not exists public.push_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  token        text not null unique,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
-- No direct table access for clients; the RPCs below and the sender (service role) use it.
revoke all on public.push_tokens from anon, authenticated;

alter table public.notifications add column if not exists push_sent_at timestamptz;
create index if not exists notifications_unsent_idx
  on public.notifications (created_at) where push_sent_at is null;

-- ---------- client RPCs ----------

create or replace function public.save_push_token(p_token text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  if p_token is null or length(p_token) < 20 or length(p_token) > 512 then
    raise exception 'Invalid push token';
  end if;
  insert into public.push_tokens (user_id, token) values (p.id, p_token)
    on conflict (token) do update set user_id = excluded.user_id, last_seen_at = now();
end $$;

create or replace function public.remove_push_token(p_token text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me();
begin
  delete from public.push_tokens where token = p_token and user_id = p.id;
end $$;

revoke all on function public.save_push_token(text), public.remove_push_token(text) from public, anon;
grant execute on function public.save_push_token(text), public.remove_push_token(text) to authenticated;
