# 📊 Capacity Planning - Server Optimization (4 Core / 8-16GB / HDD RAID 10)

> [!IMPORTANT]
> **Target:** 2000 concurrent RADIUS users, 120 SNMP devices (Zabbix)
> **Server:** 4 cores, 8-16 GB RAM, 1TB HDD RAID 10, 500 Mbps network

---

## 1. Resource Allocation Summary

### RAM Distribution (8GB Mode)

```
┌────────────────────────────────────────────────────────────┐
│                    8GB RAM ALLOCATION                       │
├────────────────────────────────────────────────────────────┤
│  PostgreSQL          │ 2.0 GB  │ ████████████░░  (25%)     │
│  FastAPI (2 workers) │ 768 MB  │ ██████░░░░░░░░  (9%)      │
│  Redis               │ 300 MB  │ ██░░░░░░░░░░░░  (4%)      │
│  RabbitMQ            │ 256 MB  │ ██░░░░░░░░░░░░  (3%)      │
│  FreeRADIUS          │ 256 MB  │ ██░░░░░░░░░░░░  (3%)      │
│  Go Engine           │ 128 MB  │ █░░░░░░░░░░░░░  (1.5%)    │
│  Rust Engine         │ 256 MB  │ ██░░░░░░░░░░░░  (3%)      │
│  TaskIQ Worker       │ 256 MB  │ ██░░░░░░░░░░░░  (3%)      │
│  TaskIQ Scheduler    │ 128 MB  │ █░░░░░░░░░░░░░  (1.5%)    │
│  Frontend            │ 256 MB  │ ██░░░░░░░░░░░░  (3%)      │
│  Nginx               │ 64 MB   │ ░░░░░░░░░░░░░░  (<1%)     │
│  OS + Buffer         │ ~3.3 GB │ ██████████████  (41%)     │
├────────────────────────────────────────────────────────────┤
│  TOTAL ALLOCATED     │ ~8 GB   │ ████████████████ (100%)   │
└────────────────────────────────────────────────────────────┘
```

### CPU Distribution (4 Cores)

| Service | CPU Limit | Notes |
|---------|-----------|-------|
| PostgreSQL | 1.0 core | I/O bound on HDD |
| FreeRADIUS | 1.0 core | Handles 1000+ TPS |
| FastAPI | 1.0 core | 2 workers |
| Go Engine | 0.5 core | CoA, SNMP |
| Rust Engine | 0.5 core | NetFlow (future) |
| Others | Shared | TaskIQ, Redis, etc |

---

## 2. Performance Targets

| Component | Capacity | Your Load | Headroom |
|-----------|----------|-----------|----------|
| **FreeRADIUS** | 1000+ auth/s | ~20/s peak | **50x** ✅ |
| **FastAPI** | 26K req/s | ~100/s | **260x** ✅ |
| **Redis** | 1M ops/s | ~5K ops/s | **200x** ✅ |
| **Go Engine** | 10K conns | 120 devices | **80x** ✅ |
| **PostgreSQL (HDD)** | 500 TPS | ~50 TPS | **10x** ✅ |

---

## 3. PostgreSQL HDD Tuning

> [!WARNING]
> HDD adalah bottleneck utama. Gunakan tuning agresif untuk RAM caching.

### Key Settings (`postgresql-hdd.conf`)

```conf
# Memory (25% RAM untuk caching)
shared_buffers = 2GB
effective_cache_size = 4GB

# Write optimization (reduce I/O spikes)
wal_buffers = 64MB
max_wal_size = 4GB
checkpoint_timeout = 15min
checkpoint_completion_target = 0.9

# HDD-specific planner
random_page_cost = 4              # HDD lambat untuk random read
effective_io_concurrency = 2      # HDD parallel I/O rendah

# Autovacuum agresif untuk RADIUS accounting
autovacuum_vacuum_scale_factor = 0.05
autovacuum_vacuum_cost_delay = 2ms
```

### Critical Indexes for RADIUS

```sql
-- WAJIB: Index untuk query RADIUS
CREATE INDEX CONCURRENTLY idx_radcheck_username
    ON radcheck(username);

CREATE INDEX CONCURRENTLY idx_radacct_username
    ON radacct(username);

CREATE INDEX CONCURRENTLY idx_radacct_acctstarttime
    ON radacct(acctstarttime DESC);

CREATE INDEX CONCURRENTLY idx_radacct_nasipaddress
    ON radacct(nasipaddress);

CREATE INDEX CONCURRENTLY idx_radacct_acctstoptime_null
    ON radacct(username) WHERE acctstoptime IS NULL;
```

---

## 4. Redis Tuning

