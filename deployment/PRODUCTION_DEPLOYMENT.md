# Production Deployment Guide

**Version**: 2.0.0  
**Last Updated**: 2026-01-15  
**Target Environment**: Production Server

---

## Prerequisites

### Server Requirements
- **OS**: Ubuntu 22.04 LTS atau Rocky Linux 9
- **CPU**: Minimum 8 cores (16 cores recommended)
- **RAM**: Minimum 16GB (32GB recommended)
- **Storage**: 
  - SSD 100GB minimum untuk aplikasi
  - Additional storage untuk database backups
- **Network**: Public IP dengan domain name

### Software Requirements
```bash
# Docker 24+
docker --version  # Should be 24.0.0 or higher

# Docker Compose v2
docker compose version  # Should be v2.20.0 or higher

# Git
git --version
```

### Firewall Configuration
```bash
# Allow required ports
ufw allow 80/tcp      # HTTP (for Let's Encrypt)
ufw allow 443/tcp     # HTTPS
ufw allow 1812/udp    # RADIUS Auth
ufw allow 1813/udp    # RADIUS Accounting
ufw allow 22/tcp      # SSH (secure this!)
ufw enable
```

---

## Step 1: Clone Repository

```bash
# Create application directory
sudo mkdir -p /opt/campus-nms
sudo chown $USER:$USER /opt/campus-nms

# Clone repository
cd /opt
git clone https://github.com/your-org/campus-nms.git
cd campus-nms

# Checkout production tag/branch
git checkout v2.0.0  # Or main/production branch
```

---

## Step 2: Generate Production Secrets

**CRITICAL**: Never use development secrets in production!

```bash
cd /opt/campus-nms/deployment/environments/prod

# Generate strong secrets
SECRET_KEY=$(openssl rand -hex 32)
INTERNAL_API_KEY=$(openssl rand -hex 32)
POSTGRES_PASSWORD=$(openssl rand -base64 24)
REDIS_PASSWORD=$(openssl rand -base64 16)
RABBITMQ_PASS=$(openssl rand -base64 20)
RADIUS_SECRET=$(openssl rand -hex 16)
ADMIN_PASSWORD=$(openssl rand -base64 16)

echo "✅ Secrets generated (save these securely!)"
echo "SECRET_KEY=$SECRET_KEY"
echo "INTERNAL_API_KEY=$INTERNAL_API_KEY"
# ... (save to password manager)
```

---

## Step 3: Configure Environment Files

### Infrastructure Configuration
```bash
# Copy template
cp infrastructure.env.template infrastructure.env

# Edit with generated secrets
nano infrastructure.env
```

**Required Changes**:
```bash
# Replace ALL occurrences of REPLACE_WITH_*
SECRET_KEY=<generated-secret-key>
INTERNAL_API_KEY=<generated-internal-api-key>
POSTGRES_PASSWORD=<generated-postgres-password>
REDIS_PASSWORD=<generated-redis-password>
RABBITMQ_PASS=<generated-rabbitmq-password>
RADIUS_SECRET=<generated-radius-secret>
FIRST_SUPERUSER_PASSWORD=<generated-admin-password>

# Update domain
FIRST_SUPERUSER_EMAIL=admin@your-domain.com
```

### Backend Configuration
```bash
cp backend.env.template backend.env
nano backend.env
```

**Update**:
```bash
# Update CORS origins dengan domain production
BACKEND_CORS_ORIGINS=["https://nms.your-domain.com"]
```

### Frontend Configuration
```bash
cp frontend.env.template frontend.env
nano frontend.env
```

**Update**:
```bash
# Update API URL
NEXT_PUBLIC_API_URL=https://nms.your-domain.com
```

---

## Step 4: SSL Certificate Setup

### Option A: Let's Encrypt (Recommended)

