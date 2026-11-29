
# Stage 1: Build the Spring Boot application
FROM --platform=linux/amd64 maven:3.9-eclipse-temurin-25 AS build

WORKDIR /app

COPY . .

RUN mvn -DskipTests package

# Stage 2: Run the application
FROM eclipse-temurin:25-jre

WORKDIR /app

COPY --from=build /app/target/*.jar app.jar

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "app.jar"]
