-- 0011_push_sender.sql
-- Schedules the push sender (Edge Function send-push) every minute.
-- Before running: deploy the function and set its secrets (see the setup notes in the commit).

-- Alerts that already exist are marked sent, so enabling push does not replay old ones.
update public.notifications set push_sent_at = now() where push_sent_at is null;

create extension if not exists pg_net;

-- Run once, using the same value you set as PUSH_CRON_SECRET for the function:
--   select vault.create_secret('<the shared secret>', 'push_cron_secret');

-- Replace <PROJECT_REF> with your Supabase project ref (the subdomain of the project URL).
select cron.unschedule(jobid) from cron.job where jobname = 'wg-send-push';
select cron.schedule('wg-send-push', '* * * * *', $cron$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret' limit 1)
    ),
    body := '{}'::jsonb
  );
$cron$);
