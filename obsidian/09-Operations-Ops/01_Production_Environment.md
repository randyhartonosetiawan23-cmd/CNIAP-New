# Production Environment
## Enterprise Deployment Guide CNIAP v1.0.0-RC1

<!-- 2026-07-20 / Update production environment guide / Update version to v1.0.0-RC1, last updated date to 2026-07-20, and frontend framework to Vite/React / Documentation consistency / none -->

> **Version**: 2.2.0  
> **Last Updated**: 20 Juli 2026  
> **Target**: Ubuntu 24.04 LTS

---

## 1. Overview

Panduan ini menjelaskan konfigurasi server produksi untuk menjalankan CNIAP dengan keamanan, stabilitas, dan performa tinggi.

### Production Requirements

| Component | Minimum | Recommended |
|-----------|---------|-------------|
| **CPU** | 8 cores | 16 cores |
| **RAM** | 32 GB | 64 GB |
| **Storage** | 500 GB SSD | 1 TB NVMe |
| **Network** | 1 Gbps | 10 Gbps |
| **OS** | Ubuntu 22.04 LTS | Ubuntu 24.04 LTS |

### Container Inventory (13 Containers)

| Container | Purpose | Port |
|-----------|---------|------|
| `nginx` | Reverse proxy, TLS termination | 80, 443 |
| `frontend` | Vite / React application | 3000 (internal) |
| `backend` | FastAPI application | 8000 (internal) |
| `go-engine` | SNMP, CoA, Trap | 8080 (internal) |
| `rust-engine` | NetFlow, sFlow, IPFIX | 2055, 6343 (UDP) |
| `timescaledb` | PostgreSQL + TimescaleDB | 5432 (internal) |
| `redis` | Cache, rate limiting | 6379 (internal) |
| `rabbitmq` | Message broker | 5672 (internal) |
| `freeradius` | RADIUS authentication | 1812, 1813 (UDP) |
| `celery-worker` | Background tasks | - |
| `celery-beat` | Scheduled tasks | - |
| `flower` | Celery monitoring | 5555 (internal) |
| `zabbix` | External monitoring | 8081 (optional) |

---

## 2. Server Hardening

### 2.1 User Management

```bash
# Create non-root user for CNIAP operations
sudo adduser cniap --disabled-password
sudo usermod -aG docker cniap
sudo usermod -aG sudo cniap

# Disable root SSH login
sudo sed -i 's/PermitRootLogin yes/PermitRootLogin no/' /etc/ssh/sshd_config
sudo systemctl restart sshd
```

### 2.2 Firewall Configuration (UFW)

```bash
# Reset and configure UFW
sudo ufw reset
sudo ufw default deny incoming
sudo ufw default allow outgoing

# SSH (restrict to specific IPs in production)
sudo ufw allow from 10.0.0.0/8 to any port 22

# HTTP/HTTPS (public)
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# RADIUS (from NAS devices only)
sudo ufw allow from 192.168.0.0/16 to any port 1812 proto udp
sudo ufw allow from 192.168.0.0/16 to any port 1813 proto udp

# NetFlow/sFlow (from network devices)
sudo ufw allow from 192.168.0.0/16 to any port 2055 proto udp
sudo ufw allow from 192.168.0.0/16 to any port 6343 proto udp

# SNMP Trap (from network devices)
sudo ufw allow from 192.168.0.0/16 to any port 162 proto udp

# Enable firewall
sudo ufw enable
sudo ufw status verbose
```

### 2.3 System Hardening

