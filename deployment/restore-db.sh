#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# restore-db.sh — Restore a pg_dump backup produced by backup-db.sh
# (Step 35/38, Phase 14).
#
# Usage (from deployment/):
#   ./restore-db.sh backups/db-YYYYMMDD-HHMMSS.sql.gz [target_database]
#
# Default target_database = "restore_test" — the dump is restored into a
# SEPARATE database (never over the live one) so the restoration can be
# TESTED (planning: "a backup is not reliable until restoration was tested").
# To actually replace the live database, restore it into clothes_management
# explicitly after stopping the app.
# ---------------------------------------------------------------------------
set -u

cd "$(dirname "$0")"

DUMP="${1:?usage: restore-db.sh <backups/db-*.sql.gz> [target_db]}"
TARGET="${2:-restore_test}"

DB_USER="${POSTGRES_USER:-store_app}"
CONTAINER="${DB_CONTAINER:-clothes-management-db}"

if [ -f .env ]; then
  # shellcheck disable=SC1091
  . ./.env
fi
DB_USER="${POSTGRES_USER:-$DB_USER}"

if [ ! -f "$DUMP" ]; then
  echo "Backup file not found: $DUMP" >&2
  exit 1
fi

echo "Restoring $DUMP into database '$TARGET' (container $CONTAINER) ..."
# Recreate the target database from scratch (idempotent restore).
docker exec "$CONTAINER" psql -U "$DB_USER" -d postgres \
  -c "DROP DATABASE IF EXISTS \"$TARGET\";" \
  -c "CREATE DATABASE \"$TARGET\";"

if gunzip -c "$DUMP" | docker exec -i "$CONTAINER" psql -U "$DB_USER" -d "$TARGET" -q; then
  echo "Restore OK — row counts (sanity check):"
  for T in users products product_variants sales sale_items payments stock_movements; do
    COUNT=$(docker exec "$CONTAINER" psql -U "$DB_USER" -d "$TARGET" -t -A \
      -c "SELECT count(*) FROM $T;" 2>/dev/null || echo "?")
    printf "  %-24s %s\n" "$T" "$COUNT"
  done
  echo "Verification queries (Flyway + recent sales):"
  docker exec "$CONTAINER" psql -U "$DB_USER" -d "$TARGET" \
    -c "SELECT version, success FROM flyway_schema_history ORDER BY installed_rank;" \
    -c "SELECT sale_number, status FROM sales ORDER BY created_at DESC LIMIT 3;"
else
  echo "RESTORE FAILED" >&2
  exit 1
fi
