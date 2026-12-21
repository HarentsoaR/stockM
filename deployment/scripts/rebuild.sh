#!/usr/bin/env bash
# Rebuild the full-stack image (frontend + backend built inside Docker) and restart app.
# Usage: ./scripts/rebuild.sh [--no-cache]
set -euo pipefail
cd "$(dirname "$0")/../.."
echo "Building app image (frontend + backend inside Docker)…"
if [ "${1:-}" = "--no-cache" ]; then
  docker compose --project-directory deployment build --no-cache app
else
  docker compose --project-directory deployment build app
fi
docker compose --project-directory deployment up -d app
docker compose --project-directory deployment ps
docker compose --project-directory deployment logs --tail=30 app
