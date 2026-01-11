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
