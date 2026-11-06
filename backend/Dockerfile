# ---------------------------------------------------------------------------
# Build stage — no Java/Maven needed on the host; everything runs in Docker.
# ---------------------------------------------------------------------------
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build

# Cache dependencies in their own layer for fast rebuilds
COPY pom.xml .
RUN mvn -B -ntp dependency:go-offline

COPY src ./src
RUN mvn -B -ntp package -DskipTests \
    && mv target/clothes-management.jar /build/app.jar

# ---------------------------------------------------------------------------
# Runtime stage
# ---------------------------------------------------------------------------
FROM eclipse-temurin:21-jre

# Non-root user; storage volume is mounted at /storage
RUN groupadd --system spring && useradd --system --gid spring --home /app spring \
    && mkdir -p /app /storage \
    && chown -R spring:spring /app /storage

WORKDIR /app
COPY --from=build /build/app.jar app.jar

USER spring

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=5 \
    CMD bash -c 'exec 3<>/dev/tcp/localhost/8080 && printf "GET / HTTP/1.0\r\n\r\n" >&3' || exit 1

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
