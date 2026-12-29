#!/usr/bin/env bash
# Rebuilds a scratch database from the migrations and runs the RPC tests.
# Needs a local PostgreSQL 16 server. Set PGHOST, PGUSER if not using the defaults.
set -euo pipefail
cd "$(dirname "$0")/.."

H=${PGHOST:-/var/tmp}
U=${PGUSER:-postgres}
DB=${DB:-wg_test}

dropdb --if-exists -h "$H" -U "$U" "$DB"
createdb -h "$H" -U "$U" "$DB"

for f in tests/00_local_stub.sql migrations/0001_schema.sql migrations/0002_rls_and_functions.sql migrations/0003_cron.sql migrations/0004_admin.sql migrations/0005_dashboard.sql migrations/0006_cancel_notify.sql migrations/0007_pin_at_rest.sql migrations/0008_accounts_and_hygiene.sql migrations/0009_clear_notifications.sql migrations/0010_push.sql migrations/0012_nearby_request_push.sql migrations/0013_customer_ratings.sql migrations/0014_supplier_distance.sql migrations/0015_taken_and_location.sql migrations/0016_pin_reassign_hydration.sql migrations/0017_my_profile_hydration_off.sql migrations/0018_saved_addresses.sql migrations/0019_recipient_address.sql migrations/0020_water_intake.sql migrations/0021_hydration_snooze.sql migrations/0022_water_stats_snooze.sql migrations/0023_prompt_answered.sql migrations/0025_next_reminder.sql tests/rpc_test.sql tests/admin_test.sql tests/cancel_notify_test.sql tests/pin_at_rest_test.sql tests/accounts_test.sql tests/pin_reassign_hydration_test.sql tests/saved_addresses_test.sql tests/water_intake_test.sql tests/hydration_snooze_test.sql tests/next_reminder_test.sql; do
  echo "== $f"
  psql -q -v ON_ERROR_STOP=1 -h "$H" -U "$U" -d "$DB" -f "$f"
done
