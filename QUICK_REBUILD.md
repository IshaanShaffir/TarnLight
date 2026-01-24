# Quick Docker Rebuild Script

For development, use these commands to speed up rebuilding after code changes:

## Fast Rebuild (Backend only)

```bash
docker-compose build --no-cache backend && docker-compose restart backend
```

## Complete Rebuild (All services)

```bash
docker-compose down && docker-compose up -d
```

## Watch & Rebuild on Changes (Windows PowerShell)

```powershell
While($true) {
    Write-Host "Monitoring for changes..."
    $initialHash = (Get-ChildItem -Recurse backend/src | Get-FileHash -Algorithm MD5 | Measure-Object -Property Hash -Sum).Hash

    do {
        Start-Sleep -Seconds 5
        $currentHash = (Get-ChildItem -Recurse backend/src | Get-FileHash -Algorithm MD5 | Measure-Object -Property Hash -Sum).Hash
    } while ($currentHash -eq $initialHash)

    Write-Host "Changes detected! Rebuilding..."
    docker-compose build --no-cache backend && docker-compose restart backend
    Write-Host "Rebuild complete"
}
```

## Current Setup

- Backend runs on http://localhost:8080/api
- Frontend runs on http://localhost:3000
- Database on localhost:5432

**Note**: Docker build times are typically 30-60 seconds. For true file-watching hot reload with Spring, consider running Maven locally:

```bash
cd backend
mvn spring-boot:run
```

This requires Maven 3.9+ installed locally.
