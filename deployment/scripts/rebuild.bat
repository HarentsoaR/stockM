@echo off
REM Rebuild image + restart app
cd /d %~dp0\..\..
echo Building frontend...
call npm --prefix frontend ci
call npm --prefix frontend run build
echo Building image...
docker compose --project-directory deployment build app
docker compose --project-directory deployment up -d app
docker compose --project-directory deployment logs --tail=30 app
