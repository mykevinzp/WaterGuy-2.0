# Water Guy

Water Guy is a Next.js App Router application backed by Supabase. It connects customers who need water with suppliers who can fulfil nearby requests.

## Stack

- Next.js (App Router)
- Supabase Postgres, Auth, RPCs, Row Level Security, and pg_cron
- Firebase Cloud Messaging for push notifications

## Included

- Customer, supplier, admin, sign-in, sign-up, recovery, alerts, history, and FAQ pages in `web/`.
- Supabase migrations `0001` through `0021` in `supabase/migrations/`.
- Database functions for the order lifecycle, PIN handling, cancellation, notifications, supplier distance, ratings, and account hygiene.
- Bag-based buy reminders: `send_reminders()` uses `app_config.days_per_bag` (0.8, so 5 bags last 4 days). "Running low" fires on day 4 and "Time to buy" on days 5 and 6, once per Lagos day.
- Drink water tracker (`WaterTracker.tsx`): log a drink with `log_drink()`, with a bottle that fills toward a 3-drink daily goal, a streak, 7-day tiles, and celebrations at goals and streak milestones. Day logic uses `Africa/Lagos`.
- Hydration prompt: "Did you drink water?" is sent by `send_hydration_reminders()` on a default slot schedule (07:00, 08:00, 10:00, 13:00, 15:30, 19:00, 21:00 Lagos time), or on the customer's 2–12 hour interval. Yes logs a drink. "Not yet" snoozes the prompt for 15 minutes (`snooze_hydration()`, migration `0021`).
- Row Level Security with client actions exposed through database functions.
- SQL tests in `supabase/tests/`, including RPC, admin, account, cancellation, PIN, hydration, water intake, and hydration snooze coverage.

## Local development

1. Create a Supabase project.
2. Apply every migration in `supabase/migrations/` in numeric order, or run `supabase db push`. Cron jobs (`wg-reminders` daily at 08:00, `wg-hydration` every 15 minutes, `wg-send-push`) are set up by `0003_cron.sql` and the later migrations.
3. If you apply `0007_pin_at_rest.sql`, create the `pin_key` secret in Supabase Vault first.
4. Copy `web/.env.example` to `web/.env.local` and set the Supabase URL and anon key.
5. Start the web app:

   ```bash
   cd web
   npm install
   npm run dev
   ```

To run the SQL test suite against a local PostgreSQL 16 instance:

```bash
supabase/tests/run_local.sh
```

## Create the first admin

Admin accounts are promoted in the database. Sign up through the app, then run this in the Supabase SQL editor:

```sql
update public.profiles
set role = 'admin'
where phone = '+234XXXXXXXXXX';
```

Sign in again and open `/admin`.

## Security rules

- Never expose or commit the Supabase service-role key.
- Every table must have Row Level Security enabled and client table grants removed.
- Add new user actions as database functions and call them through the typed wrappers in `web/lib/api.ts`.
- Keep `web/.env.local` local and uncommitted.

## Design

- `DESIGN.md` and `PRODUCT.md` describe the visual system and product rules. Touch targets are at least 44px and text meets WCAG AA.

## Current limitations

- Route protection is checked in the browser; the database still enforces authorization.
- Push delivery is implemented with Firebase Cloud Messaging; deployment still requires the project-specific Firebase and Supabase credentials.
- Review the terms and privacy notice with Nigerian counsel before a public launch.
