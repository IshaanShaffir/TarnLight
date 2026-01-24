# 🔧 Environment Setup Instructions

This guide helps you set up your local development environment for WeatherCast.

## Prerequisites Installation

### 1. Java Development Kit (JDK) 17+

**Windows:**

1. Download from https://www.oracle.com/java/technologies/downloads/#java17
2. Run the installer
3. Verify: `java -version`

**macOS:**

```bash
brew install openjdk@17
export PATH="/usr/local/opt/openjdk@17/bin:$PATH"
```

**Linux (Ubuntu/Debian):**

```bash
sudo apt-get update
sudo apt-get install openjdk-17-jdk
```

### 2. Maven 3.9+

**Windows:**

1. Download from https://maven.apache.org/download.cgi
2. Extract to a folder (e.g., `C:\apache-maven-3.9.x`)
3. Add to PATH environment variable
4. Verify: `mvn -version`

**macOS:**

```bash
brew install maven
```

**Linux:**

```bash
sudo apt-get install maven
```

### 3. Node.js 20+

**Windows:**

1. Download from https://nodejs.org/
2. Run the installer (LTS version recommended)
3. Verify: `node --version` and `npm --version`

**macOS:**

```bash
brew install node@20
```

**Linux (Ubuntu/Debian):**

```bash
sudo apt-get install nodejs npm
```

### 4. PostgreSQL 16

**Windows:**

1. Download from https://www.postgresql.org/download/windows/
2. Run the installer
3. Remember the password you set for `postgres` user
4. Verify: `psql --version`

**macOS:**

```bash
brew install postgresql@16
brew services start postgresql@16
```

**Linux (Ubuntu/Debian):**

```bash
sudo apt-get install postgresql-16
sudo service postgresql start
```

### 5. Docker & Docker Compose

**Windows:**

1. Download Docker Desktop from https://www.docker.com/products/docker-desktop
2. Run the installer
3. Restart your computer
4. Verify: `docker --version` and `docker-compose --version`

**macOS:**

1. Download Docker Desktop from https://www.docker.com/products/docker-desktop
2. Run the installer
3. Verify: `docker --version` and `docker-compose --version`

**Linux:**

```bash
sudo apt-get install docker.io docker-compose
sudo usermod -aG docker $USER
```

### 6. Git

**Windows:**

1. Download from https://git-scm.com/download/win
2. Run the installer
3. Verify: `git --version`

**macOS:**

```bash
brew install git
```

**Linux:**

```bash
sudo apt-get install git
```

### 7. IDE/Text Editor (Optional but Recommended)

**Visual Studio Code:**

1. Download from https://code.microsoft.com/
2. Install extensions:
   - Extension Pack for Java
   - Spring Boot Extension Pack
   - REST Client
   - Thunder Client (for API testing)

**IntelliJ IDEA:**

1. Download from https://www.jetbrains.com/idea/
2. Community edition is free
3. Has excellent Spring Boot support

---

## Environment Variables Setup

### Windows (PowerShell or Command Prompt)

```powershell
# Set Java home
[Environment]::SetEnvironmentVariable("JAVA_HOME", "C:\Program Files\Java\jdk-17", "User")

# Set Maven home
[Environment]::SetEnvironmentVariable("MAVEN_HOME", "C:\apache-maven-3.9.x", "User")

# Add to PATH
$path = [Environment]::GetEnvironmentVariable("PATH", "User")
[Environment]::SetEnvironmentVariable("PATH", "$path;C:\apache-maven-3.9.x\bin", "User")

# Verify
java -version
mvn -version
```

### macOS/Linux (Bash/Zsh)

Add to `~/.bashrc`, `~/.zshrc`, or `~/.profile`:

```bash
# Java
export JAVA_HOME=$(/usr/libexec/java_home -v 17)  # macOS
# or for Linux:
# export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64

# Maven
export MAVEN_HOME=/usr/local/opt/maven
export PATH=$PATH:$MAVEN_HOME/bin

# Verify
source ~/.bashrc  # or ~/.zshrc
java -version
mvn -version
```

---

## PostgreSQL Setup

### Create Database and User

