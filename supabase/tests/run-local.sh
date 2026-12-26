#!/usr/bin/env bash
# Applies migrations to a fresh database and runs the tenant-isolation test.
set -euo pipefail
export PGHOST=${PGHOST:-localhost} PGPORT=${PGPORT:-54322} PGUSER=${PGUSER:-postgres}
DB=webassist_test
psql -d postgres -qc "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
psql -d $DB -q -v ON_ERROR_STOP=1 -f supabase/tests/00_local_bootstrap.sql
for f in supabase/migrations/*.sql; do psql -d $DB -q -v ON_ERROR_STOP=1 -f "$f"; done
psql -d $DB -v ON_ERROR_STOP=1 -f supabase/tests/isolation.sql