```bash
# Time synchronization (critical for 2FA and logs)
sudo apt install chrony -y
sudo systemctl enable chrony

# Automatic security updates
sudo apt install unattended-upgrades -y
sudo dpkg-reconfigure -plow unattended-upgrades

# Disable unused services
sudo systemctl disable cups
sudo systemctl disable avahi-daemon

# Kernel parameters hardening
cat >> /etc/sysctl.conf << EOF
# Network hardening
net.ipv4.tcp_syncookies = 1
net.ipv4.conf.all.rp_filter = 1
net.ipv4.conf.default.rp_filter = 1
net.ipv4.icmp_echo_ignore_broadcasts = 1
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.default.accept_redirects = 0
net.ipv6.conf.all.accept_redirects = 0
net.ipv6.conf.default.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.default.send_redirects = 0
net.ipv4.conf.all.accept_source_route = 0
net.ipv4.conf.default.accept_source_route = 0

# Memory protection
kernel.randomize_va_space = 2
EOF

sudo sysctl -p
```

---

## 3. Docker Configuration

### 3.1 Install Docker Engine

```bash
# Add Docker repository (official, not snap)
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg

echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install docker-ce docker-ce-cli containerd.io docker-compose-plugin -y
```

### 3.2 Docker Daemon Configuration

```json
// /etc/docker/daemon.json
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  },
  "storage-driver": "overlay2",
  "default-ulimits": {
    "nofile": {
      "Name": "nofile",
      "Hard": 65536,
      "Soft": 65536
    }
  },
  "live-restore": true,
  "userland-proxy": false
}
```

```bash
sudo systemctl restart docker
```

### 3.3 Resource Limits (docker-compose)

```yaml
services:
  backend:
    deploy:
      resources:
        limits:
          cpus: '4'
          memory: 8G
        reservations:
          cpus: '2'
          memory: 4G

  timescaledb:
    deploy:
      resources:
        limits:
          cpus: '4'
          memory: 16G
        reservations:
          cpus: '2'
          memory: 8G
```

---

## 4. Environment Configuration

### 4.1 Production Environment Variables

```bash
# /opt/cniap/.env.production

# =============================================================================
# CORE SETTINGS
# =============================================================================
ENVIRONMENT=production
DEBUG=false
SECRET_KEY=<random-64-char-string>  # Generate with: openssl rand -hex 32
DOMAIN_NAME=nms.university.ac.id

# =============================================================================
# DATABASE
# =============================================================================
POSTGRES_HOST=timescaledb
POSTGRES_PORT=5432
POSTGRES_DB=cniap
POSTGRES_USER=cniap
POSTGRES_PASSWORD=<strong-password>  # Generate securely

# =============================================================================
# REDIS
# =============================================================================
REDIS_URL=redis://redis:6379/0
REDIS_PASSWORD=<redis-password>

# =============================================================================
# RABBITMQ
# =============================================================================
RABBITMQ_URL=amqp://cniap:<password>@rabbitmq:5672/
RABBITMQ_USER=cniap
RABBITMQ_PASSWORD=<rabbitmq-password>

# =============================================================================
# JWT
# =============================================================================
JWT_PRIVATE_KEY_PATH=/run/secrets/jwt_private_key
JWT_PUBLIC_KEY_PATH=/run/secrets/jwt_public_key
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=7

# =============================================================================
# RADIUS
# =============================================================================
RADIUS_SECRET=<radius-shared-secret>
COA_SECRET=<coa-secret>

# =============================================================================
# EXTERNAL INTEGRATIONS
# =============================================================================
ZABBIX_URL=http://zabbix:8081/api_jsonrpc.php
ZABBIX_TOKEN=<zabbix-api-token>

# =============================================================================
# SMTP (Email)
# =============================================================================
SMTP_HOST=smtp.university.ac.id
SMTP_PORT=587
SMTP_USER=nms@university.ac.id
SMTP_PASSWORD=<smtp-password>
SMTP_FROM=nms@university.ac.id
```

### 4.2 Generate Secrets

```bash
# Generate SECRET_KEY
openssl rand -hex 32

# Generate JWT Keys
openssl genrsa -out jwt_private.pem 4096
openssl rsa -in jwt_private.pem -pubout -out jwt_public.pem

# Generate strong passwords
openssl rand -base64 24
```

---

## 5. SSL/TLS Configuration

### 5.1 Let's Encrypt with Certbot

