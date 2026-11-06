# Local Development — Quick Guide (VS Code + Docker only)

Prereq: only VS Code and Docker Desktop/M Engine. No local Java/Maven needed.

## 1. One-time setup

```bash
cd deployment
cp config/.env.example .env      # then edit POSTGRES_PASSWORD
```

## 2. Build the backend (optional — compose builds it itself)

Deps are cached in the Docker volume `clothes-management-m2`, so
rebuilds are fast (~10s with cache):

```bash
cd backend
docker run --rm -v "${PWD}:/build" -v clothes-management-m2:/root/.m2 \
  -w /build maven:3.9-eclipse-temurin-21 mvn -B -ntp clean package
```

## 3. Start everything

```bash
cd deployment
docker compose up -d             # postgres + app
docker compose logs -f app       # wait for "Started ClothesManagementApplication"
```

- API: http://localhost:8080 (HTTP 401 by default — Spring Security is in place, auth is configured in Phase 3)
- OpenAPI (behind auth for now): `/v3/api-docs`, `/swagger-ui/index.html`
- PostgreSQL: bound to 127.0.0.1:5432 only (`store_app` / password from `.env`)

## 4. Stop / reset

```bash
docker compose down              # stop (keep data)
docker compose down -v           # stop + wipe the database volume
```

## 5. Smoke-test checklist (Steps 1–2 deliverable)

Verified on 2026-11-05:

- [x] `mvn clean package` BUILD SUCCESS (Java 21, Spring Boot 4.1.2)
- [x] App starts: `Started ClothesManagementApplication in ~12s`
- [x] Pool Hikari `clothes-management-pool` starts against PostgreSQL 18.6
- [x] DB connection as the dedicated user `store_app` on database `clothes_management`
- [x] HTTP reachable on 8080 (401 = Spring Security lock screen, expected before Phase 3)
- [x] Logs written to `storage/logs/application.log` — outside the packaged JAR
- [x] All connection settings injected only via environment variables (`DB_*`, `STORAGE_ROOT`, `STORE_TIMEZONE`)

## 6. Flyway

Flyway is enabled (`spring.flyway.locations=classpath:db/migration`) but no
migration exists yet. The first one, `V1__initial_schema.sql`, is Step 3.
