#!/usr/bin/env bash
# Stop everything (data persists in the named volume postgres_data).
# Usage: ./scripts/stop.sh [--volumes]
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${1:-}" = "--volumes" ]; then
  echo "Stopping AND deleting the postgres_data volume (DATABASE WILL BE ERASED)."
  docker compose down --volumes
else
  docker compose down
  echo "Stopped. Data kept in volume postgres_data."
  echo "To fully wipe: docker compose down --volumes"
fi
