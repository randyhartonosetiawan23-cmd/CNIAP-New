# CNIAP TaskIQ Architecture

## Role Separation

```text
┌──────────────────────────────────────────────────────────────────────────┐
│  [FastAPI]  --submit task-->  [RabbitMQ]  --consume-->  [TaskIQ Worker]  │
│       │                                                        │         │
│       │                                        write result    │         │
│       └── query result/status <------- [Redis (taskiq-redis)] ◄┘         │
└──────────────────────────────────────────────────────────────────────────┘
```

## Component Roles

| Component | Role | Details |
|-----------|------|---------|
| **RabbitMQ** | Primary Broker | Job distribution, durable queues, cross-language ready |
| **Redis** | Result Backend | Status (PENDING/RUNNING/FAILED/SUCCESS), return values |
| **TaskIQ Worker** | Job Executor | Async task execution |
| **TaskIQ Scheduler** | Cron Jobs | Periodic tasks (telemetry, cleanup) |
| **FastAPI** | Control Plane | Submit tasks, query results |

## Redis DB Isolation

| DB | Purpose | Key Pattern |
|----|---------|-------------|
| 0 | General cache, rate limiting | `cache:*`, `fastapi-limiter:*` |
| 1 | TaskIQ result backend | `taskiq:*` |
| 2 | Hotspot MAC cache | `hotspot:mac:*` |

## Use Cases

### Telemetry (app.tasks.telemetry)
- `poll_snmp_device(device_id)` - SNMP polling
- `refresh_device_inventory(device_id)` - Inventory update
- `sync_zabbix_hosts()` - Zabbix sync

### AAA Support (app.tasks.aaa)
- `reconcile_radius_accounts()` - RadAcct vs AccessSession
- `cleanup_expired_mac_cache()` - MAC cache cleanup
- `sync_domain_policy()` - Email domain → group sync

### Automation (Future - Go Engine)
- TaskIQ orchestrates, Go executes
- `deploy_config(device_id, template_id)` → Go via RabbitMQ

---

## Process Lifecycle Isolation (2026 Resilience Fix)

To prevent resource clashes during startup (specifically database seeding and broker initialization), CNIAP implements a process-aware `lifespan` in `main.py`:

- **Detection**: Uses `TASKIQ_WORKER` env var or CLI arg detection.
- **Worker Lifespan**: Skips expensive global resource initialization. Focuses only on worker-specific health checks and graceful shutdown.
- **Server Lifespan**: Manages database migrations, extension verification, and broker connectivity gates.

This isolation ensures that starting 4 worker threads doesn't trigger 4 parallel database migration attempts.
