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
# The image is fully self-contained: Stage 1 builds the Angular SPA from
# source (node:22-alpine), Stage 2 embeds that static build in Spring Boot's
# classpath:/static/ and packages the JAR (maven), Stage 3 is the minimal JRE.
# A fresh clone on another machine only needs Docker + Docker Compose — no
# local Node, npm, Java or Maven install, and no pre-built frontend/dist.
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1 — Angular SPA (production build)
# -----------------------------------------------------------------------------
FROM node:22-alpine AS frontend-build
WORKDIR /build/frontend
ENV NG_CLI_ANALYTICS=false

# Cache npm dependencies from the lockfile before copying sources.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./
RUN npm run build

# -----------------------------------------------------------------------------
# Stage 2 — Backend (Maven) + embedded frontend static files
# -----------------------------------------------------------------------------
FROM maven:3.9-eclipse-temurin-21 AS backend-build
WORKDIR /build

# Cache Maven deps
COPY backend/pom.xml pom.xml
RUN mvn -B -ntp dependency:go-offline

COPY backend/src ./src

# Embed the SPA build into classpath:/static/ BEFORE packaging.
RUN mkdir -p src/main/resources/static
COPY --from=frontend-build /build/frontend/dist/frontend/browser/ ./src/main/resources/static/
RUN test -f src/main/resources/static/index.html || \
    (echo "ERREUR: frontend/dist/frontend/browser/index.html introuvable dans le build stage." && exit 1)

# Package (skip tests for image speed; tests run via CI / mvn test)
RUN mvn -B -ntp package -DskipTests \
    && mv target/clothes-management.jar /build/app.jar

# -----------------------------------------------------------------------------
# Stage 3 — Minimal runtime
# -----------------------------------------------------------------------------
FROM eclipse-temurin:21-jre
LABEL org.opencontainers.image.title="Clothes Management"
LABEL org.opencontainers.image.description="Angular SPA + Spring Boot API (LAN, single port 8080)"

# Non-root user; storage volume is mounted at /storage (images, tickets, logs, backups, search index)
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
