@echo off
REM Start full stack on Windows (Docker Desktop required)
cd /d %~dp0\..
if not exist .env (
  echo ERROR: deployment\.env missing - copy config\.env.example to .env and edit secrets
  exit /b 1
)
echo Starting...
docker compose up -d
docker compose ps
echo App: http://localhost:8080
echo Logs: docker compose logs -f app
