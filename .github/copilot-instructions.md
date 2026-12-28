# WeatherCast Custom Instructions

## Project Overview

WeatherCast draws the real sky over a city and lets you scrub through the next 48 hours. The Next.js frontend fetches weather directly from Open-Meteo; the Spring Boot backend handles accounts, preferences, and saved and shared cities.

## Tech Stack Reference

**Backend**: Java 17, Spring Boot 4, PostgreSQL, Flyway, JWT, Swagger
**Frontend**: Next.js, TypeScript, Tailwind CSS, TanStack Query, Axios, WebGL
**DevOps**: Docker, Docker Compose, GitHub Actions

## Key Directories

- `/backend` - Spring Boot application (port 8080)
- `/frontend` - Next.js application (port 3000)
- `/docker-compose.yml` - Local development setup

## Running the Application

### Quick Start (Docker)

```bash
docker compose up -d
```

### Manual Start

```bash
# Terminal 1: Backend
cd backend && mvn spring-boot:run

# Terminal 2: Frontend
cd frontend && npm run dev
```

## Database

PostgreSQL automatically migrates on backend startup via Flyway.

## API Documentation

Swagger UI available at `http://localhost:8080/api/swagger-ui.html`

## Important Notes

- JWT token expiration: 24 hours (configurable via `jwt.expiration`)
- CORS configured for `http://localhost:3000`
- Password is BCrypt encrypted
- All authentication endpoints require JSON with proper validation
