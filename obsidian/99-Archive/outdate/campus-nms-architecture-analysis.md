# CNIAP Enterprise Architecture Analysis

## Service Overview

```mermaid
graph TB
    subgraph "Frontend Layer"
        FE[Next.js Frontend<br/>:3000]
    end

    subgraph "API Layer"
        BE[Python Backend<br/>FastAPI :8000]
    end

    subgraph "Data Plane"
        RUST[Rust Engine<br/>:8090]
        GO[Go Engine<br/>:8091]
    end

    subgraph "Auth Layer"
        RADIUS[FreeRADIUS<br/>:1812/1813 UDP]
    end

    subgraph "Message Queue"
        RMQ[RabbitMQ<br/>:5672]
    end

    subgraph "Data Layer"
        DB[(TimescaleDB<br/>:5432)]
        REDIS[(Redis<br/>:6379)]
    end

    subgraph "Background"
        WORKER[TaskIQ Worker]
        SCHED[TaskIQ Scheduler]
    end

    FE --> BE
    BE --> DB
    BE --> REDIS
    BE --> RMQ
    RUST --> DB
    RUST --> REDIS
    GO --> RMQ
    GO --> REDIS
    RADIUS --> DB
    WORKER --> RMQ
    SCHED --> RMQ
```

---

## 1. Python Backend (FastAPI)

**Port**: 8000 | **Role**: API Gateway & Business Logic

| Module          | Purpose                                        |
|-----------------|------------------------------------------------|
| `api/`          | REST endpoints (auth, users, radius, analytics)|
| `models/`       | SQLModel (22 tables)                           |
| `schemas/`      | Pydantic validation (38 schemas)               |
| `services/`     | Business logic (25 services)                   |
| `tasks/`        | Background jobs (TaskIQ)                       |
| `integrations/` | Zabbix, external APIs                          |

**Responsibilities**:

- ✅ Authentication (JWT, MFA)
- ✅ CRUD operations
- ✅ RADIUS policy management
- ✅ Analytics queries

---

## 2. Next.js Frontend

**Port**: 3000 | **Role**: Web UI

| Feature   | Tech                   |
|-----------|------------------------|
| Framework | Next.js 16 + React 19  |
| Styling   | Tailwind CSS 4         |
| Charts    | Recharts               |
| State     | React Context          |

**Key Pages**: `/login`, `/dashboard`, `/users`, `/topology`

---

## 3. Rust Engine

**Port**: 8090 | **Role**: High-Performance Data Plane

```text
[Network Devices] ──NetFlow/sFlow──▶ [Rust Engine] ──▶ [TimescaleDB]
                                   │
                                   ▼
                               [Redis Cache]
```

| Collector    | Port    | Protocol   |
|--------------|---------|------------|
| NetFlow v5/v9| UDP 2055| Flow data  |
| sFlow        | UDP 6343| Samples    |
| IPFIX        | UDP 4739| Modern flow|

**Why Rust?** Sub-millisecond latency for 10K+ flows/second

---

## 4. Go Engine

**Port**: 8091 | **Role**: Automation & Control Plane

| Module      | Purpose                            |
|-------------|------------------------------------|
| `coa/`      | RADIUS Change of Authorization     |
| `snmp/`     | Device polling (high-frequency)    |
| `deployer/` | Config push to devices             |
| `config/`   | Configuration management           |

**Why Go?** Concurrent SSH/SNMP to hundreds of devices

---

## 5. Background Workers (TaskIQ)

| Service   | Command             | Purpose                |
|-----------|---------------------|------------------------|
| Worker    | `taskiq worker`     | Execute async tasks    |
| Scheduler | `taskiq scheduler`  | Cron-like scheduling   |

**Tasks**: Telemetry collection, report generation

---

## Communication Matrix

| From      | To      | Protocol | Purpose         |
|-----------|---------|----------|-----------------|
| Frontend  | Backend | HTTP/REST| API calls       |
| Backend   | Rust    | HTTP/gRPC| Query flows     |
| Backend   | Go      | RabbitMQ | Job dispatch    |
| Rust      | DB      | SQL      | Store flows     |
| Go        | Devices | SSH/SNMP | Config/polling  |
| RADIUS    | DB      | SQL      | Auth decisions  |

---

## Development Workflow

```bash
make dev          # Start all services + logs
make status       # Check container health
make logs-backend # Stream backend logs
make shell        # SSH into backend container
```
