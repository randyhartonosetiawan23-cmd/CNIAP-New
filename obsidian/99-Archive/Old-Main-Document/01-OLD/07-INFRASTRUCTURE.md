# 🐳 Infrastructure - Complete Documentation

## 1. Docker Architecture

```mermaid
flowchart TB
    subgraph "Docker Compose Stack"
        subgraph "Data Layer"
            DB[(TimescaleDB<br/>2.23.1-pg17<br/>:5432)]
            REDIS[(Redis<br/>8.2-alpine<br/>:6379)]
            RMQ[RabbitMQ<br/>4.2-management<br/>:5672, :15672]
        end

        subgraph "Application Layer"
            BE[Backend<br/>FastAPI<br/>:8000]
            FE[Frontend<br/>Next.js<br/>:3000]
        end

        subgraph "AAA Layer"
            RAD[FreeRADIUS<br/>:1812/1813 UDP]
        end

        subgraph "Engine Layer"
            RUST[Rust Engine<br/>:8090]
            GO[Go Engine<br/>:8091]
        end

        subgraph "Background Workers"
            WORKER[TaskIQ Worker]
            SCHED[TaskIQ Scheduler]
        end

        subgraph "Monitoring (Optional)"
            ZDB[(Zabbix DB<br/>PostgreSQL 17)]
            ZS[Zabbix Server<br/>7.0<br/>:10051]
            ZW[Zabbix Web<br/>:8081]
        end

        subgraph "Tools (Optional)"
            PGADMIN[pgAdmin<br/>:5050]
        end
    end

    BE --> DB
    BE --> REDIS
    BE --> RMQ
    RAD --> DB
    RUST --> DB
    RUST --> RMQ
    GO --> RMQ
    GO --> REDIS
    WORKER --> RMQ
    SCHED --> RMQ
    FE --> BE

    ZS --> ZDB
    ZW --> ZS
    PGADMIN --> DB

    style DB fill:#4CAF50,color:#fff
    style REDIS fill:#FF5722,color:#fff
    style RMQ fill:#FF9800,color:#fff
```

---

## 2. Service Details

| Service              | Image                                    | Port           | Health Check              | Resources     |
| -------------------- | ---------------------------------------- | -------------- | ------------------------- | ------------- |
| **db**               | timescale/timescaledb:2.23.1-pg17        | 5432           | pg_isready                | 1 CPU, 1G RAM |
| **redis**            | redis:8.2-alpine                         | 6379           | redis-cli PING            | 0.5 CPU, 512M |
| **rabbitmq**         | rabbitmq:4.2-management-alpine           | 5672, 15672    | rabbitmq-diagnostics ping | 0.5 CPU, 1G   |
| **backend**          | custom (FastAPI)                         | 8000           | curl localhost:8000/      | 1 CPU, 1G     |
| **frontend**         | custom (Next.js)                         | 3000           | pgrep next-server         | -             |
| **radius**           | custom (FreeRADIUS)                      | 1812, 1813 UDP | -                         | -             |
| **rust_engine**      | custom (Actix)                           | 8090           | pgrep campus              | 0.5 CPU, 512M |
| **go_engine**        | custom (Go)                              | 8091           | pgrep go_engine           | 0.5 CPU, 256M |
| **taskiq_worker**    | custom (TaskIQ)                          | -              | pgrep taskiq worker       | 1 CPU, 1G     |
| **taskiq_scheduler** | custom (TaskIQ)                          | -              | pgrep taskiq scheduler    | 0.5 CPU, 512M |
| **zabbix-server**    | zabbix/zabbix-server-pgsql:alpine-7.0    | 10051          | nc -z localhost 10051     | -             |
| **zabbix-web**       | zabbix/zabbix-web-nginx-pgsql:alpine-7.0 | 8081           | curl localhost:8080       | -             |
| **pgadmin**          | dpage/pgadmin4:9.10                      | 5050           | -                         | 0.5 CPU, 512M |

---

## 3. Directory Structure

