# WeatherCast Architecture

## System Design

```
┌─────────────────────────────────────────────────────────────────┐
│                     CLIENT LAYER (Browser)                       │
│                                                                   │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │              Next.js Frontend (Port 3000)                 │  │
│  │                                                            │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │  │
│  │  │  Login Page  │  │Register Page │  │ Dashboard    │   │  │
│  │  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘   │  │
│  │         │                  │                  │            │  │
│  │  ┌──────▼──────────────────▼──────────────────▼────────┐ │  │
│  │  │         React Hook Form + Zod Validation           │ │  │
│  │  └──────────────────────┬─────────────────────────────┘ │  │
│  │                         │                                 │  │
│  │  ┌──────────────────────▼──────────────────────────┐   │  │
│  │  │      Axios HTTP Client + Interceptors           │   │  │
│  │  │   (Adds JWT token to Authorization header)      │   │  │
│  │  └──────────────────────┬──────────────────────────┘   │  │
│  │                         │                                │  │
│  │            localStorage (User + Token)                   │  │
│  └─────────────────────────┼────────────────────────────────┘  │
└────────────────────────────┼──────────────────────────────────┘
                             │
                             │ HTTP/JSON
                             │
┌────────────────────────────▼──────────────────────────────────┐
│                    NETWORK (CORS Enabled)                      │
└────────────────────────────┬──────────────────────────────────┘
                             │
┌────────────────────────────▼──────────────────────────────────┐
│           Spring Boot Backend (Port 8080/api)                 │
│                                                                │
│  ┌──────────────────────────────────────────────────────┐   │
│  │              Auth Controller                         │   │
│  │  POST /auth/register  │  POST /auth/login            │   │
│  └──────────────────────┬───────────────────────────────┘   │
│                         │                                     │
│  ┌──────────────────────▼───────────────────────────────┐   │
│  │            Security Filter Chain                      │   │
│  │                                                        │   │
│  │  ┌────────────────────────────────────────────────┐  │   │
│  │  │  JwtAuthenticationFilter                       │  │   │
│  │  │  - Extract token from Authorization header    │  │   │
│  │  │  - Validate JWT signature and expiration      │  │   │
│  │  │  - Load user from database                    │  │   │
│  │  │  - Set SecurityContext                        │  │   │
│  │  └────────────────────┬─────────────────────────┘  │   │
│  └─────────────────────────────────────────────────────┘   │
│                         │                                     │
│  ┌──────────────────────▼───────────────────────────────┐   │
│  │            Auth Service                              │   │
│  │  - registerUser()  │  - loginUser()                 │   │
│  │  - validateInput() │  - encryptPassword()           │   │
│  └──────────────────────┬───────────────────────────────┘   │
│                         │                                     │
│  ┌──────────────────────▼───────────────────────────────┐   │
│  │         User Repository (JPA)                        │   │
│  │  - findByUsername()   │  - findByEmail()            │   │
│  │  - existsByUsername() │  - save()                   │   │
│  └──────────────────────┬───────────────────────────────┘   │
│                         │                                     │
│  ┌──────────────────────▼───────────────────────────────┐   │
│  │            JWT Token Provider                        │   │
│  │  - generateToken()   │  - validateToken()           │   │
│  │  - getUserFromToken()                               │   │
│  └─────────────────────────────────────────────────────┘   │
└────────────────────────────┬──────────────────────────────────┘
                             │
┌────────────────────────────▼──────────────────────────────────┐
│                   PERSISTENCE LAYER                           │
│                                                                │
│  ┌──────────────────────────────────────────────────────┐   │
│  │         PostgreSQL Database (Port 5432)              │   │
│  │                                                       │   │
│  │  ┌──────────────────────────────────────────────┐  │   │
│  │  │ users                                        │  │   │
│  │  ├─ id (BIGSERIAL PRIMARY KEY)                 │  │   │
│  │  ├─ username (VARCHAR UNIQUE)                  │  │   │
│  │  ├─ email (VARCHAR UNIQUE)                     │  │   │
│  │  ├─ password (VARCHAR, BCrypt hashed)          │  │   │
│  │  ├─ created_at (TIMESTAMP)                     │  │   │
│  │  └─ updated_at (TIMESTAMP)                     │  │   │
│  │  ├─ INDEX: idx_users_email                     │  │   │
│  │  └─ INDEX: idx_users_username                  │  │   │
│  │                                                  │  │   │
│  │  (Flyway: V1__Create_users_table.sql)          │  │   │
│  └──────────────────────────────────────────────┘  │   │
│                                                       │   │
│  Flyway Database Migrations                          │   │
│  ├─ V1__Create_users_table.sql                      │   │
│  └─ (More migrations in future sprints)             │   │
└─────────────────────────────────────────────────────┘   │
│                                                                │
└────────────────────────────────────────────────────────────────┘
```