```bash
# Command line options (docker-compose)
redis-server \
  --maxmemory 256mb \
  --maxmemory-policy volatile-lru \
  --save "" \                    # Disable persistence (cache only)
  --appendonly no \
  --tcp-keepalive 60 \
  --timeout 300
```

### Cache Strategy

| Cache | TTL | Size Est. |
|-------|-----|-----------|
| MAC Cache | 15 min | 2000 × 200B = 400KB |
| Session Tokens | 30 min | 2000 × 500B = 1MB |
| API Response | 5 min | ~10MB |
| Rate Limit | 1 min | ~1MB |
| **Total** | - | **~15MB** (of 256MB) ✅ |

---

## 5. FreeRADIUS Tuning

> [!NOTE]
> FreeRADIUS otomatis scale threads. Fokus pada connection pooling ke DB.

### radiusd.conf Recommendations

```conf
# Thread pool
thread pool {
    start_servers = 10          # Initial threads
    max_servers = 64            # Max for 4-core server
    min_spare_servers = 5
    max_spare_servers = 20
    max_requests_per_server = 0 # Don't restart threads
}
```

### SQL Module (`mods-available/sql`)

```conf
pool {
    start = 10
    min = 5
    max = 32                    # Match DB connections
    spare = 3
    uses = 0
    lifetime = 0
    idle_timeout = 60
}
```

---

## 6. Docker Compose Resource Limits

```yaml
services:
  db:
    deploy:
      resources:
        limits:
          cpus: "1.0"
          memory: 2G

  radius:
    deploy:
      resources:
        limits:
          cpus: "1.0"
          memory: 256M

  backend:
    environment:
      WORKERS: "2"              # 2 workers, not 4
      DB_POOL_SIZE: "20"
    deploy:
      resources:
        limits:
          cpus: "1.0"
          memory: 768M

  redis:
    command: redis-server --maxmemory 256mb --maxmemory-policy volatile-lru
    deploy:
      resources:
        limits:
          cpus: "0.25"
          memory: 300M

  go_engine:
    deploy:
      resources:
        limits:
          cpus: "0.5"
          memory: 128M

  taskiq_worker:
    command: taskiq worker ... --workers 1 --max-tasks-per-child 50
    deploy:
      resources:
        limits:
          cpus: "0.25"
          memory: 256M
```

---

## 7. Monitoring & Alerts

### Key Metrics to Watch

| Metric | Warning | Critical | Tool |
|--------|---------|----------|------|
| CPU Usage | >70% | >90% | Zabbix |
| RAM Usage | >80% | >95% | Zabbix |
| Disk I/O Wait | >20% | >40% | Zabbix |
| PostgreSQL Connections | >80 | >95 | pg_stat |
| Redis Memory | >200MB | >250MB | INFO memory |
| RADIUS Queue | >10 | >50 | radmin |

### PostgreSQL Health Queries

```sql
-- Active connections
SELECT count(*) FROM pg_stat_activity WHERE state = 'active';

-- Cache hit ratio (should be >99%)
SELECT
    sum(heap_blks_hit) / (sum(heap_blks_hit) + sum(heap_blks_read)) * 100
    AS cache_hit_ratio
FROM pg_statio_user_tables;

-- Table bloat check
SELECT relname, n_live_tup, n_dead_tup,
       n_dead_tup::float / NULLIF(n_live_tup, 0) * 100 AS dead_ratio
FROM pg_stat_user_tables
WHERE n_dead_tup > 1000
ORDER BY n_dead_tup DESC;
```

---

## 8. Upgrade Path

| Current | Upgrade To | Benefit |
|---------|------------|---------|
| 8GB RAM | **16GB RAM** | 4GB shared_buffers, more OS cache |
| HDD RAID 10 | **SSD 500GB** | 100x faster random I/O |
| 4 cores | **8 cores** | More FastAPI workers |

### Estimated Capacity After Upgrades

| Upgrade | New Capacity |
|---------|-------------|
| +8GB RAM | 3000 users |
| +SSD | 5000 users |
| +4 cores | 5000 users |
| All three | **10,000+ users** |

---

## 9. Configuration Files

| File | Purpose |
|------|---------|
| [postgresql-hdd.conf](file:///home/shin/deploy/campus-nms/infrastructure/postgres/postgresql-hdd.conf) | PostgreSQL HDD tuning |
| [docker-compose.prod.yml](file:///home/shin/deploy/campus-nms/infrastructure/docker-compose.prod.yml) | Production config |
| [radiusd.conf](file:///home/shin/deploy/campus-nms/backend/radius-config/radiusd.conf) | FreeRADIUS config |

---

_Document Version: 1.0_
_Last Updated: 2025-12-13_
_Based on: FreeRADIUS Wiki, PostgreSQL Wiki, Redis Best Practices_
