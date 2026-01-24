# WeatherCast - Quick Command Reference

## 🚀 Getting Started

### Start Everything with Docker

```bash
cd e:/Projects/WeatherCast
docker-compose up -d
```

### Access the Application

- Frontend: http://localhost:3000
- Backend API: http://localhost:8080/api
- Swagger UI: http://localhost:8080/api/swagger-ui.html

### Stop Everything

```bash
docker-compose down
```

---

## 🔧 Backend Commands

### Development

```bash
cd backend

# Run with hot reload
mvn spring-boot:run

# Run tests
mvn test

# Run specific test
mvn test -Dtest=AuthServiceTest

# Build JAR
mvn clean package

# View dependency tree
mvn dependency:tree

# Check for outdated dependencies
mvn versions:display-dependency-updates
```

### Building Docker Image

```bash
cd backend

# Build image
docker build -t weathercast-backend:latest .

# Run container
docker run -p 8080:8080 -e SPRING_DATASOURCE_URL=jdbc:postgresql://host.docker.internal:5432/weathercast weathercast-backend:latest
```

### Database Access (if running locally)

```bash
# Connect to PostgreSQL
psql -h localhost -U weathercast_user -d weathercast

# View tables
\dt

# Query users
SELECT * FROM users;

# Check migrations
SELECT version, description, success FROM flyway_schema_history;

# Exit
\q
```

### View Logs (Docker)

```bash
docker-compose logs -f backend
docker-compose logs -f postgres
```

---

## 🎨 Frontend Commands

### Development

```bash
cd frontend

# Install dependencies
npm install

# Run dev server (with hot reload)
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Run linter
npm run lint

# Run tests
npm test

# Run E2E tests
npm run test:e2e
```

### Building Docker Image

```bash
cd frontend

# Build image
docker build -t weathercast-frontend:latest .

# Run container
docker run -p 3000:3000 weathercast-frontend:latest
```

### View Logs (Docker)

```bash
docker-compose logs -f frontend
```

---

## 🐳 Docker Compose Commands

### Basic Operations

```bash
# Start all services in background
docker-compose up -d

# Start and view logs
docker-compose up

# Stop all services
docker-compose stop

# Stop and remove containers
docker-compose down

# Stop and remove everything (including volumes/data)
docker-compose down -v

# View running containers
docker-compose ps

# View logs
docker-compose logs -f

# View specific service logs
docker-compose logs -f backend
docker-compose logs -f frontend
docker-compose logs -f postgres
```

### Rebuild Services

```bash
# Rebuild after code changes
docker-compose up -d --build

# Rebuild specific service
docker-compose up -d --build backend
docker-compose up -d --build frontend
```

### Execute Commands in Container

```bash
# Run command in backend container
docker-compose exec backend sh

# Run command in frontend container
docker-compose exec frontend sh

# Run command in database container
docker-compose exec postgres psql -U weathercast_user -d weathercast
```

---

## 🧪 Testing Commands

### Backend Tests

```bash
cd backend

# Run all tests
mvn test

# Run with detailed output
mvn test -X

# Run specific test class
mvn test -Dtest=AuthServiceTest

# Run specific test method
mvn test -Dtest=AuthServiceTest#testRegisterSuccess

# Generate coverage report
mvn clean test jacoco:report
# Report at: target/site/jacoco/index.html

# Skip tests during build
mvn clean package -DskipTests
```

### Frontend Tests

```bash
cd frontend

# Run unit tests
npm test

# Run tests in watch mode
npm test -- --watch

# Run E2E tests
npm run test:e2e

# Run specific test file
npm test -- auth.test.ts

# Run tests with coverage
npm test -- --coverage
```

### Integration Tests (Backend)

```bash
cd backend

# Run integration tests (using Testcontainers with real PostgreSQL)
mvn verify
```

---

## 📋 Build & Compile Commands

### Build Backend

```bash
cd backend

# Full build with tests
mvn clean package

# Skip tests
mvn clean package -DskipTests

# Build specific goal
mvn compile
mvn test
mvn package
```

### Build Frontend

```bash
cd frontend

# Development build
npm run build

# Production build
npm run build

# Check if build is successful
npm run build && echo "Build successful!"
```

---

## 🔍 Debugging Commands

### Backend Debugging

```bash
# Enable debug mode in Spring Boot
mvn spring-boot:run -Dspring-boot.run.jvmArguments="-agentlib:jdwp=transport=dt_socket,server=y,suspend=y,address=5005"

# Or add to pom.xml and then:
mvn spring-boot:run
```

### Check Ports

```bash
# Check if port is in use (Windows)
netstat -ano | findstr :8080
netstat -ano | findstr :3000
netstat -ano | findstr :5432

# Check if port is in use (Linux/Mac)
lsof -i :8080
lsof -i :3000
lsof -i :5432

# Kill process on port (Windows)
taskkill /PID <PID> /F

# Kill process on port (Linux/Mac)
kill -9 <PID>
```

### View Environment Variables

