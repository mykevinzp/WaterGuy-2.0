-- 0007_pin_at_rest.sql
-- Encrypts the handover PIN at rest. The PIN is stored as pgp_sym_encrypt output
-- (base64) and decrypted only where it is shown to the customer or checked at handover.
--
-- BEFORE RUNNING: create the key in Supabase Vault (SQL Editor), once:
--   select vault.create_secret('<a long random string, 40+ characters>', 'pin_key');
-- Do not change or delete that secret afterwards: every live PIN depends on it.

-- ---------- key access (internal; not granted to clients) ----------

create or replace function public._pin_key() returns text
language plpgsql stable security definer set search_path = public, vault, pg_temp as $$
declare v_key text;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'pin_key' limit 1;
  if v_key is null then raise exception 'PIN key is missing. Create the pin_key secret in Vault.'; end if;
  return v_key;
end $$;

-- Generates a new 6-digit PIN and returns it encrypted. Callers store the return value as-is.
create or replace function public._gen_pin() returns text
language plpgsql volatile set search_path = public, extensions, pg_temp as $$
declare v_plain text := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
begin
  return encode(extensions.pgp_sym_encrypt(v_plain, public._pin_key()), 'base64');
end $$;

-- Decrypts a stored PIN for display or comparison. Returns null when there is no PIN.
create or replace function public._open_pin(p text) returns text
language plpgsql stable set search_path = public, extensions, pg_temp as $$
begin
  if p is null then return null; end if;
  return extensions.pgp_sym_decrypt(decode(p, 'base64'), public._pin_key());
end $$;

-- ---------- encrypt PINs that are already stored (runs once) ----------

do $$
begin
  if not exists (select 1 from public.app_config where key = 'pin_encrypted_v1') then
    update public.orders
       set pin = encode(extensions.pgp_sym_encrypt(pin, public._pin_key()), 'base64')
     where pin is not null;
    insert into public.app_config (key, value) values ('pin_encrypted_v1', 1);
  end if;
end $$;

-- ---------- readers: decrypt where the PIN is used ----------

-- Customer view. Same as 0002, except the PIN is decrypted before it is returned.
create or replace function public._customer_view(o public.orders) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare v_sup jsonb;
begin
  -- Supplier name and rating after acceptance; supplier phone only while the job is live.
  select jsonb_build_object(
           'fullName', pr.full_name, 'company', pr.company,
           'phone', case when o.status in ('ACCEPTED','EN_ROUTE','ARRIVED') then pr.phone end,
           'rating', (select jsonb_build_object('avg', round(avg(r.stars), 1), 'count', count(*))
                      from public.ratings r where r.supplier_id = pr.id))
    into v_sup
    from public.profiles pr where pr.id = o.supplier_id;

  return jsonb_build_object(
    'id', o.id, 'bags', o.bags, 'price', o.price_ngn, 'status', o.status,
    'address', o.house_no || ', ' || o.street, 'landmark', o.landmark, 'accessNote', o.access_note,
    'createdAt', extract(epoch from o.created_at),
    'acceptDeadline', extract(epoch from o.accept_deadline),
    'supplyDeadline', extract(epoch from o.supply_deadline),
    'bufferDeadline', extract(epoch from o.buffer_deadline),
    'bufferExpired', o.status = 'ARRIVED' and now() > o.buffer_deadline,
    'reason', o.reason, 'bagsConfirmed', o.bags_confirmed,
    'pin', case when o.status in ('ACCEPTED','EN_ROUTE','ARRIVED') and not o.pin_locked then public._open_pin(o.pin) end,
    'pinLocked', o.pin_locked,
    'canRegen', o.status = 'ARRIVED' and o.pin_locked and o.pin_regens < 1 and now() <= o.buffer_deadline,
    'triesLeft', greatest(0, public._cfg('max_pin_tries') - o.pin_attempts),
    'cancelReasons', public._reasons('customer', o),
    'supplier', v_sup,
    'rated', exists (select 1 from public.ratings r where r.order_id = o.id),
    'log', public._log_json(o.id));
end $$;

-- Handover check. Same as 0002, except the stored PIN is decrypted before comparison.
create or replace function public.verify_pin(p_order uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles; o public.orders; v_max int := public._cfg('max_pin_tries')::int; v_left int;
begin
  p := public._me();
  if p.role <> 'supplier' then raise exception 'Only suppliers verify PINs'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found or o.supplier_id is distinct from p.id then raise exception 'Not your order'; end if;
  if o.status <> 'ARRIVED' then raise exception 'Mark arrived first'; end if;
  if now() > o.buffer_deadline then raise exception 'Handover time has ended. Cancel the order instead.'; end if;
  if o.pin_locked then raise exception 'PIN locked. Customer must regenerate it or contact support.'; end if;
  if (select count(*) from public.order_events e
      where e.actor_id = p.id and e.event like 'PIN failed%' and e.occurred_at > now() - interval '1 hour')
     >= public._cfg('pin_fail_per_hour') then
    raise exception 'Too many wrong PINs. Try again later.';
  end if;

  if p_pin = public._open_pin(o.pin) then
    perform public._finish(o.id, 'DELIVERED', 'supplier', null, null);
    return jsonb_build_object('ok', true);
  end if;

  v_left := v_max - (o.pin_attempts + 1);
  update public.orders
     set pin_attempts = pin_attempts + 1, pin_locked = (pin_attempts + 1 >= v_max)
   where id = o.id;
  perform public._log(o.id, 'supplier', p.id, 'PIN failed (attempt ' || (o.pin_attempts + 1) || '/' || v_max || ')');

  if v_left <= 0 then
    perform public._log(o.id, 'system', null, 'PIN locked');
    return jsonb_build_object('ok', false, 'error', 'Wrong PIN. Locked.');
  end if;
  return jsonb_build_object('ok', false, 'error', 'Wrong PIN. ' || v_left || ' attempt(s) left.');
end $$;

-- ---------- grants ----------

-- Key and PIN helpers are internal. Clients reach PINs only through the RPCs above.
revoke all on function
  public._pin_key(),
  public._gen_pin(),
  public._open_pin(text)
from public, anon, authenticated;
