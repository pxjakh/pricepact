#!/usr/bin/env bash
# Applies every migration to a fresh database and runs the SQL tests.
# Needs a running Postgres. Defaults to a local socket; override with PGHOST/PGPORT/PGUSER.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=pricepact_test
export PGHOST=${PGHOST:-/tmp} PGPORT=${PGPORT:-5433} PGUSER=${PGUSER:-postgres}
dropdb --if-exists "$DB" >/dev/null
createdb "$DB"
psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/auth_stub.sql
for f in supabase/migrations/*.sql; do
  psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
for t in supabase/tests/*_test.sql; do
  psql -qAt -v ON_ERROR_STOP=1 -d "$DB" -f "$t"
done