```bash
# Backend (in Spring Boot app)
# Check application.properties

# Frontend
echo $NEXT_PUBLIC_API_URL  # Linux/Mac
echo %NEXT_PUBLIC_API_URL% # Windows
```

---

## 📊 Monitoring Commands

### View Container Status

```bash
# List all containers
docker ps -a

# Show container details
docker inspect <container-name>

# View container stats (CPU, memory)
docker stats
```

### View Database Status

```bash
# Check if database is running
docker-compose exec postgres pg_isready

# View database size
docker-compose exec postgres psql -U weathercast_user -d weathercast -c "SELECT pg_database.datname, pg_size_pretty(pg_database_size(pg_database.datname)) FROM pg_database WHERE datistemplate = false ORDER BY pg_database_size(pg_database.datname) DESC;"

# List all databases
docker-compose exec postgres psql -U weathercast_user -l
```

---

## 🚀 Deployment Commands

### Create Production Build

```bash
# Backend
cd backend
mvn clean package -DskipTests

# Frontend
cd frontend
npm run build
npm start
```

### Push Docker Images

```bash
# Login to Docker registry
docker login

# Tag images
docker tag weathercast-backend:latest yourregistry/weathercast-backend:latest
docker tag weathercast-frontend:latest yourregistry/weathercast-frontend:latest

# Push images
docker push yourregistry/weathercast-backend:latest
docker push yourregistry/weathercast-frontend:latest
```

### Kubernetes Deployment (Future)

```bash
# (When using Kubernetes)
kubectl apply -f k8s/

# Check status
kubectl get pods
kubectl logs <pod-name>
```

---

## 📝 Git Commands

### Commit Code

```bash
# Check status
git status

# Add files
git add .

# Commit
git commit -m "feat: add authentication"

# Push to GitHub
git push origin main
```

### View Changes

```bash
# View git log
git log --oneline

# View specific commit
git show <commit-hash>

# View changes to file
git diff backend/pom.xml
```

---

## 🔒 Security Commands

### Generate JWT Secret

```bash
# Generate random 256-bit secret (Linux/Mac)
openssl rand -base64 32

# Generate random 256-bit secret (Windows PowerShell)
[System.Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

### Test Authentication

```bash
# Register user
curl -X POST http://localhost:8080/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser",
    "email": "test@example.com",
    "password": "password123"
  }'

# Login user
curl -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "usernameOrEmail": "testuser",
    "password": "password123"
  }'

# Use token to access protected endpoint
curl -X GET http://localhost:8080/api/protected \
  -H "Authorization: Bearer <token>"
```

---

## 🧹 Cleanup Commands

### Clean Build Artifacts

```bash
# Backend
cd backend
mvn clean

# Frontend
cd frontend
rm -rf node_modules .next
npm install
```

### Remove Docker Resources

```bash
# Remove stopped containers
docker container prune

# Remove dangling images
docker image prune

# Remove unused volumes
docker volume prune

# Remove all unused resources
docker system prune -a
```

### Reset Database

```bash
# Stop and remove with volume
docker-compose down -v

# Restart (creates fresh database)
docker-compose up -d
```

---

## 📚 Help Commands

### Get Command Help

```bash
# Maven help
mvn help:describe -Dplugin=spring-boot

# npm help
npm help <command>

# Docker help
docker --help
docker-compose --help
```

### View Configuration Files

```bash
# Backend config
cat backend/src/main/resources/application.properties

# Frontend config
cat frontend/.env.local

# Docker Compose
cat docker-compose.yml
```

---

## 🎯 Common Workflows

### Quick Development Cycle

```bash
# 1. Start services
docker-compose up -d

# 2. Make code changes
# (Files auto-reload in containers)

# 3. Test changes
docker-compose logs -f

# 4. Commit changes
git add .
git commit -m "your message"
git push

# 5. Stop when done
docker-compose down
```

### Add New Backend Dependency

```bash
cd backend

# 1. Add to pom.xml
# Edit backend/pom.xml

# 2. Install dependency
mvn install

# 3. Rebuild Docker image
docker-compose up -d --build backend
```

### Add New Frontend Dependency

```bash
cd frontend

# 1. Install package
npm install new-package

# 2. Rebuild Docker image
docker-compose up -d --build frontend
```

### Deploy to Production

```bash
# 1. Build images
docker-compose build

# 2. Push images to registry
docker push yourregistry/weathercast-backend:latest
docker push yourregistry/weathercast-frontend:latest

# 3. Pull and run on production server
docker-compose pull
docker-compose up -d
```

---

## 💡 Pro Tips

- Use `docker-compose up -d --build` after major code changes
- Run `mvn clean install` before committing to ensure builds work
- Always run tests before committing: `mvn test` and `npm test`
- Use `docker-compose logs -f` to debug issues in real-time
- Set `SPRING_PROFILES_ACTIVE=dev` for development-specific configs
- Use `.env` file for sensitive environment variables in Docker Compose

---

**Last Updated**: January 17, 2026
