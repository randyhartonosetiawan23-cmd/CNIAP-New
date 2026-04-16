# Deployment Guide

## CNIAP Enterprise Production Deployment

**Last Updated:** 2026-12-25

---

## Prerequisites

- Docker & Docker Compose v2.3.00+
- Git
- SSL certificates (production)
- DNS configured for your domain

---

## Quick Start

### 1. Clone Repository

```bash
git clone https://github.com/randyhartonosetiawan23-cmd/Campus-Network-Management-System.git
cd Campus-Network-Management-System
```

### 2. Configure Environment

```bash
# Copy production template
cp infrastructure/environments/backend.prod.env.template infrastructure/environments/backend.prod.env

# Generate secrets
openssl rand -hex 64  # For SECRET_KEY
openssl rand -hex 64  # For JWT_SECRET_KEY
openssl rand -hex 32  # For RADIUS_SECRET
```

### 3. Update Production Config

Edit `backend.prod.env`:

```ini
# Required changes
DOMAIN=your-domain.edu
BACKEND_CORS_ORIGINS=["https://your-domain.edu"]
TRUSTED_HOSTS=["your-domain.edu"]
SECRET_KEY=<generated-secret>
JWT_SECRET_KEY=<generated-jwt-secret>
RADIUS_SECRET=<generated-radius-secret>
```

### 4. Deploy

```bash
# Production deployment
docker compose -f infrastructure/docker-compose.prod.yml up -d

# Verify services
docker compose -f infrastructure/docker-compose.prod.yml ps
```

### 5. Initialize Database

```bash
docker compose -f infrastructure/docker-compose.prod.yml exec backend alembic upgrade head
```

---

## Service Ports

| Service | Internal Port | External Port |
|---------|---------------|---------------|
| Frontend | 3000 | 443 (via reverse proxy) |
| Backend API | 8000 | 443/api |
| FreeRADIUS Auth | 1812/UDP | 1812/UDP |
| FreeRADIUS Acct | 1813/UDP | 1813/UDP |
| PostgreSQL | 5432 | Internal only |
| Redis | 6379 | Internal only |
| RabbitMQ | 5672 | Internal only |

---

## Health Checks

```bash
# Backend health
curl https://your-domain.edu/api/health

# Engine health
curl https://your-domain.edu/api/health/engines

# RADIUS test
radtest testuser testpass localhost 0 testing123
```

---

## Rollback Procedure

```bash
# List previous images
docker images | grep cniap

# Rollback to specific version
docker compose -f infrastructure/docker-compose.prod.yml down
docker tag cniap-backend:v0.9.5 cniap-backend:latest
docker compose -f infrastructure/docker-compose.prod.yml up -d
```

---

## Related Documents

- [[Production-Readiness-Statement|Production Readiness]]
- [[Runbook-NOC|NOC Operator Runbook]]
- [[Secret-Rotation|Secret Rotation]]
