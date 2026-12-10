# =============================================================================
# Clothes Management — full-stack image (Angular SPA + Spring Boot API)
#
# Build context: project root (.)
#   docker build -t clothes-management:latest .
#
# Compose uses it via:
#   build:
#     context: ..
#     dockerfile: Dockerfile
#
# The Angular build output is copied into Spring Boot's classpath:/static/
# so a SINGLE container serves both the API and the SPA on port 8080
# (matches the production architecture in clothes-management-spec.md §3).
#
# NOTE on frontend build:
#   In a fully online environment the ideal is a 3-stage build where the
#   frontend is built in a first stage (node:22-alpine) from source.
#   For offline / LAN hosts without a Docker registry, the frontend is built
#   on the HOST once (`npm --prefix frontend ci && npm --prefix frontend run build`)
#   and this Dockerfile simply embeds the resulting `frontend/dist/frontend/browser/`.
#   The Dockerfile below therefore works OFFLINE with only the cached
#   Maven/JRE images (postgres/maven/temurin are cached locally).
#   To do the fully in-container frontend build, add a Stage 1 (node:22-alpine)
#   and uncomment the COPY --from=frontend-build line (see git history).
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1 — Backend (Maven, offline-friendly, frontend static embedded)
# -----------------------------------------------------------------------------
FROM maven:3.9-eclipse-temurin-21 AS backend-build
WORKDIR /build

# Cache Maven deps
COPY backend/pom.xml pom.xml
RUN mvn -B -ntp dependency:go-offline

COPY backend/src ./src

# Embed SPA build into classpath:/static/ BEFORE packaging.
# `frontend/dist/frontend/browser/` must exist (host step: npm run build).
RUN mkdir -p src/main/resources/static
COPY frontend/dist/frontend/browser/. src/main/resources/static/
RUN test -f src/main/resources/static/index.html || \
    (echo "ERREUR: frontend/dist/frontend/browser/index.html introuvable. " && \
     echo "Lancez d'abord : npm --prefix frontend ci && npm --prefix frontend run build" && exit 1)

# Package (skip tests for image speed; tests run via ./scripts/ci.sh or `npm test`)
RUN mvn -B -ntp package -DskipTests \
    && mv target/clothes-management.jar /build/app.jar

# -----------------------------------------------------------------------------
# Stage 2 — Minimal runtime
# -----------------------------------------------------------------------------
FROM eclipse-temurin:21-jre
LABEL org.opencontainers.image.title="Clothes Management"
LABEL org.opencontainers.image.description="Angular SPA + Spring Boot API (LAN, single port 8080)"

# Non-root user; storage volume is mounted at /storage (images, tickets, logs, backups)
RUN groupadd --system spring && useradd --system --gid spring --home /app spring \
    && mkdir -p /app /storage \
    && chown -R spring:spring /app /storage

WORKDIR /app
COPY --from=backend-build /build/app.jar app.jar

# Entrypoint runs as root just long enough to fix the /storage volume
# ownership (named volumes can be created as root by an older image), then
# drops to the non-root `spring` user via setpriv before starting the JVM.
# This is what keeps image uploads writable across rebuilds/volumes.
COPY docker-entrypoint.sh /app/docker-entrypoint.sh
RUN chmod +x /app/docker-entrypoint.sh

EXPOSE 8080

# Lightweight healthcheck: TCP probe (no curl/wget in JRE image)
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=5 \
    CMD bash -c 'exec 3<>/dev/tcp/localhost/8080 && printf "GET / HTTP/1.0\r\n\r\n" >&3' || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
