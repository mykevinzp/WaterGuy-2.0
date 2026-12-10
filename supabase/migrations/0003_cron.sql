-- 0003_cron.sql
-- Schedules the timers and retention. Runs only where pg_cron is available
-- (Supabase provides it; the local test database does not, so this is skipped there).

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    execute $cron$select cron.schedule('wg-expire-orders', '* * * * *', 'select public.expire_orders()')$cron$;
    execute $cron$select cron.schedule('wg-purge-old-data', '17 3 * * *', 'select public.purge_old_data()')$cron$;
  end if;
end $$;
