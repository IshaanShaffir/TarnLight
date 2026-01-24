# WeatherCast Development Guide

## 📚 Project Overview

This guide covers the structure, setup, and development workflow for WeatherCast Sprint 1 (User Accounts & Authentication).

## 🗂️ Directory Structure Explained

### Backend (`/backend`)

```
backend/
├── src/main/java/com/weathercast/
│   ├── WeatherCastApplication.java       # Spring Boot entry point
│   ├── controller/
│   │   └── AuthController.java           # REST endpoints for auth
│   ├── service/
│   │   └── AuthService.java              # Business logic
│   ├── model/
│   │   └── User.java                     # JPA entity
│   ├── repository/
│   │   └── UserRepository.java           # Database queries
│   ├── dto/
│   │   ├── RegisterRequest.java          # Registration payload
│   │   ├── LoginRequest.java             # Login payload
│   │   └── AuthResponse.java             # Auth response
│   ├── security/
│   │   ├── JwtTokenProvider.java         # JWT utilities
│   │   ├── JwtAuthenticationFilter.java  # Request interceptor
│   │   └── CustomUserDetailsService.java # User loading
│   └── config/
│       └── SecurityConfig.java           # Spring Security setup
├── src/main/resources/
│   ├── application.properties            # App configuration
│   └── db/migration/
│       └── V1__Create_users_table.sql    # Database schema
└── pom.xml                               # Maven dependencies
```

### Frontend (`/frontend`)

```
frontend/
├── app/
│   ├── page.tsx                  # Home page
│   ├── auth/
│   │   ├── login/page.tsx       # Login page
│   │   └── register/page.tsx    # Registration page
│   └── dashboard/
│       └── page.tsx             # User dashboard
├── lib/
│   ├── api.ts                   # Axios HTTP client
│   └── authService.ts           # Auth utilities
├── types/
│   └── auth.ts                  # TypeScript interfaces
├── components/                  # Reusable React components
├── package.json                 # npm dependencies
└── .env.local                   # Environment variables
```

## 🔑 Key Components

### Backend Authentication Flow

1. **Registration** (`POST /auth/register`)
   - User submits username, email, password
   - Password validated (6+ chars)
   - Email validated
   - Password BCrypt encrypted
   - User saved to database
   - JWT token generated and returned

2. **Login** (`POST /auth/login`)
   - User submits username/email and password
   - User looked up by username or email
   - Password verified via BCrypt
   - JWT token generated
   - Token returned to client

3. **Protected Requests**
   - Client includes `Authorization: Bearer <token>` header
   - `JwtAuthenticationFilter` intercepts request
   - Token validated and parsed
   - User loaded via `CustomUserDetailsService`
   - Request processed if authenticated

### Frontend Authentication Flow

1. **Registration Form**
   - User fills in username, email, password
   - Form validated on submit
   - `authService.register()` called
   - Response saved to localStorage
   - Redirect to dashboard

2. **Login Form**
   - User fills in username/email and password
   - Form validated on submit
   - `authService.login()` called
   - Response saved to localStorage
   - Redirect to dashboard

3. **Protected Pages**
   - Dashboard page checks localStorage for user
   - If no user, redirect to login
   - User info displayed on dashboard

## 🔄 Development Workflow

### Working on Backend Features

1. **Create model/entity**

   ```java
   // src/main/java/com/weathercast/model/YourEntity.java
   @Entity
   @Table(name = "your_table")
   public class YourEntity { ... }
   ```

2. **Create database migration**

   ```sql
   -- src/main/resources/db/migration/V2__Create_your_table.sql
   CREATE TABLE your_table ( ... );
   ```

3. **Create repository**

   ```java
   // src/main/java/com/weathercast/repository/YourRepository.java
   @Repository
   public interface YourRepository extends JpaRepository<YourEntity, Long> { ... }
   ```

4. **Create DTOs (if needed)**

   ```java
   // src/main/java/com/weathercast/dto/YourRequest.java
   // src/main/java/com/weathercast/dto/YourResponse.java
   ```

5. **Create service**

   ```java
   // src/main/java/com/weathercast/service/YourService.java
   @Service
   public class YourService { ... }
   ```

6. **Create controller**

   ```java
   // src/main/java/com/weathercast/controller/YourController.java
   @RestController
   @RequestMapping("/your-endpoint")
   public class YourController { ... }
   ```

7. **Test and verify**
   - Use Swagger UI to test endpoints
   - Write unit tests in `src/test/`

### Working on Frontend Features

1. **Create page or component**

   ```typescript
   // app/your-feature/page.tsx
   export default function YourPage() {
     return <div>Your content</div>;
   }
   ```

