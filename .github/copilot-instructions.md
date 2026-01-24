# WeatherCast Custom Instructions

## Project Overview

WeatherCast is a modern weather web application built with Java Spring Boot backend and Next.js frontend. Sprint 1 implements user accounts and authentication.

## Tech Stack Reference

**Backend**: Java 17, Spring Boot 3, PostgreSQL, Flyway, JWT, Swagger
**Frontend**: Next.js, TypeScript, Tailwind CSS, React Query, Axios
**DevOps**: Docker, Docker Compose, GitHub Actions

## Key Directories

- `/backend` - Spring Boot application (port 8080)
- `/frontend` - Next.js application (port 3000)
- `/docker-compose.yml` - Local development setup

## Running the Application

### Quick Start (Docker)

```bash
docker-compose up -d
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