## Authentication Flow

### Registration Flow

```
User Registration Form (Frontend)
          ↓
   Input Validation (Zod)
          ↓
   POST /auth/register (Axios)
          ↓
   AuthController.register()
          ↓
   Validate Input (Jakarta Validation)
          ↓
   Check Username/Email Duplicates
          ↓
   Encrypt Password (BCrypt)
          ↓
   Save User to Database
          ↓
   Generate JWT Token (JwtTokenProvider)
          ↓
   Return AuthResponse (Token + User Info)
          ↓
   Save Token & User to localStorage
          ↓
   Redirect to Dashboard
```

### Login Flow

```
User Login Form (Frontend)
          ↓
   Input Validation (Zod)
          ↓
   POST /auth/login (Axios)
          ↓
   AuthController.login()
          ↓
   AuthenticationManager.authenticate()
          ↓
   CustomUserDetailsService.loadUserByUsername()
          ↓
   Lookup User (by username or email)
          ↓
   BCrypt verify password
          ↓
   Generate JWT Token
          ↓
   Return AuthResponse
          ↓
   Save Token & User to localStorage
          ↓
   Redirect to Dashboard
```

### Protected Request Flow

```
Frontend Request with Authorization Header
          ↓
   Include: Authorization: Bearer <token>
          ↓
   Request reaches Backend
          ↓
   JwtAuthenticationFilter.doFilterInternal()
          ↓
   Extract token from header
          ↓
   JwtTokenProvider.validateToken()
          ↓
   Check signature and expiration
          ↓
   Extract username from claims
          ↓
   Load user via CustomUserDetailsService
          ↓
   Create UsernamePasswordAuthenticationToken
          ↓
   Set SecurityContext
          ↓
   Request processed with authentication
          ↓
   Return protected resource
```

## Technology Stack Relationships

```
┌──────────────────────────────────────────────────────────────┐
│                    Frontend (Next.js)                         │
├──────────────────────────────────────────────────────────────┤
│  React + TypeScript                                           │
│  ├─ React Hook Form (Form Management)                       │
│  ├─ Zod (Input Validation)                                  │
│  └─ Tailwind CSS (Styling)                                  │
│                                                               │
│  Axios (HTTP Client)                                        │
│  ├─ Request Interceptors (Add JWT)                          │
│  └─ Response Interceptors (Handle 401)                      │
│                                                               │
│  localStorage (Session Management)                           │
│  ├─ token (JWT)                                             │
│  └─ user (User Info)                                        │
└──────────────────────────────────────────────────────────────┘
                            ↓
                    CORS Headers
                            ↓
┌──────────────────────────────────────────────────────────────┐
│                  Backend (Spring Boot 3)                      │
├──────────────────────────────────────────────────────────────┤
│  Spring Web (REST APIs)                                      │
│  Spring Security                                             │
│  ├─ AuthenticationManager                                   │
│  ├─ JwtAuthenticationFilter                                 │
│  └─ SecurityConfig                                          │
│                                                               │
│  JJWT (JWT Library)                                          │
│  ├─ Token Generation                                        │
│  └─ Token Validation                                        │
│                                                               │
│  Spring Data JPA (ORM)                                      │
│  └─ UserRepository                                          │
│                                                               │
│  Jakarta Bean Validation                                     │
│  └─ Request DTO Validation                                  │
│                                                               │
│  Springdoc OpenAPI (Documentation)                           │
│  └─ Swagger UI                                              │
│                                                               │
│  PostgreSQL JDBC Driver                                     │
│  Flyway (Migrations)                                        │
└──────────────────────────────────────────────────────────────┘
                            ↓
                    Database Protocol
                            ↓
┌──────────────────────────────────────────────────────────────┐
│                  PostgreSQL Database                          │
├──────────────────────────────────────────────────────────────┤
│  users table                                                  │
│  ├─ id, username, email, password (BCrypt)                 │
│  ├─ created_at, updated_at                                 │
│  └─ Indexes on email & username                            │
└──────────────────────────────────────────────────────────────┘
```

