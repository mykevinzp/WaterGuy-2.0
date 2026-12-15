-- Local-only stub: mimics the parts of Supabase the migrations rely on
-- (auth schema, auth.uid(), anon/authenticated roles). Not for production.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

create schema if not exists auth;
create schema if not exists extensions;
create table if not exists auth.users (id uuid primary key);

create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

-- Vault stub: Supabase Vault exposes decrypted_secrets(name, decrypted_secret).
-- The key here is a local test value only.
create schema if not exists vault;
create or replace view vault.decrypted_secrets as
  select 'pin_key'::text as name, 'local-test-key-not-a-secret-0123456789'::text as decrypted_secret;

-- auth.users columns the account functions read and write (Supabase has these).
alter table auth.users
  add column if not exists email text,
  add column if not exists encrypted_password text,
  add column if not exists banned_until timestamptz;
