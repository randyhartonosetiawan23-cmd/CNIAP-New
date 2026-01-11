# Referensi Orkestrasi & Strategi Deployment

> **Versi Dokumen**: 3.0.0 (Gold Standard) | **Pembaruan Terakhir**: Januari 2026
> **Orkestrator**: Docker Compose (Dev/Staging) | Docker Swarm/Kubernetes (Produksi)
> **Strategi**: Rolling Update, Blue-Green, Canary

Dokumen ini mengatur bagaimana seluruh layanan CNIAP dikelola, dijalankan bersama, dan di-deploy dengan minimal *downtime* dan risiko kegagalan.

---

## 1. Struktur `docker-compose.yml` Produksi

### 1.1 Contoh Konfigurasi Lengkap
```yaml
name: cniap-production

services:
  # ==========================================================================
  # LAYER 1: GATEWAY (Reverse Proxy)
  # ==========================================================================
  nginx:
    image: nginx:1.25-alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./deployment/nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./deployment/nginx/certs:/etc/nginx/certs:ro
    depends_on:
      frontend:
        condition: service_healthy
      backend:
        condition: service_healthy
    networks:
      - public_net
    restart: unless-stopped
    deploy:
      resources:
        limits:
          cpus: '0.5'
          memory: 256M

  # ==========================================================================
  # LAYER 2: APLIKASI (Frontend & Backend)
  # ==========================================================================
  frontend:
    image: ghcr.io/cniap/frontend:${TAG:-latest}
    environment:
      - NEXT_PUBLIC_API_URL=/api
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/api/health"]
      interval: 15s
      timeout: 5s
      retries: 3
    networks:
      - public_net
      - app_net
    restart: unless-stopped

  backend:
    image: ghcr.io/cniap/backend:${TAG:-latest}
    env_file:
      - ./deployment/environments/backend.prod.env
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
      rabbitmq:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "python", "-c", "import httpx; httpx.get('http://127.0.0.1:8000/health')"]
      interval: 15s
      timeout: 5s
      retries: 3
    networks:
      - app_net
      - data_net
    restart: unless-stopped
    deploy:
      replicas: 2 # Redundansi
      resources:
        limits:
          cpus: '2'
          memory: 2G

  # ==========================================================================
  # LAYER 3: DATA (Database, Cache, Broker)
  # ==========================================================================
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: cniap
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
      POSTGRES_DB: cniap_db
    secrets:
      - db_password
    volumes:
      - db_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U cniap -d cniap_db"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - data_net
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    command: ["redis-server", "--requirepass", "${REDIS_PASSWORD}"]
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "${REDIS_PASSWORD}", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - data_net
    restart: unless-stopped

  rabbitmq:
    image: rabbitmq:3.13-management-alpine
    environment:
      RABBITMQ_DEFAULT_USER: cniap
      RABBITMQ_DEFAULT_PASS_FILE: /run/secrets/rmq_password
    secrets:
      - rmq_password
    volumes:
      - rabbitmq_data:/var/lib/rabbitmq
    networks:
      - app_net
      - data_net
    restart: unless-stopped

# ==========================================================================
# DEFINISI VOLUME
# ==========================================================================
volumes:
  db_data:
  redis_data:
  rabbitmq_data:

# ==========================================================================
# DEFINISI JARINGAN
# ==========================================================================
networks:
  public_net:
  app_net:
  data_net:
    internal: true

# ==========================================================================
# DEFINISI SECRETS
# ==========================================================================
secrets:
  db_password:
    file: ./deployment/secrets/db_password.txt
  rmq_password:
    file: ./deployment/secrets/rmq_password.txt
```

---

## 2. Strategi Deployment

### 2.1 Rolling Update (Default)
Service diperbarui satu per satu. Jika ada kegagalan, instance lama tetap berjalan.
```bash
# Perintah standar
docker compose pull
docker compose up -d --no-deps backend
```

### 2.2 Blue-Green Deployment
Menjalankan dua lingkungan (Blue = aktif, Green = baru) secara paralel. Setelah Green terverifikasi, trafik dialihkan sepenuhnya.

**Alur:**
1.  Deploy versi baru sebagai `backend-green`.
2.  Jalankan smoke test terhadap `backend-green`.
3.  Update Nginx config untuk mengarahkan trafik ke `backend-green`.
4.  Matikan `backend-blue`.

### 2.3 Canary Deployment
Mengalihkan sebagian kecil trafik (misal: 5%) ke versi baru untuk mendeteksi masalah sebelum rilis penuh.

**Implementasi (Nginx):**
```nginx
upstream backend {
    server backend-stable:8000 weight=95;
    server backend-canary:8000 weight=5;
}
```

---

## 3. Prosedur Deployment Produksi (SOP)

### Langkah-langkah
```bash
# 1. Tarik image terbaru dari registry
docker compose pull

# 2. WAJIB: Backup Database
docker compose exec db pg_dump -U cniap cniap_db > backups/backup_$(date +%F_%H%M).sql

# 3. Terapkan Migrasi Database (Jika Ada)
docker compose run --rm backend alembic upgrade head

# 4. Deploy dengan Zero-Downtime
docker compose up -d --no-deps --scale backend=2 backend

# 5. Verifikasi Kesehatan
docker compose ps
curl -fsSL http://localhost/api/health | jq

# 6. Bersihkan Image Lama
docker image prune -f
```

---

## 4. Prosedur Rollback Darurat

Jika terjadi kegagalan kritis segera setelah deployment:

```bash
# 1. Identifikasi Image Versi Sebelumnya yang Stabil
docker images ghcr.io/cniap/backend --format "{{.Tag}} - {{.CreatedAt}}"

# 2. Edit tag di .env atau docker-compose.yml
export TAG=v1.2.3  # Versi stabil sebelumnya

# 3. Deploy Ulang dengan Image Lama
docker compose up -d --no-deps backend

# 4. Rollback Migrasi Database (Jika Diperlukan, Berbahaya!)
# docker compose run --rm backend alembic downgrade -1

# 5. Verifikasi & Laporkan Insiden
```

---

## 5. Referensi Eksternal

*   [Docker Compose Production Guide](https://docs.docker.com/compose/production/)
*   [Zero Downtime Deployment Patterns](https://martinfowler.com/bliki/BlueGreenDeployment.html)
*   [Kubernetes Deployment Strategies (Referensi)](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#strategy)
