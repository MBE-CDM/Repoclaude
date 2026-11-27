# Middleware FIMP-01 – image d'exécution (le job est lancé par l'ordonnanceur : un conteneur = une exécution).
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src src
RUN mvn -q -B package -DskipTests

FROM eclipse-temurin:17-jre
RUN useradd --system --uid 10001 fimp01 && mkdir -p /var/lib/fimp01 && chown fimp01 /var/lib/fimp01
COPY --from=build /src/target/middleware-fimp01-*.jar /app/middleware-fimp01.jar
USER fimp01
# Secrets (INFOCENTRE_PASSWORD, HUB_SFTP_*, RABBITMQ_PASSWORD, HUB_OAUTH_SECRET…) injectés à l'exécution, jamais dans l'image.
VOLUME ["/var/lib/fimp01"]
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/middleware-fimp01.jar"]
