# Referensi Containerisasi Docker (Docker Containerization)

> **Versi Dokumen**: 3.0.0 (Gold Standard) | **Pembaruan Terakhir**: Januari 2026
> **Docker Engine**: `27.x` | **Compose**: Plugin v2.x | **Registry**: GitHub Container Registry (GHCR)

Dokumen ini adalah standar teknis definitif untuk membangun, mengamankan, menjalankan, dan mengelola siklus hidup kontainer Docker di seluruh infrastruktur CNIAP.

---

## 1. Prinsip Kontainerisasi CNIAP

1.  **Immutability**: Image yang sudah di-build tidak boleh diubah. Perubahan = Versi baru.
2.  **Ephemerality**: Kontainer bersifat sementara (*disposable*). Data persisten WAJIB di Volume.
3.  **Minimal Footprint**: Image produksi harus sekecil mungkin (gunakan distroless/alpine).
4.  **Non-Root Execution**: Proses di dalam kontainer DILARANG berjalan sebagai `root`.

---

## 2. Pola Dockerfile: Multi-Stage Build

Multi-stage build memisahkan lingkungan *build* dari *runtime*, menghasilkan image yang jauh lebih kecil dan aman.

### 2.1 Contoh Lengkap untuk FastAPI Backend
```dockerfile
# ===========================================================================
# STAGE 1: BUILDER - Mengkompilasi dependensi
# ===========================================================================
FROM python:3.12-slim-bookworm AS builder

WORKDIR /build

# Instal dependensi sistem untuk kompilasi native extensions (psycopg, asyncpg)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Salin dan instal UV
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

# Salin file definisi dependensi
COPY pyproject.toml uv.lock ./

# Instal dependensi ke lokasi virtual environment
# --frozen: Jangan update lock file
# --no-dev: Jangan instal dependensi development
RUN uv sync --frozen --no-dev

# ===========================================================================
# STAGE 2: RUNNER - Image produksi minimal
# ===========================================================================
FROM python:3.12-slim-bookworm AS runner

# Argumen build untuk metadata
ARG APP_VERSION="1.0.0"
ARG BUILD_DATE

LABEL org.opencontainers.image.title="CNIAP Backend API"
LABEL org.opencontainers.image.version="${APP_VERSION}"
LABEL org.opencontainers.image.created="${BUILD_DATE}"
LABEL org.opencontainers.image.source="https://github.com/cniap/backend"

# Buat user non-root untuk keamanan
RUN groupadd --gid 1000 appgroup && \
    useradd --uid 1000 --gid 1000 --shell /sbin/nologin --create-home appuser

WORKDIR /app

# Salin virtual environment dari stage builder
COPY --from=builder /build/.venv /app/.venv

# Salin kode sumber aplikasi (ubah kepemilikan ke appuser)
COPY --chown=appuser:appgroup ./app ./app
COPY --chown=appuser:appgroup ./alembic ./alembic
COPY --chown=appuser:appgroup alembic.ini .

# Konfigurasi environment
ENV PATH="/app/.venv/bin:$PATH"
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# Ganti ke user non-root
USER appuser

# Expose port
EXPOSE 8000

# Health Check - memeriksa endpoint /health
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD ["python", "-c", "import httpx; httpx.get('http://127.0.0.1:8000/health', timeout=5).raise_for_status()"]

# Entry Point
CMD ["gunicorn", "app.main:app", "-w", "4", "-k", "uvicorn.workers.UvicornWorker", "-b", "0.0.0.0:8000"]
```

---

## 3. Jaringan Docker (Networking)

### 3.1 Tipe Driver Jaringan

| Driver | Karakteristik | Kapan Digunakan |
| :--- | :--- | :--- |
| **`bridge`** | Jaringan terisolasi per host (default). | Single-node dev/staging. |
| **`host`** | Kontainer berbagi namespace jaringan host. | Performa maksimal (NetFlow UDP). |
| **`overlay`** | Jaringan lintas-host (multi-node). | Docker Swarm / Kubernetes. |
| **`none`** | Tanpa jaringan. | Kontainer batch processing offline. |

### 3.2 Segmentasi Keamanan (Defense in Depth)
Pisahkan zona jaringan berdasarkan level kepercayaan.

```yaml
# docker-compose.yml
networks:
  # Zona Publik: Hanya Nginx yang terekspos
  public_net:
    driver: bridge

  # Zona Aplikasi: Frontend & Backend
  app_net:
    driver: bridge
    internal: false # Butuh akses keluar (misal: untuk call API eksternal)

  # Zona Data: HANYA Database, Redis, RabbitMQ
  data_net:
    driver: bridge
    internal: true # TIDAK ADA akses internet sama sekali
```

---

## 4. Volume Docker (Persistensi Data)

### 4.1 Tipe Volume

| Tipe | Deskripsi | Penggunaan |
| :--- | :--- | :--- |
| **Named Volume** | Dikelola Docker di `/var/lib/docker/volumes`. | Database produksi. |
| **Bind Mount** | Memetakan folder host ke kontainer. | Development (hot-reload). |
| **tmpfs Mount** | Data disimpan di RAM (hilang saat restart). | Cache sensitif sementara. |

### 4.2 Driver Volume Eksternal (NFS, iSCSI)
Untuk shared storage antar node di cluster.

```yaml
volumes:
  shared_uploads:
    driver: local
    driver_opts:
      type: nfs
      o: addr=10.10.10.100,nfsvers=4,rw,async
      device: ":/exports/uploads"
```

---

## 5. Keamanan Image (Security Best Practices)

### 5.1 `.dockerignore` (Wajib Ada)
```
.git
.env
.env.*
*.pyc
__pycache__
.venv
tests/
*.md
Makefile
```

### 5.2 Scanning Kerentanan
Wajib dijalankan di CI sebelum push ke registry.
```bash
# Trivy (open-source, cepat)
trivy image --severity HIGH,CRITICAL ghcr.io/cniap/backend:latest

# Docker Scout (fitur bawaan Docker Desktop)
docker scout cves ghcr.io/cniap/backend:latest
```

---

## 6. Referensi Eksternal

*   [Dockerfile Best Practices](https://docs.docker.com/develop/develop-images/dockerfile_best-practices/)
*   [Docker Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html)
*   [Trivy Container Scanner](https://trivy.dev/)
