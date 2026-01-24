#!/bin/bash

# WeatherCast Quick Start Script
# This script sets up and starts the WeatherCast application

set -e

echo "🌤️  WeatherCast - Quick Start"
echo "=============================="
echo ""

# Check Docker
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

echo "✅ Docker and Docker Compose are installed"
echo ""

# Start services
echo "🚀 Starting services with Docker Compose..."
docker-compose up -d

echo ""
echo "⏳ Waiting for services to be ready..."
sleep 10

echo ""
echo "✅ Services started successfully!"
echo ""
echo "📍 Application URLs:"
echo "  Frontend:     http://localhost:3000"
echo "  Backend API:  http://localhost:8080/api"
echo "  Swagger UI:   http://localhost:8080/api/swagger-ui.html"
echo ""
echo "📦 Database:"
echo "  Host:     localhost"
echo "  Port:     5432"
echo "  Database: weathercast"
echo "  User:     weathercast_user"
echo "  Password: weathercast_password"
echo ""
echo "🧪 Test Credentials:"
echo "  After registration, use your username/email and password"
echo ""
echo "📋 View logs:"
echo "  docker-compose logs -f"
echo ""
echo "🛑 To stop:"
echo "  docker-compose down"
echo ""
