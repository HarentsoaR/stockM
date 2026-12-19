#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# backup-db.sh — pg_dump backup (Step 35, Phase 14)
#
# Usage (from deployment/):
#   ./backup-db.sh                 # full backup of clothes_management
#
# Produces a timestamped, gzipped plain dump:
#   backups/db-YYYYMMDD-HHMMSS.sql.gz
# Keeps the most recent BACKUPS_KEEP files (default 14).
# Success and failure are appended to backups/backup.log.
# ---------------------------------------------------------------------------
set -u

cd "$(dirname "$0")"

DB_NAME="${POSTGRES_DB:-clothes_management}"
DB_USER="${POSTGRES_USER:-store_app}"
CONTAINER="${DB_CONTAINER:-clothes-management-db}"
KEEP="${BACKUPS_KEEP:-14}"

BACKUP_DIR="../backups"
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET="$BACKUP_DIR/db-$STAMP.sql.gz"

log() { echo "[$(date '+%F %T')] $*" >> "$BACKUP_DIR/backup.log"; }

# Read POSTGRES_PASSWORD + POSTGRES_DB from .env if present.
if [ -f .env ]; then
  . ./.env
  export $(grep -v '^#' .env | cut -d= -f1) 2>/dev/null || true
fi
DB_NAME="${POSTGRES_DB:-$DB_NAME}"
DB_USER="${POSTGRES_USER:-$DB_USER}"

echo "Dumping $DB_NAME from container $CONTAINER ..."
if docker exec "$CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" --no-owner --clean | gzip > "$TARGET"; then
  SIZE=$(wc -c < "$TARGET" | tr -d ' ')
  log "SUCCESS backup $TARGET ($SIZE bytes)"
  echo "OK: $TARGET ($SIZE bytes)"
else
  rm -f "$TARGET"
  log "FAILURE backup attempt ($STAMP)"
  echo "FAILED — see $BACKUP_DIR/backup.log" >&2
  exit 1
fi

# Retention: keep the newest $KEEP dumps only.
ls -1t "$BACKUP_DIR"/db-*.sql.gz 2>/dev/null | tail -n +$((KEEP + 1)) | while IFS= read -r old; do
  rm -f -- "$old"
  log "RETENTION removed $old"
done

# Copies belong on an external/independent device:
#   robocopy ..\backups \\<nas-or-drive>\backups /MIR   (Windows, scheduled task)
echo "Remember to copy the backup to an external or separate device."
