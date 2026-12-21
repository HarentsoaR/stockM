#!/bin/sh
# =============================================================================
# Clothes Management — container entrypoint.
#
# Runs as root ONLY long enough to make the mounted /storage volume writable
# by the non-root application user, then drops privileges and execs the JVM.
#
# Why this exists: /storage is a Docker named volume. When the volume was
# first created by an older image it could end up owned by root, which made
# every image upload fail with `AccessDeniedException: /storage/images/stock/...`
# even though the JVM is not root. Chown-ing here self-heals existing volumes
# and keeps a freshly created volume correct, without a manual `docker exec`.
# =============================================================================
set -e

STORAGE_ROOT="${STORAGE_ROOT:-/storage}"
APP_USER="spring"

# Ensure the whole storage layout exists and is owned by the app user.
mkdir -p \
  "$STORAGE_ROOT/images/stock" \
  "$STORAGE_ROOT/tickets" \
  "$STORAGE_ROOT/receipts" \
  "$STORAGE_ROOT/backups" \
  "$STORAGE_ROOT/logs" \
  "$STORAGE_ROOT/search-index"
chown -R "$APP_USER":"$APP_USER" "$STORAGE_ROOT"

# Drop root: the process that runs the app has exactly the old `USER spring`
# privileges. setpriv ships with util-linux (already in the Ubuntu JRE base).
exec setpriv --reuid="$APP_USER" --regid="$APP_USER" --clear-groups \
  java -XX:MaxRAMPercentage=75.0 -jar /app/app.jar