**Using pgAdmin (GUI):**

1. Open pgAdmin (comes with PostgreSQL)
2. Right-click "Databases" > Create > Database
3. Name: `weathercast`
4. Right-click "Login/Group Roles" > Create > Login/Group Role
5. Name: `weathercast_user`
6. Set password: `weathercast_password`
7. Grant privileges to the user

**Using Command Line:**

```bash
# Windows (using psql)
psql -U postgres

# macOS/Linux
sudo -u postgres psql

# Then in psql prompt:
CREATE DATABASE weathercast;
CREATE USER weathercast_user WITH PASSWORD 'weathercast_password';
ALTER ROLE weathercast_user SET client_encoding TO 'utf8';
ALTER ROLE weathercast_user SET default_transaction_isolation TO 'read committed';
ALTER ROLE weathercast_user SET default_transaction_deferrable TO ON;
ALTER ROLE weathercast_user SET default_transaction_read_committed TO ON;
GRANT ALL PRIVILEGES ON DATABASE weathercast TO weathercast_user;

# Exit psql
\q
```

### Verify Connection

```bash
psql -h localhost -U weathercast_user -d weathercast -W
# Enter password: weathercast_password

# If connection successful, you'll see:
# weathercast=>

# Exit
\q
```

---

## Clone and Setup Project

### 1. Clone Repository

```bash
cd e:\Projects  # or your preferred directory
git clone https://github.com/yourusername/weathercast.git
cd weathercast
```

### 2. Backend Setup

```bash
cd backend

# Install dependencies (downloads from Maven Central)
mvn clean install

# This will take a few minutes on first run
```

### 3. Frontend Setup

```bash
cd ../frontend

# Install dependencies
npm install

# This will take a few minutes on first run
```

---

## Verify Installation

### Backend

```bash
cd backend
mvn -version      # Should show Maven 3.9+
java -version     # Should show Java 17+
mvn spring-boot:run  # Should start without errors
```

### Frontend

```bash
cd frontend
node --version    # Should show Node 20+
npm --version     # Should show npm 10+
npm run dev       # Should start dev server on port 3000
```

### Database

```bash
psql -h localhost -U weathercast_user -d weathercast -W
# Should connect successfully
\dt               # Should show tables (after migrations run)
\q                # Exit
```

---

## Docker Setup Verification

```bash
docker --version        # Should show Docker version
docker-compose --version  # Should show Docker Compose version

# Test Docker
docker run hello-world  # Should show "Hello from Docker!"
```

---

## IDE Configuration

### Visual Studio Code

**Extensions to Install:**

1. Extension Pack for Java (Microsoft)
2. Spring Boot Extension Pack (Vmware)
3. REST Client (Huachao Mao)
4. Prettier - Code formatter (Prettier)
5. ESLint (Microsoft)
6. Thunder Client (Ranga Vadhineni)

**Settings (`.vscode/settings.json`):**

```json
{
  "java.server.launchMode": "Standard",
  "[java]": {
    "editor.defaultFormatter": "redhat.java",
    "editor.formatOnSave": true
  },
  "[typescript]": {
    "editor.defaultFormatter": "esbenp.prettier-vscode",
    "editor.formatOnSave": true
  },
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode"
}
```

### IntelliJ IDEA

**Plugins to Install:**

1. Spring Boot Assistant (in Built-in Plugins)
2. Maven Helper
3. SonarLint
4. Prettier

**Settings:**

- Settings > Languages & Frameworks > Java > Spring
- Settings > Languages & Frameworks > JavaScript > Code Quality Tools > ESLint
- Enable Inspections for Spring, Maven, JavaScript

---

## Environment Variables

### Backend (.env or system variables)

```bash
# JWT Configuration
JWT_SECRET=your-super-secret-key-change-this-in-production

# Database (if not using Docker)
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/weathercast
SPRING_DATASOURCE_USERNAME=weathercast_user
SPRING_DATASOURCE_PASSWORD=weathercast_password

# Logging
LOGGING_LEVEL_COM_WEATHERCAST=DEBUG
```

### Frontend (.env.local)

