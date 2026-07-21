# Infrastruktur & Orkestrasi (Infrastructure Overview)

> **Version**: 2.2.0  
> **Last Updated**: 20 Juli 2026  
> **Status**: ✅ Production Ready  
> **Author**: CNIAP DevOps Team

<!-- 2026-07-20 / Update technology versions / Aligned with current stack: Vite/React, Postgres 18, Redis 8, RabbitMQ 4 / Documentation accuracy / none -->

---

Dokumen ini menjelaskan lapisan infrastruktur dasar yang menopang seluruh aplikasi CNIAP, mulai dari manajemen kontainer hingga jaringan fisik.

---

## 1. Containerization (Docker)

Seluruh layanan dibungkus dalam **Docker Containers** untuk menjamin konsistensi lingkungan dari Laptop Developer hingga Server Produksi (*"It works on my machine"* is solved).

### Layanan Inti (`docker-compose.yml`)

* **`backend`**: Python FastAPI Service.
* **`frontend`**: Vite / React Node server.
* **`go-engine`**: Network Poller.
* **`rust-engine`**: Analytics Worker.
* **`celery-worker`**: Task Queue Processor.

### Layanan Data (Backing Services)

* **`db`**: PostgreSQL 18 (Data Utama).
* **`redis`**: Redis 8 (Cache & Session).
* **`rabbitmq`**: RabbitMQ 4 (Message Broker).
* **`timescale`**: TimescaleDB (Metrik).

---

## 2. Jaringan Kontainer (Networking)

Kami menggunakan strategi **Network Segmentation** strict dalam Docker:

1. **`frontend-net`**: Jembatan antara Nginx dan Frontend. Publik tidak bisa akses ini langsung.
2. **`backend-net`**: Jaringan internal API dan Engines.
3. **`data-net`**: Jaringan terisolasi khusus Database. Hanya Backend yang diizinkan masuk ke sini.
    * *Security Rule*: Kontainer database **tidak pernah** mengekspos port ke Host (tidak ada `ports: 5432:5432` di produksi), hanya terekspos ke `backend-net`.

---

## 3. Manajemen Konfigurasi (Environment Variables)

Semua konfigurasi sensitif disuntikkan saat runtime melalui variable lingkungan (`.env`).

* Tidak ada *hardcoded credentials* di kode.
* File `.env` tidak pernah di-commit ke Git (masuk `.gitignore`).
* Di produksi, env vars ini dikelola oleh Secret Manager (seperti Docker Swarm Secrets atau Kubernetes Secrets).

---

## 4. Persistensi Data (Volumes)

Data persisten disimpan di **Docker Volumes** (bukan di dalam container layer) untuk keamanan data saat container dimatikan/dihapus.

* `postgres_data`: Menyimpan file DB.
* `redis_data`: Menyimpan snapshot RDB Redis.
* `static_assets`: Menyimpan file upload user/logo.
