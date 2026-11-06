#!/usr/bin/env bash
# Start the full stack (postgres + app) from deployment/.
# Usage: ./scripts/start.sh [--build]
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "ERROR: deployment/.env missing — cp config/.env.example .env && edit secrets"; exit 1; }
if [ "${1:-}" = "--build" ]; then
  echo "Building images…"
  docker compose build --no-cache
fi
echo "Starting…"
docker compose up -d
docker compose ps
echo ""
echo "App is up at: http://localhost:${APP_PORT:-8080}"
echo "Logs: docker compose logs -f app"