```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx -y

# Obtain certificate
sudo certbot --nginx -d nms.university.ac.id

# Auto-renewal (crontab)
0 0 1 * * /usr/bin/certbot renew --quiet
```

### 5.2 Nginx SSL Configuration

```nginx
server {
    listen 443 ssl http2;
    server_name nms.university.ac.id;

    # SSL Certificate
    ssl_certificate /etc/letsencrypt/live/nms.university.ac.id/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/nms.university.ac.id/privkey.pem;

    # SSL Settings
    ssl_protocols TLSv1.3;
    ssl_ciphers TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;

    # OCSP Stapling
    ssl_stapling on;
    ssl_stapling_verify on;
    resolver 8.8.8.8 8.8.4.4 valid=300s;
    resolver_timeout 5s;

    # ... rest of config
}
```

---

## 6. Deployment Procedure

### 6.1 Initial Deployment

```bash
# 1. Clone repository
cd /opt
sudo git clone https://github.com/org/campus-nms.git cniap
sudo chown -R cniap:cniap /opt/cniap

# 2. Setup environment
cd /opt/cniap
cp deployment/environments/production.env .env
# Edit .env with production values

# 3. Create Docker secrets
echo "<jwt-private-key>" | docker secret create jwt_private_key -
echo "<jwt-public-key>" | docker secret create jwt_public_key -

# 4. Pull images
docker compose -f deployment/docker-compose.prod.yml pull

# 5. Initialize database
docker compose -f deployment/docker-compose.prod.yml up -d timescaledb
sleep 30  # Wait for database ready
docker compose -f deployment/docker-compose.prod.yml exec backend alembic upgrade head

# 6. Start all services
docker compose -f deployment/docker-compose.prod.yml up -d

# 7. Verify health
docker compose -f deployment/docker-compose.prod.yml ps
curl -k https://localhost/api/health
```

### 6.2 Update Deployment (Zero-Downtime)

```bash
# 1. Pull latest code
cd /opt/cniap
git pull origin main

# 2. Pull new images
docker compose -f deployment/docker-compose.prod.yml pull

# 3. Backup database (ALWAYS!)
./scripts/backup_db.sh

# 4. Run migrations
docker compose -f deployment/docker-compose.prod.yml exec backend alembic upgrade head

# 5. Rolling update
docker compose -f deployment/docker-compose.prod.yml up -d --no-deps --build backend
docker compose -f deployment/docker-compose.prod.yml up -d --no-deps --build frontend
docker compose -f deployment/docker-compose.prod.yml up -d --no-deps --build go-engine
docker compose -f deployment/docker-compose.prod.yml up -d --no-deps --build rust-engine

# 6. Cleanup
docker image prune -f
docker system prune -f --volumes
```

### 6.3 Rollback Procedure

```bash
# 1. Stop affected service
docker compose -f deployment/docker-compose.prod.yml stop backend

# 2. Restore database (if needed)
./scripts/restore_db.sh backup_2026-01-17.sql.gz

# 3. Revert to previous image
docker compose -f deployment/docker-compose.prod.yml pull backend:previous-tag
docker compose -f deployment/docker-compose.prod.yml up -d backend
```

---

## 7. Backup Strategy

### 7.1 Database Backup

```bash
#!/bin/bash
# /opt/cniap/scripts/backup_db.sh

BACKUP_DIR="/opt/backups/cniap"
DATE=$(date +%Y-%m-%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/cniap_$DATE.sql.gz"

# Create backup
docker compose exec -T timescaledb pg_dump -U cniap cniap | gzip > "$BACKUP_FILE"

# Encrypt backup
gpg --symmetric --cipher-algo AES256 -o "$BACKUP_FILE.gpg" "$BACKUP_FILE"
rm "$BACKUP_FILE"

# Upload to remote storage
rclone copy "$BACKUP_FILE.gpg" remote:cniap-backups/

# Retention: keep last 30 days locally
find "$BACKUP_DIR" -name "*.gpg" -mtime +30 -delete

echo "Backup completed: $BACKUP_FILE.gpg"
```

