# WeatherCast - Weather Web Application

A modern weather web application with user authentication, displaying current weather and a 5-day forecast for user-selected locations using a public weather API.

## 🎯 Sprint 1: User Accounts & Authentication

This sprint implements user registration and login functionality with secure authentication using Spring Security and JWT tokens.

## 📋 Table of Contents

- [Project Structure](#project-structure)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Backend Setup](#backend-setup)
- [Frontend Setup](#frontend-setup)
- [Running the Application](#running-the-application)
- [API Documentation](#api-documentation)
- [Testing](#testing)
- [CI/CD](#cicd)

## 🏗️ Project Structure

```
WeatherCast/
├── backend/                          # Spring Boot backend application
│   ├── src/
│   │   ├── main/
│   │   │   ├── java/com/weathercast/
│   │   │   │   ├── controller/      # REST API controllers
│   │   │   │   ├── service/         # Business logic
│   │   │   │   ├── model/           # JPA entities
│   │   │   │   ├── repository/      # Data access layer
│   │   │   │   ├── dto/             # Data transfer objects
│   │   │   │   ├── security/        # JWT & security configs
│   │   │   │   └── config/          # Application configuration
│   │   │   └── resources/
│   │   │       ├── application.properties
│   │   │       └── db/migration/    # Flyway migrations
│   │   └── test/java/com/weathercast/
│   ├── pom.xml                      # Maven configuration
│   └── Dockerfile
├── frontend/                         # Next.js frontend application
│   ├── app/
│   │   ├── auth/                    # Authentication pages
│   │   ├── dashboard/               # Dashboard pages
│   │   └── page.tsx                 # Home page
│   ├── components/                  # Reusable components
│   ├── lib/                         # Utilities and services
│   ├── types/                       # TypeScript types
│   ├── package.json
│   ├── .env.local                   # Environment variables
│   └── Dockerfile
├── docker-compose.yml               # Docker Compose configuration
├── .github/
│   ├── workflows/ci.yml             # GitHub Actions CI pipeline
│   └── copilot-instructions.md      # Copilot instructions
└── README.md
```

## 🛠️ Tech Stack

### Backend

- **Java 17** with Spring Boot 3
- **Spring Security** for authentication & authorization
- **Spring Data JPA** (Hibernate) for database access
- **PostgreSQL** as primary database
- **Flyway** for database migrations
- **JWT (JJWT)** for token-based authentication
- **Springdoc OpenAPI** (Swagger) for API documentation
- **Maven** for dependency management

### Frontend

- **Next.js** with React and TypeScript
- **Tailwind CSS** for styling
- **TanStack Query** (React Query) for data fetching
- **React Hook Form** for form management
- **Zod** for validation
- **Axios** for HTTP requests

### DevOps

- **Docker** for containerization
- **Docker Compose** for local development
- **PostgreSQL 16** (containerized)
- **GitHub Actions** for CI/CD

### Testing

- **JUnit 5** for backend unit tests
- **Mockito** for mocking
- **Testcontainers** for integration tests
- **React Testing Library** for frontend unit tests
- **Playwright** for end-to-end tests

## 🚀 Getting Started

### Prerequisites

- **JDK 17+** installed
- **Node.js 20+** installed
- **Maven 3.9+** installed
- **PostgreSQL 16** (or use Docker)
- **Docker & Docker Compose** (for containerized setup)
- **Git** for version control

### Clone the Repository

```bash
git clone https://github.com/yourusername/weathercast.git
cd weathercast
```

## 🔧 Backend Setup

### 1. Configure Environment Variables

Create a `.env` file in the backend root directory (optional):

```bash
JWT_SECRET=your-super-secret-key-change-this-in-production
```

If not set, the application will use a default value from `application.properties`.

### 2. Set Up PostgreSQL

**Option A: Using Docker Compose (Recommended)**

```bash
docker-compose up -d postgres
```

**Option B: Manual PostgreSQL Setup**

```bash
# Create database and user
createdb weathercast
createuser weathercast_user
```

Then configure connection in `backend/src/main/resources/application.properties`:

```properties
spring.datasource.url=jdbc:postgresql://localhost:5432/weathercast
spring.datasource.username=weathercast_user
spring.datasource.password=weathercast_password
```

### 3. Build and Run Backend

```bash
cd backend

# Build the project
mvn clean package

# Run the application
mvn spring-boot:run

# Or run the JAR directly
java -jar target/weathercast-backend-0.0.1-SNAPSHOT.jar
```

The backend will start on `http://localhost:8080/api`

### 4. View API Documentation

Once the backend is running, visit:

- **Swagger UI**: `http://localhost:8080/api/swagger-ui.html`
- **API Docs (JSON)**: `http://localhost:8080/api/v3/api-docs`

## 🎨 Frontend Setup

### 1. Install Dependencies

```bash
cd frontend

npm install
```

### 2. Configure Environment Variables

The `.env.local` file is already configured:

```env
NEXT_PUBLIC_API_URL=http://localhost:8080/api
```

Update if your backend runs on a different URL.

### 3. Run Development Server

```bash
npm run dev
```

Frontend will be available at `http://localhost:3000`

### 4. Build for Production

```bash
npm run build
npm start
```

## 🐳 Running with Docker Compose

The easiest way to run the entire application:

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop all services
docker-compose down

# Remove volumes (caution: deletes database)
docker-compose down -v
```

Services:

- **PostgreSQL**: `localhost:5432`
- **Backend**: `http://localhost:8080/api`
- **Frontend**: `http://localhost:3000`

## 📚 API Documentation

### Authentication Endpoints

#### Register

```bash
POST /auth/register
Content-Type: application/json

{
  "username": "john_doe",
  "email": "john@example.com",
  "password": "securepassword123"
}

Response: 201 Created
{
  "token": "eyJhbGc...",
  "type": "Bearer",
  "id": 1,
  "username": "john_doe",
  "email": "john@example.com"
}
```

#### Login

```bash
POST /auth/login
Content-Type: application/json

{
  "usernameOrEmail": "john_doe",
  "password": "securepassword123"
}

Response: 200 OK
{
  "token": "eyJhbGc...",
  "type": "Bearer",
  "id": 1,
  "username": "john_doe",
  "email": "john@example.com"
}
```

### Using the Token

Include the token in the `Authorization` header:

```bash
Authorization: Bearer <your-token-here>
```

## 🧪 Testing

### Backend Testing

```bash
cd backend

# Run all tests
mvn test

# Run with coverage
mvn clean test jacoco:report

# Run specific test class
mvn test -Dtest=AuthServiceTest
```

### Frontend Testing

```bash
cd frontend

# Run unit tests
npm test

# Run E2E tests
npm run test:e2e

# Run tests in watch mode
npm test -- --watch
```

## 📦 CI/CD Pipeline

GitHub Actions automatically runs on push/PR to `main` or `develop` branches:

1. **Backend Tests**: Unit tests with JUnit 5 & Mockito
2. **Frontend Tests**: Linting and unit tests
3. **Docker Build**: Builds both backend and frontend Docker images

Check `.github/workflows/ci.yml` for details.

## 🔒 Security Features

- **JWT Token Authentication**: Stateless, secure token-based authentication
- **Password Encryption**: BCrypt for secure password hashing
- **CORS Configuration**: Restricted to `http://localhost:3000` (update for production)
- **Input Validation**: Bean Validation on all DTOs
- **SQL Injection Prevention**: Using JPA parameterized queries

## 📝 Database Migrations

Flyway manages database schema:

Migrations are stored in: `backend/src/main/resources/db/migration/`

File naming convention: `V<version>__<description>.sql`

Example: `V1__Create_users_table.sql`

To add a new migration:

1. Create a new SQL file with version number
2. Add to the migration directory
3. Restart the application (Flyway runs automatically)

## 🚨 Known Limitations (Sprint 1)

- No email verification implemented
- Password reset not yet implemented
- No role-based access control (RBAC)
- No refresh token mechanism
- Weather API integration not yet completed

## 📋 Upcoming Sprints

- **Sprint 2**: Weather API integration with design patterns
- **Sprint 3**: Dashboard features and locations
- **Sprint 4**: Sharing and notifications

## 💡 Development Tips

### Hot Reload

Both backend and frontend support hot reload during development:

- **Backend**: Spring DevTools (automatic on file changes)
- **Frontend**: Next.js fast refresh (automatic on file changes)

### Debug Backend

1. Add breakpoints in IDE
2. Run with: `mvn spring-boot:run`
3. Connect IDE debugger to port 5005

### Environment Variables

Create `.env` files for sensitive data:

- Backend: `.env` (used by Docker Compose)
- Frontend: `.env.local` (Next.js specific)

## 📧 Support

For issues or questions, please create a GitHub issue.

## 📄 License

This project is licensed under the MIT License.

---

**Last Updated**: January 17, 2026
