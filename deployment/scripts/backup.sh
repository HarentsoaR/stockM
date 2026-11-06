#!/usr/bin/env bash
# Backup: PostgreSQL dump + app_storage snapshot (images, receipts, logs).
# Usage: ./scripts/backup.sh [target-dir]
set -euo pipefail
cd "$(dirname "$0")/../.."
# shellcheck disable=SC1091
if [ -f deployment/.env ]; then
  set -a; . deployment/.env; set +a
fi
DB="${POSTGRES_DB:-clothes_management}"
USER="${POSTGRES_USER:-store_app}"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="${1:-deployment/backups}"
mkdir -p "$OUT"
FILE="$OUT/db-$STAMP.sql.gz"
echo "Dumping Postgres -> $FILE"
docker exec clothes-management-db pg_dump -U "$USER" -d "$DB" | gzip > "$FILE"
echo "Snapshotting app_storage volume -> $OUT/storage-$STAMP.tar.gz"
docker run --rm -v deployment_app_storage:/src -v "$(pwd)/deployment/backups:/dst" alpine sh -c "cd /src && tar -czf /dst/storage-$STAMP.tar.gz ."
echo "Backup done: $OUT/db-$STAMP.sql.gz, $OUT/storage-$STAMP.tar.gz"
echo "Copy $OUT to an independent drive / external device (Step 35)."
echo "Test restore on a separate database before trusting it (see DOCKER.md)."