```bash
# Install certbot
sudo apt install certbot

# Stop any service on port 80
sudo systemctl stop nginx || true

# Generate certificate
sudo certbot certonly --standalone \
  -d nms.your-domain.com \
  --email admin@your-domain.com \
  --agree-tos

# Certificate will be at:
# /etc/letsencrypt/live/nms.your-domain.com/fullchain.pem
# /etc/letsencrypt/live/nms.your-domain.com/privkey.pem
```

### Option B: Existing Certificate

```bash
# Create SSL directory
mkdir -p /opt/campus-nms/deployment/ssl

# Copy certificates
sudo cp /path/to/your-cert.pem /opt/campus-nms/deployment/ssl/cert.pem
sudo cp /path/to/your-key.pem /opt/campus-nms/deployment/ssl/key.pem
sudo chmod 600 /opt/campus-nms/deployment/ssl/*.pem
```

---

## Step 5: Deploy Application

```bash
cd /opt/campus-nms/deployment

# Pull base images
docker compose -f docker-compose.prod.yml pull

# Build custom images (backend, frontend, engines)
docker compose -f docker-compose.prod.yml build --no-cache

# Start all services
docker compose -f docker-compose.prod.yml up -d

# Wait for services to initialize (2-3 minutes)
echo "Waiting for services to start..."
sleep 180

# Check status
docker compose -f docker-compose.prod.yml ps
```

**Expected Output**: All services should show "Up" and "(healthy)"

---

## Step 6: Initialize Database

```bash
# Run migrations
docker compose -f docker-compose.prod.yml exec backend alembic upgrade head

# Verify migration
docker compose -f docker-compose.prod.yml exec backend alembic current

# Check if superuser created (auto-created on first run)
docker compose -f docker-compose.prod.yml logs backend | grep "Superuser created"
```

---

## Step 7: Verification

### Health Checks
```bash
# Backend API
curl http://localhost:8000/health
# Expected: {"status":"healthy"}

# Frontend
curl http://localhost:3000
# Expected: HTML response

# Database
docker compose -f docker-compose.prod.yml exec db psql -U postgres -d db_cniap -c "SELECT version();"
```

### Login Test
```bash
# Test authentication
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=admin_prod&password=YOUR_ADMIN_PASSWORD"

# Expected: JSON with access_token
```

### Service Status
```bash
# All containers should be healthy
docker compose -f docker-compose.prod.yml ps --format "table {{.Name}}\t{{.Status}}"
```

---

## Step 8: Configure Reverse Proxy (Nginx)

```bash
# Install Nginx
sudo apt install nginx

# Create config
sudo nano /etc/nginx/sites-available/campus-nms
```

**Nginx Configuration**:
```nginx
upstream backend {
    server localhost:8000;
}

upstream frontend {
    server localhost:3000;
}

server {
    listen 80;
    server_name nms.your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name nms.your-domain.com;

    ssl_certificate /etc/letsencrypt/live/nms.your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/nms.your-domain.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    # Security headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    location /api {
        proxy_pass http://backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://frontend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

```bash
# Enable site
sudo ln -s /etc/nginx/sites-available/campus-nms /etc/nginx/sites-enabled/

# Test config
sudo nginx -t

# Reload Nginx
sudo systemctl reload nginx
```

---

## Step 9: Setup Backups

### Database Backup Script
```bash
# Create backup directory
sudo mkdir -p /opt/backups/campus-nms

# Create backup script
sudo nano /opt/backups/backup-campus-nms.sh
```

**Backup Script**:
```bash
#!/bin/bash
BACKUP_DIR="/opt/backups/campus-nms"
DATE=$(date +%Y%m%d_%H%M%S)
RETENTION_DAYS=30

# Backup database
docker exec cniap-v2-db-timescale pg_dump -U postgres db_cniap | gzip > \
  "$BACKUP_DIR/db_backup_$DATE.sql.gz"

# Backup env files
tar czf "$BACKUP_DIR/env_backup_$DATE.tar.gz" \
  /opt/campus-nms/deployment/environments/prod/