## Deployment Architecture

```
┌─────────────────────────────────────────────────────┐
│            Docker Host / Server                       │
│                                                       │
│  ┌──────────────────────────────────────────────┐  │
│  │      Docker Compose Network                  │  │
│  │  (Internal communication between containers)  │  │
│  │                                                │  │
│  │  ┌────────────┐  ┌────────────┐  ┌────────┐ │  │
│  │  │  Frontend  │  │  Backend   │  │Database │ │  │
│  │  │Container   │  │ Container  │  │Container│ │  │
│  │  │            │  │            │  │        │ │  │
│  │  │Port: 3000  │  │Port: 8080  │  │Port:   │ │  │
│  │  │            │  │            │  │5432    │ │  │
│  │  └────────────┘  └────────────┘  └────────┘ │  │
│  │      ↓                ↓              ↓         │  │
│  │    Port 3000      Port 8080      Internal    │  │
│  │   (Published)     (Published)    (Not pub)  │  │
│  │                                                │  │
│  └──────────────────────────────────────────────┘  │
│                                                       │
│  Volumes:                                            │
│  - postgres_data (Database persistence)              │
│  - ./backend (Source code mounting)                  │
│  - ./frontend (Source code mounting)                 │
└─────────────────────────────────────────────────────┘
```

## Continuous Integration Pipeline

```
┌─────────────────────────────┐
│   GitHub Push to main/dev   │
└──────────────┬──────────────┘
               ↓
┌──────────────────────────────────────────────────┐
│      GitHub Actions Workflow (ci.yml)            │
├──────────────────────────────────────────────────┤
│                                                   │
│  ┌────────────────────────────────────────────┐ │
│  │  backend-test Job                         │ │
│  ├────────────────────────────────────────────┤ │
│  │  - Setup JDK 17                           │ │
│  │  - Run JUnit 5 Tests                      │ │
│  │  - Build with Maven                       │ │
│  │  - Cache dependencies                     │ │
│  └────────────────────────────────────────────┘ │
│           ↓                                      │
│  ┌────────────────────────────────────────────┐ │
│  │  frontend-test Job                        │ │
│  ├────────────────────────────────────────────┤ │
│  │  - Setup Node 20                          │ │
│  │  - npm ci (clean install)                 │ │
│  │  - npm run lint (Biome)                   │ │
│  │  - npm run build                          │ │
│  │  - Cache node_modules                     │ │
│  └────────────────────────────────────────────┘ │
│           ↓                                      │
│  ┌────────────────────────────────────────────┐ │
│  │  docker-build Job                         │ │
│  ├────────────────────────────────────────────┤ │
│  │  - Build Backend Docker Image             │ │
│  │  - Build Frontend Docker Image            │ │
│  │  - Setup Docker Buildx                    │ │
│  └────────────────────────────────────────────┘ │
│                                                   │
└──────────────────────────────────────────────────┘
               ↓
        ✅ All Tests Pass
               ↓
     Ready for Deployment
```

---

This architecture supports scalability and follows best practices for security and maintainability.