```
infrastructure/
├── docker-compose.dev.yml          # 507 lines - Main compose file
├── docker-compose.prod.yml         # Production variant
│
├── environments/
│   ├── backend.dev.env             # Backend environment
│   └── backend.prod.env
│
└── nginx/
    └── nginx.conf                  # Reverse proxy (prod)
```

---

## 4. Service Dependency Graph

```mermaid
flowchart TD
    subgraph "Startup Order"
        DB[(db)] --> RAD[radius]
        DB --> BE[backend]
        REDIS[(redis)] --> BE
        RMQ[(rabbitmq)] --> BE

        BE --> FE[frontend]
        BE --> WORKER[taskiq_worker]
        BE --> SCHED[taskiq_scheduler]

        REDIS --> GO[go_engine]
        RMQ --> GO

        DB --> RUST[rust_engine]
        RMQ --> RUST

        ZDB[(zabbix-db)] --> ZS[zabbix-server]
        ZS --> ZW[zabbix-web]
    end
```

---

## 5. Network Configuration

```yaml
# All services on single bridge network
networks:
  nms_network_dev:
    driver: bridge
# Services connect via container names:
# - db → postgres://db:5432
# - redis → redis://redis:6379
# - rabbitmq → amqp://rabbitmq:5672
```

---

## 6. Volume Configuration

| Volume               | Purpose           | Mount Point              |
| -------------------- | ----------------- | ------------------------ |
| `postgres_data_dev`  | PostgreSQL data   | /var/lib/postgresql/data |
| `redis_data_dev`     | Redis persistence | /data                    |
| `rabbitmq_data_dev`  | RabbitMQ state    | /var/lib/rabbitmq        |
| `zabbix_db_data_dev` | Zabbix database   | /var/lib/postgresql/data |
| `pgadmin_data_dev`   | pgAdmin config    | /var/lib/pgadmin         |

---

## 7. Makefile Commands

### 7.1 Command Categories

```mermaid
mindmap
    root((Makefile))
        Development
            make dev
            make up
            make down
            make restart
            make logs
            make status
        Build
            make setup
            make build
            make rebuild
            make pull
        Database
            make migrate
            make migrate-new
            make migrate-down
        Quality
            make lint
            make fix
            make test
            make audit
        Shells
            make shell
            make db-shell
            make redis-cli
        Logs
            make logs-backend
            make logs-worker
            make logs-db
        Cleanup
            make cleanup
            make cleanup-deep
            make clean
        Monitoring
            make monitoring-up
            make monitoring-down
            make tools-up
```

### 7.2 Quick Reference

| Command         | Description           | Common Usage        |
| --------------- | --------------------- | ------------------- |
| `make dev`      | Start + follow logs   | Daily development   |
| `make up`       | Start in background   | Quick start         |
| `make down`     | Stop all services     | End of day          |
| `make restart`  | Restart all           | After config change |
| `make setup`    | First-time setup      | New clone           |
| `make build`    | Build all images      | After code change   |
| `make migrate`  | Run DB migrations     | After model change  |
| `make lint`     | Run linters           | Before commit       |
| `make fix`      | Auto-fix style        | Before commit       |
| `make test`     | Run tests             | Before PR           |
| `make shell`    | Backend shell         | Debugging           |
| `make db-shell` | PostgreSQL CLI        | DB queries          |
| `make status`   | Show container status | Troubleshooting     |
| `make logs`     | Stream all logs       | Debugging           |

### 7.3 Detailed Command Reference

#### Development Commands

```bash
# Start development environment (recommended)
make dev
# → Starts all services + follows logs

# Start in background
make up
# → docker compose up -d --remove-orphans

# Stop all services
make down
# → docker compose down --remove-orphans --timeout 30

# Force stop (for stuck containers)
make down-force
# → docker stop + docker rm -f
```

#### Build Commands

```bash
# First-time setup
make setup
# → 1. Generate certificates
# → 2. Build images
# → 3. Start database
# → 4. Run migrations

# Build specific services
make build-backend
make build-frontend
make build-rust

# Rebuild without cache
make rebuild
```

#### Database Commands

```bash
# Apply pending migrations
make migrate
# → alembic upgrade head

# Create new migration
make migrate-new m="add user table"
# → alembic revision --autogenerate -m "..."

# Rollback one migration
make migrate-down
# → alembic downgrade -1
```

