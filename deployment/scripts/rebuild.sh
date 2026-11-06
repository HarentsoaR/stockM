#!/usr/bin/env bash
# Rebuild the full-stack image (frontend + backend) and restart app.
# Usage: ./scripts/rebuild.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
echo "Building frontend (Angular production)…"
npm --prefix frontend ci
npm --prefix frontend run build
echo "Building app image…"
if [ "${1:-}" = "--no-cache" ]; then
  docker compose --project-directory deployment build --no-cache app
else
  docker compose --project-directory deployment build app
fi
docker compose --project-directory deployment up -d app
docker compose --project-directory deployment ps
docker compose --project-directory deployment logs --tail=30 app