```bash
NEXT_PUBLIC_API_URL=http://localhost:8080/api
```

---

## Running the Application

### Option 1: Docker Compose (Easiest)

```bash
cd e:/Projects/WeatherCast
docker-compose up -d

# Access at:
# Frontend: http://localhost:3000
# Backend: http://localhost:8080/api
# Swagger: http://localhost:8080/api/swagger-ui.html
```

### Option 2: Manual Setup

**Terminal 1: Backend**

```bash
cd backend
mvn spring-boot:run

# Wait for: "Started WeatherCastApplication"
```

**Terminal 2: Frontend**

```bash
cd frontend
npm run dev

# Navigate to: http://localhost:3000
```

**Terminal 3: PostgreSQL**

```bash
# Ensure PostgreSQL is running
# Windows: Services > PostgreSQL
# macOS: brew services start postgresql@16
# Linux: sudo service postgresql start
```

---

## Verify Everything Works

### 1. Test Backend

```bash
curl http://localhost:8080/api/swagger-ui.html
# Should return HTML (Swagger UI)
```

### 2. Test Frontend

```bash
# Open in browser:
http://localhost:3000
# Should show home page with Login and Register buttons
```

### 3. Test Database

```bash
psql -h localhost -U weathercast_user -d weathercast -W
SELECT * FROM users;
# Should be empty initially
\q
```

### 4. Test Full Authentication Flow

1. Go to http://localhost:3000
2. Click "Register"
3. Fill in form and submit
4. Should see dashboard with your info
5. Click logout
6. Login with your credentials
7. Should see dashboard again

---

## Troubleshooting

### Port Already in Use

```bash
# Windows
netstat -ano | findstr :8080
taskkill /PID <PID> /F

# macOS/Linux
lsof -i :8080
kill -9 <PID>
```

### Maven Download Error

```bash
# Clear Maven cache and retry
cd backend
mvn clean install -U
```

### npm Install Error

```bash
# Clear npm cache
cd frontend
npm cache clean --force
npm install
```

### PostgreSQL Connection Error

1. Verify PostgreSQL is running
2. Check credentials in application.properties
3. Ensure database exists:
   ```bash
   psql -U postgres -l | grep weathercast
   ```
4. Create if missing:
   ```bash
   psql -U postgres -c "CREATE DATABASE weathercast;"
   ```

### Docker Permission Denied (Linux)

```bash
# Add user to docker group
sudo usermod -aG docker $USER
# Restart or logout/login to take effect
```

---

## Useful Commands for Development

```bash
# Check if ports are in use
netstat -ano | findstr :8080    # Windows
lsof -i :8080                   # macOS/Linux

# View running processes
tasklist | findstr java         # Windows
ps aux | grep java              # macOS/Linux

# Clear Maven cache
mvn clean
rm -rf ~/.m2/repository          # Aggressive clean

# Clear npm cache
npm cache clean --force

# Verify configuration
java -version
mvn -version
node --version
npm --version
psql --version
docker --version
```

---

## Next Steps

1. **Read the Documentation**
   - Start with `README.md`
   - Review `DEVELOPMENT.md` for workflows
   - Check `COMMANDS.md` for command reference

2. **Explore the Code**
   - Backend: `backend/src/main/java/com/weathercast/`
   - Frontend: `frontend/app/`

3. **Run Tests**

   ```bash
   cd backend && mvn test
   cd frontend && npm test
   ```

4. **Start Developing**
   - Make code changes
   - Watch for hot reload
   - Test in browser/Swagger UI

---

## Reference Links

- [Java Downloads](https://www.oracle.com/java/technologies/downloads/)
- [Maven Official](https://maven.apache.org/)
- [Node.js](https://nodejs.org/)
- [PostgreSQL](https://www.postgresql.org/)
- [Docker](https://www.docker.com/)
- [Git](https://git-scm.com/)
- [Spring Boot](https://spring.io/projects/spring-boot)
- [Next.js](https://nextjs.org/)

---

**Installation Date**: January 17, 2026  
**Last Updated**: January 17, 2026

For additional help, refer to DEVELOPMENT.md and COMMANDS.md in the project root.