#### Quality Commands

```bash
# Run all linters
make lint
# → ruff check, mypy, clippy

# Auto-fix code style
make fix
# → ruff format, ruff check --fix, cargo fmt

# Run tests
make test
# → pytest -v

# Security audit
make audit
# → bandit, pnpm audit
```

#### Shell Access

```bash
# Backend Python shell
make shell
make backend-shell

# PostgreSQL CLI
make db-shell
# → psql -U postgres -d campus_nms

# Redis CLI
make redis-cli

# Other shells
make frontend-shell
make rust-shell
make worker-shell
make radius-shell
```

---

## 8. Environment Configuration

### 8.1 Backend Environment Variables

```bash
# infrastructure/environments/backend.dev.env

# ============ Database ============
POSTGRES_HOST=db
POSTGRES_PORT=5432
POSTGRES_DB=campus_nms
POSTGRES_USER=postgres
POSTGRES_PASSWORD=<secret>

# ============ Redis ============
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=<secret>

# ============ RabbitMQ ============
RABBITMQ_HOST=rabbitmq
RABBITMQ_PORT=5672
RABBITMQ_USER=user
RABBITMQ_PASS=<secret>
RABBITMQ_VHOST=/
RABBITMQ_DEFAULT_USER=user
RABBITMQ_DEFAULT_PASS=<secret>

# ============ Security ============
SECRET_KEY=<64-char-random>
JWT_ALGORITHM=RS256
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=7

# ============ App ============
ENVIRONMENT=development
DEBUG=true
LOG_LEVEL=debug
```

---

## 9. Health Check Strategy

```mermaid
flowchart TD
    subgraph "Health Check Flow"
        START[Container Start] --> WAIT[start_period]
        WAIT --> CHECK{Health Check}
        CHECK -->|Pass| HEALTHY[Healthy]
        CHECK -->|Fail| RETRY{Retries left?}
        RETRY -->|Yes| WAIT2[Wait interval]
        WAIT2 --> CHECK
        RETRY -->|No| UNHEALTHY[Unhealthy]
    end
```

### Health Check Configuration

| Service  | Test                      | Interval | Retries | Start Period |
| -------- | ------------------------- | -------- | ------- | ------------ |
| db       | pg_isready                | 10s      | 10      | 90s          |
| redis    | redis-cli PING            | 10s      | 12      | 90s          |
| rabbitmq | rabbitmq-diagnostics ping | 10s      | 12      | 40s          |
| backend  | curl localhost:8000       | 10s      | 12      | 40s          |
| frontend | pgrep next-server         | 30s      | 5       | 60s          |

---

## 10. Production Considerations

### 10.1 Security Hardening

```yaml
# Applied in production
security_opt:
  - no-new-privileges:true

# Drop capabilities
cap_drop:
  - ALL

# Read-only filesystem where possible
read_only: true
```

### 10.2 Resource Limits

```yaml
deploy:
  resources:
    limits:
      cpus: "1.0"
      memory: 1G
    reservations:
      cpus: "0.5"
      memory: 512M
```

### 10.3 Logging Configuration

```yaml
logging:
  driver: "json-file"
  options:
    max-size: "10m"
    max-file: "3"
```

---

## 11. Troubleshooting

### Common Issues

| Issue                    | Diagnosis            | Solution                     |
| ------------------------ | -------------------- | ---------------------------- |
| DB not starting          | `make logs-db`       | Check disk space, pg_isready |
| Backend unhealthy        | `make logs-backend`  | Check DB connection          |
| Redis connection refused | `make status`        | Verify REDIS_PASSWORD        |
| RabbitMQ slow start      | `make logs-rabbit`   | Wait 2 min, retry            |
| Frontend not loading     | `make logs-frontend` | Check pnpm install            |

### Debug Commands

```bash
# Check all container status
make status

# Docker system health
make docker-health

# Enter specific container
make shell
make db-shell

# View specific logs
make logs-backend
make logs-db
make logs-worker
```

---

_This infrastructure supports a complete campus network management platform._
