@echo off
REM Stop full stack (data persists in volume postgres_data)
cd /d %~dp0\..
docker compose down
echo Stopped. To wipe DB too: docker compose down --volumes
