# Clothes Management Application

Locally hosted, multi-user clothes inventory and sales application
(Spring Boot 4 + Angular + PostgreSQL, deployed on one main PC over LAN).

## Status — Backend Phase 1 (Steps 1–2) ✅

- Spring Boot 4.1.2 project, Java 21, Maven
- Configuration externalisée (variables `DB_*`, `STORAGE_ROOT`, `STORE_TIMEZONE`…)
- PostgreSQL 18 provisionné par Docker Compose
- Flyway prêt (migrations à partir du Step 3)

## Structure

```text
backend/       Spring Boot app (build & run via Docker, no local Java needed)
deployment/    docker-compose.yml + config/.env (secrets, excluded from Git)
storage/       images, tickets, backups, logs — outside the packaged JAR
documentation/
```

## Démarrer en local (uniquement VS Code + Docker)

```bash
cd deployment
docker compose up -d          # PostgreSQL + backend
# API + (plus tard) frontend : http://localhost:8080
docker compose logs -f app    # follow startup logs
docker compose down           # stop
```

## Création du projet sans Java installé

```bash
cd backend
docker run --rm -v "${PWD}:/build" -v clothes-management-m2:/root/.m2 \
  -w /build maven:3.9-eclipse-temurin-21 mvn -B -ntp clean package
```

## Configuration

Tout est externalisé :

| Variable | Défaut (dev) | Rôle |
|---|---|---|
| `DB_HOST` / `DB_PORT` / `DB_NAME` | localhost / 5432 / clothes_management | Connexion PostgreSQL |
| `DB_USERNAME` / `DB_PASSWORD` | store_app / (env) | Utilisateur applicatif dédié |
| `STORAGE_ROOT` | `./storage` (dev) `/storage` (container) | Fichiers hors JAR |
| `STORE_TIMEZONE` | UTC | Fuseau du magasin |
| `APP_PORT` | 8080 | Port HTTP |

Secrets : `deployment/.env` (copie de `deployment/config/.env.example`) — **jamais versionné**.