# Delete old backups
find "$BACKUP_DIR" -name "*.gz" -mtime +$RETENTION_DAYS -delete

echo "✅ Backup completed: $DATE"
```

```bash
# Make executable
sudo chmod +x /opt/backups/backup-campus-nms.sh

# Add to crontab (daily at 2 AM)
sudo crontab -e
```

**Crontab Entry**:
```
0 2 * * * /opt/backups/backup-campus-nms.sh >> /var/log/campus-nms-backup.log 2>&1
```

---

## Step 10: Monitoring Setup

### Log Aggregation
```bash
# View all logs
docker compose -f docker-compose.prod.yml logs -f

# View specific service
docker compose -f docker-compose.prod.yml logs -f backend

# Check for errors
docker compose -f docker-compose.prod.yml logs | grep -i error
```

### Resource Monitoring
```bash
# Container stats
docker stats --no-stream

# Disk usage
docker system df

# Volume usage
docker volume ls
```

---

## Rollback Procedure

### Quick Rollback (If Deploy Fails)

```bash
cd /opt/campus-nms/deployment

# Stop production deployment
docker compose -f docker-compose.prod.yml down

# Checkout previous version
cd /opt/campus-nms
git checkout <previous-tag>

# Rebuild and restart
cd deployment
docker compose -f docker-compose.prod.yml build --no-cache
docker compose -f docker-compose.prod.yml up -d
```

### Database Rollback

```bash
# List backups
ls -lh /opt/backups/campus-nms/

# Restore from backup
gunzip < /opt/backups/campus-nms/db_backup_YYYYMMDD_HHMMSS.sql.gz | \
  docker exec -i cniap-v2-db-timescale psql -U postgres -d db_cniap

# Restart backend
docker compose -f docker-compose.prod.yml restart backend
```

---

## Troubleshooting

### Services Won't Start
```bash
# Check logs
docker compose -f docker-compose.prod.yml logs <service-name>

# Common issues:
# 1. Env vars not set correctly
# 2. Database not initialized
# 3. Resource limits too low
```

### Database Connection Errors
```bash
# Check database is running
docker compose -f docker-compose.prod.yml exec db pg_isready

# Check credentials in infrastructure.env
# Verify POSTGRES_PASSWORD matches in all services
```

### Frontend Can't Reach Backend
```bash
# Check NEXT_PUBLIC_API_URL in frontend.env
# Should be: https://nms.your-domain.com

# Check CORS in backend.env
# Should include your domain
```

---

## Maintenance

### Update Application
```bash
cd /opt/campus-nms

# Backup first!
/opt/backups/backup-campus-nms.sh

# Pull updates
git fetch
git checkout <new-version-tag>

# Rebuild
cd deployment
docker compose -f docker-compose.prod.yml build --no-cache
docker compose -f docker-compose.prod.yml up -d
```

### Scale Services
```bash
# Scale backend workers
docker compose -f docker-compose.prod.yml up -d --scale backend=3

# Scale taskiq workers
docker compose -f docker-compose.prod.yml up -d --scale taskiq_worker=4
```

---

## Security Checklist

- [ ] All secrets generated and unique (not dev secrets)
- [ ] SSL certificate installed and auto-renewal configured
- [ ] Firewall configured (only required ports open)
- [ ] SSH key-only authentication (no password login)
- [ ] Regular backups configured and tested
- [ ] Log rotation enabled
- [ ] Security headers configured in Nginx
- [ ] RADIUS secret strong (16+ characters)
- [ ] Admin password strong and secure
- [ ] Database backups encrypted

---

## Support

**Documentation**: `/opt/campus-nms/docs/`  
**Logs**: `docker compose -f docker-compose.prod.yml logs`  
**Health**: `curl http://localhost:8000/health`

**Emergency Contacts**: [Add your team contacts]
