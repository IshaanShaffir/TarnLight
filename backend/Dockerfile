FROM maven:3.9-eclipse-temurin-17 AS builder

WORKDIR /build

COPY pom.xml .

RUN mvn dependency:go-offline -e

COPY src ./src

RUN mvn clean package -DskipTests -e && ls -la /build/target/

# Runtime stage
FROM eclipse-temurin:17-jre

WORKDIR /app

COPY --from=builder /build/target/weathercast-backend-*.jar app.jar

EXPOSE 8080

# Spring Boot automatically reads SPRING_PROFILES_ACTIVE env var
ENTRYPOINT ["java", "-jar", "app.jar"]
