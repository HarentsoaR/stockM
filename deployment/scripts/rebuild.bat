@echo off
REM Rebuild app image (frontend + backend built inside Docker) and restart app
cd /d %~dp0\..\..
echo Building app image...
docker compose --project-directory deployment build app
docker compose --project-directory deployment up -d app
docker compose --project-directory deployment logs --tail=30 app
