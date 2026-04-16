---
title: "LAMPIRAN B: KONFIGURASI PERANGKAT (CONFIGURATION)"
tags: [skripsi, appendix, verified]
status: Done
created: 2026-08-01
updated: 2026-01-28
---

# LAMPIRAN B: KONFIGURASI PERANGKAT (CONFIGURATION)

## B.1 Orkestrasi Kontainer (Docker Compose)
File: `deployment/docker-compose.prod.yml`
Fungsi: Definisi infrastruktur produksi.

```yaml
# Production Docker Compose Configuration
# Environment: PRODUCTION
# Version: 2.0.0

name: cniap-v2-prod

services:
  # 1. DATABASE LAYER (TimescaleDB)
  db:
    image: timescale/timescaledb:2.23.1-pg18
    container_name: cniap-v2-db-timescale
    restart: always
    environment:
      POSTGRES_SHARED_BUFFERS: 256MB
      POSTGRES_EFFECTIVE_CACHE_SIZE: 768MB
    volumes:
      - postgres_data_prod:/var/lib/postgresql/data
    deploy:
      resources:
        limits:
          cpus: "4.0"
          memory: 4G

  # 2. CACHE LAYER (Redis)
  redis:
    image: redis:8.4.0-alpine
    container_name: cniap-v2-cache-redis
    restart: always
    command: redis-server --save 60 1 --loglevel warning

  # 3. BACKEND SERVICE (Python)
  backend:
    image: cniap-backend:v2.3.0
    container_name: cniap-v2-backend
    ports:
      - "8000:8000"
    env_file:
      - ./environments/prod/backend.env
    depends_on:
      db:
        condition: service_healthy

  # 4. ENGINE SERVICE (Rust)
  rust_engine:
    image: cniap-engine:v0.2
    container_name: cniap-v2-engine
    ports:
      - "8090:8090"  # API
      - "2055:2055/udp" # NetFlow
```

## B.2 Skrip Konfigurasi Otomatis Mikrotik (RADIUS Client)
File: `scripts/mikrotik_radius_init.rsc`
Fungsi: Menghubungkan Router ke Radius Server CNIAP.

```bash
# CNIAP Radius Client Configuration Script
# Author: CNIAP System Automation

# 1. Enable Radius for Hotspot & PPP
/radius
add address=10.10.10.5 \
    secret="SuperSecretRadiusKey2026" \
    service=hotspot,ppp \
    timeout=3000ms \
    comment="CNIAP-Primary-Radius"

# 2. Enable Incoming CoA (Change of Authorization)
/radius incoming
set accept=yes port=3799

# 3. Configure NetFlow Target (Rust Engine)
/ip traffic-flow target
add address=10.10.10.5:2055 \
    version=9 \
    v9-template-timeout=60s \
    v9-template-refresh=10 \
    comment="CNIAP-Rust-Engine"

/ip traffic-flow
set enabled=yes \
    cache-entries=4k \
    active-flow-timeout=1m \
    inactive-flow-timeout=15s
```


---

[⬅️ Sebelumnya](Lampiran_A_Kode_Sumber.md) &nbsp;&nbsp;&nbsp; [[00_Daftar_Isi_Laporan|🏠 Daftar Isi]] &nbsp;&nbsp;&nbsp; [Selanjutnya ➡️](Lampiran_C_Detail_Fitur.md)
