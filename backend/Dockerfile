FROM maven:3.9-eclipse-temurin-17 AS builder

WORKDIR /build

COPY pom.xml .

RUN mvn dependency:go-offline -e

COPY src ./src

RUN mvn clean package -DskipTests -e && ls -la /build/target/

# Unpacked, because Java can only prepare classes ahead of time from plain jars
RUN cp target/weathercast-backend-*.jar app.jar && java -Djarmode=tools -jar app.jar extract --destination extracted

# Runtime stage
FROM eclipse-temurin:17-jre

WORKDIR /app

COPY --from=builder /build/extracted ./

# The free server sleeps when nobody visits and has very little processor, so starting quickly
# matters most. Quick, light compiling and one simple memory cleaner suit it.
ENV JAVA_TOOL_OPTIONS="-XX:TieredStopAtLevel=1 -XX:+UseSerialGC"

# Start once without a database and save the loaded classes, so real starts skip that work.
# On a tenth of a processor this cut starting from 117 seconds to about 40.
RUN java -XX:ArchiveClassesAtExit=app.jsa -Dspring.context.exit=onRefresh \
    -Dspring.flyway.enabled=false -Dspring.jpa.hibernate.ddl-auto=none \
    -Dspring.jpa.properties.hibernate.boot.allow_jdbc_metadata_access=false \
    -Dspring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect \
    -jar app.jar && test -s app.jsa

EXPOSE 8080

# Spring Boot automatically reads SPRING_PROFILES_ACTIVE env var
ENTRYPOINT ["java", "-XX:SharedArchiveFile=app.jsa", "-jar", "app.jar"]