### 7.2 Backup Schedule (Crontab)

```cron
# Daily backup at 2 AM
0 2 * * * /opt/cniap/scripts/backup_db.sh >> /var/log/cniap-backup.log 2>&1

# Weekly full backup (Sunday)
0 3 * * 0 /opt/cniap/scripts/backup_full.sh >> /var/log/cniap-backup.log 2>&1
```

---

## 8. Monitoring & Alerting

### 8.1 Health Checks

```yaml
# docker-compose health checks
services:
  backend:
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 40s

  timescaledb:
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U cniap"]
      interval: 10s
      timeout: 5s
      retries: 5
```

### 8.2 Prometheus Metrics

| Metric | Description |
|--------|-------------|
| `http_requests_total` | Total HTTP requests |
| `http_request_duration_seconds` | Request latency |
| `db_connections_active` | Active DB connections |
| `celery_tasks_total` | Celery task count |
| `netflow_packets_total` | NetFlow packets received |
| `snmp_poll_duration_seconds` | SNMP poll latency |

### 8.3 Alerting Rules

| Alert | Condition | Severity |
|-------|-----------|----------|
| **ServiceDown** | Container unhealthy > 5 min | Critical |
| **HighCPU** | CPU > 90% for 10 min | High |
| **HighMemory** | Memory > 85% for 10 min | High |
| **DiskSpace** | Disk > 80% | Medium |
| **SlowAPI** | p99 latency > 2s | Medium |
| **DatabaseConnections** | Connections > 80% of max | High |

---

## 9. Log Management

### 9.1 Centralized Logging

```yaml
# docker-compose logging configuration
services:
  backend:
    logging:
      driver: "json-file"
      options:
        max-size: "50m"
        max-file: "10"
        labels: "service,environment"
```

### 9.2 Log Rotation

```bash
# /etc/logrotate.d/cniap
/var/log/cniap/*.log {
    daily
    missingok
    rotate 14
    compress
    delaycompress
    notifempty
    create 0640 cniap cniap
    sharedscripts
    postrotate
        docker kill -s USR1 cniap_backend 2>/dev/null || true
    endscript
}
```

---

## 10. Troubleshooting

### 10.1 Common Issues

| Issue | Diagnostic | Solution |
|-------|------------|----------|
| **Container won't start** | `docker logs <container>` | Check env vars, ports |
| **Database connection failed** | `docker exec -it timescaledb psql` | Verify credentials |
| **High memory usage** | `docker stats` | Add resource limits |
| **Slow API response** | Check Prometheus metrics | Scale backend |
| **Certificate expired** | `certbot certificates` | `certbot renew` |

### 10.2 Emergency Commands

```bash
# View all logs
docker compose -f deployment/docker-compose.prod.yml logs -f

# Restart all services
docker compose -f deployment/docker-compose.prod.yml restart

# Force recreate
docker compose -f deployment/docker-compose.prod.yml up -d --force-recreate

# Emergency stop
docker compose -f deployment/docker-compose.prod.yml down

# Container shell access
docker compose exec backend bash
docker compose exec timescaledb psql -U cniap
```

---

## 11. Performance Tuning

### 11.1 PostgreSQL Tuning

```ini
# postgresql.conf (for 64GB RAM server)
shared_buffers = 16GB
effective_cache_size = 48GB
maintenance_work_mem = 2GB
checkpoint_completion_target = 0.9
wal_buffers = 64MB
default_statistics_target = 100
random_page_cost = 1.1
effective_io_concurrency = 200
min_wal_size = 1GB
max_wal_size = 4GB
max_worker_processes = 16
max_parallel_workers_per_gather = 4
max_parallel_workers = 16
max_parallel_maintenance_workers = 4
```

### 11.2 Redis Tuning

```ini
# redis.conf
maxmemory 4gb
maxmemory-policy allkeys-lru
tcp-keepalive 300
timeout 0
```

---

**Document Version**: 2.2.0  
**Last Updated**: 17 Januari 2026
