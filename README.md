# Water Guy MVP

Next.js (App Router) + Supabase (Postgres, Auth, Realtime later) + Firebase (push later).
Built for free tiers only.

## What is in place

- `supabase/migrations/` — schema, row-level security, and every business rule as a Postgres function.
  - `0001_schema.sql` tables and config (prices, timers and cancel reasons live in tables, not code).
  - `0002_rls_and_functions.sql` clients get no table access. They call functions only.
  - `0003_cron.sql` schedules timer expiry each minute and retention purge daily (needs pg_cron).
- `supabase/tests/` — 33 checks covering the order lifecycle, PIN lockout and regeneration,
  privacy (no phone or house number before acceptance), race handling, RLS and retention.
  Run `supabase/tests/run_local.sh` against a local PostgreSQL 16.
- `supabase/migrations/0004_admin.sql` — admin functions and a private audit table. Support reasons never reach the order timeline.
- `web/` — Next.js app with working pages:
  - `/sign-up` customers and suppliers: email, password (confirmed, with strength rules), recovery passphrase and consent.
  - `/sign-in` email and password sign-in, routed by role. `/recover` resets a forgotten password with the recovery passphrase.
  - `/admin` dashboard: metrics, flagged orders, reset PIN, support complete and cancel.
  - `/customer` and `/supplier` are placeholders behind the sign-in gate. Ordering screens are next.
  `lib/api.ts` has typed wrappers for each function. `lib/useAccount.ts` loads the profile.

## Create the first admin

Admin accounts can't be created in the app. Sign up as a customer first, then in the SQL editor run:

    update public.profiles set role = 'admin' where phone = '+234XXXXXXXXXX';

Sign in at `/sign-in` with that email, and the admin page opens at `/admin`.

## Set up Supabase (free plan)

1. Create a project at supabase.com (choose the region closest to your users).
2. Run the migrations in order in the SQL editor, or with the Supabase CLI (`supabase db push`).
   Skip nothing. `0003` enables pg_cron on Supabase. `0007` needs the `pin_key` secret in Vault first (see its header).
3. Auth → Providers → Email: keep Email enabled and sign-in by password.
   Auth → Policies (password requirements): minimum length 10, with letters, digits and symbols, to match the app.
   Email confirmation is off for the pilot, so sign-up does not send a code. Anyone can register with an email address they do not own, so keep pilot sign-ups to people you know. Turn confirmation back on (and set up custom SMTP through Resend) before public launch.
4. Copy `web/.env.example` to `web/.env.local` and fill in the URL and anon key.
5. `cd web && npm install && npm run dev`.

## Rules to keep

- Never expose the service role key to the browser or commit it.
- Every new table needs RLS enabled and no client grants. Use a function for each new action.
- Keep logic in the database, not the client. The client shows what the functions return.

## Known gaps before pilot

- Customer ordering screen and supplier board. Both need the functions already in place.
- Route protection at the edge (in Next 16 this is `proxy.ts`). Pages currently check the session in the browser. The database still refuses unauthorised calls.
- Admin is a single page without audit search or filters.
- Push notifications (Firebase Cloud Messaging) for suppliers and customers when the app is closed.
- Polling is used for live status. Realtime can replace it later.
- Terms and privacy notice must be updated to name the email provider and reviewed by Nigerian counsel.
- `web/.env.local` is only for local builds. Do not commit it.
- The PIN is stored in plain text while the order is live, so the customer can see it. It is never granted to clients and is cleared when the order ends.