2. **Create API service (if needed)**

   ```typescript
   // lib/yourService.ts
   export const yourService = {
     getData: async () => { ... }
   };
   ```

3. **Create types**

   ```typescript
   // types/your-type.ts
   export interface YourType { ... }
   ```

4. **Create components**

   ```typescript
   // components/YourComponent.tsx
   export default function YourComponent() { ... }
   ```

5. **Test and verify**
   - Run dev server: `npm run dev`
   - Test in browser at `http://localhost:3000`

## 🧪 Testing

### Backend Unit Tests

```bash
# Run all tests
mvn test

# Run specific test
mvn test -Dtest=AuthServiceTest

# Run with coverage
mvn clean test jacoco:report
# Report at: target/site/jacoco/index.html
```

Example test structure:

```java
@SpringBootTest
@AutoConfigureMockMvc
class AuthServiceTest {
    @MockBean
    private UserRepository userRepository;

    @InjectMocks
    private AuthService authService;

    @Test
    void testRegisterSuccess() {
        // Arrange
        // Act
        // Assert
    }
}
```

### Frontend Tests

```bash
# Run unit tests
npm test

# Run E2E tests with Playwright
npm run test:e2e

# Run specific test
npm test -- auth.test.ts
```

## 🔒 Security Considerations

### Password Security

- Passwords are hashed with BCrypt (10 rounds)
- Never store plain text passwords
- Never log passwords

### JWT Security

- Token expires after 24 hours
- Token includes only username (no sensitive data)
- Secret key should be strong and kept private
- Always use HTTPS in production

### CORS

- Currently allows `http://localhost:3000`
- Update in `SecurityConfig.java` for production
- Restrict to specific domain

### Input Validation

- All DTOs have validation annotations
- Both backend and frontend validate inputs
- Use `@NotBlank`, `@Email`, `@Size` etc.

## 🐛 Debugging

### Backend Debugging

1. **Enable debug logging**

   ```properties
   # application.properties
   logging.level.com.weathercast=DEBUG
   logging.level.org.springframework.security=DEBUG
   ```

2. **Use IDE debugger**
   - Set breakpoint
   - Run with `mvn spring-boot:run`
   - IDE will pause at breakpoint

3. **Check database**

   ```bash
   # Connect to PostgreSQL
   psql -h localhost -U weathercast_user -d weathercast

   # View tables
   \dt

   # Query users
   SELECT * FROM users;
   ```

### Frontend Debugging

1. **Browser DevTools**
   - Open DevTools (F12)
   - Check Console for errors
   - Check Network tab for API calls
   - Check Application tab for localStorage

2. **React DevTools**
   - Install React DevTools extension
   - Inspect component state

3. **Check API calls**
   - Look at Network tab in DevTools
   - Verify token in Authorization header
   - Check response status and body

## 📦 Adding Dependencies

### Backend

```bash
cd backend
mvn dependency:tree  # View current dependencies

# Add new dependency
mvn install  # After updating pom.xml
```

Edit `backend/pom.xml` and add to `<dependencies>`:

```xml
<dependency>
    <groupId>org.example</groupId>
    <artifactId>example-lib</artifactId>
    <version>1.0.0</version>
</dependency>
```

### Frontend

```bash
cd frontend
npm install <package-name>  # Install new package
npm uninstall <package-name>  # Remove package
npm update  # Update all packages
```

## 🚀 Deployment Checklist

Before deploying to production:

- [ ] Change JWT secret to strong random value
- [ ] Update CORS allowed origins
- [ ] Update database credentials
- [ ] Enable HTTPS
- [ ] Set environment variables
- [ ] Run full test suite
- [ ] Update API documentation
- [ ] Backup database
- [ ] Test authentication flow end-to-end

## 📖 Useful Resources

- [Spring Boot Documentation](https://spring.io/projects/spring-boot)
- [Spring Security Documentation](https://spring.io/projects/spring-security)
- [JWT Introduction](https://jwt.io/introduction)
- [Next.js Documentation](https://nextjs.org/docs)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [Docker Documentation](https://docs.docker.com/)

## 💬 Common Issues

### Backend won't start

1. Check PostgreSQL is running
2. Check database credentials in `application.properties`
3. Check port 8080 is not in use
4. Review logs for errors

### Frontend can't connect to backend

1. Check backend is running on port 8080
2. Check API URL in `.env.local`
3. Check CORS settings in `SecurityConfig.java`
4. Check browser console for errors

### Database migrations fail

1. Check migration SQL syntax
2. Ensure file naming follows convention (V#\_\_Description.sql)
3. Check migration files are in correct directory
4. Review Flyway logs

---

Happy coding! 🚀
