# CNIAP - Campus Network Intelligence & Access Platform

## x-AI Comprehensive Documentation

> **Version:** 3.0 (Updated: 2025-12-11)
> **Status:** Active Development
> **Goal:** Transform CNIAP Enterprise into comprehensive Campus Network Intelligence & Access Platform - equivalent to SolarWinds NPM + RadiusDesk++ + daloRADIUS + IPAM for campus environment.

---

## Quick Navigation

| Section                                                | Description                    |
| ------------------------------------------------------ | ------------------------------ |
| [A. Architecture Overview](#a-architecture-overview)   | System components & roles      |
| [B. Implementation Status](#b-implementation-status)   | Current progress per domain    |
| [C. Database Schema](#c-database-schema)               | Data models & relationships    |
| [D. Implementation Roadmap](#d-implementation-roadmap) | Phased development plan        |
| [E. Technical Stack](#e-technical-stack)               | Technologies & dependencies    |
| [F. Security Architecture](#f-security-architecture)   | Zero Trust & OWASP compliance  |
| [G. Development Commands](#g-development-commands)     | Quick reference for developers |

---

## A. Architecture Overview

### A.1. System Architecture Diagram

```mermaid
flowchart TB
    subgraph "Presentation Layer"
        Frontend["Next.js Frontend<br/>:3000<br/>React 19 + Tailwind CSS 4"]
    end

    subgraph "Control Plane - FastAPI"
        Backend["FastAPI Backend<br/>:8000<br/>IAM, RBAC, Policy Engine<br/>IPAM, Inventory, API Gateway"]
    end

    subgraph "AAA Execution"
        RADIUS["FreeRADIUS Container<br/>:1812/1813 UDP<br/>Auth/Acct/CoA/EAP"]
    end

    subgraph "High-Performance Engines"
        Rust["Rust Engine<br/>:8090<br/>NetFlow/IPFIX/sFlow Collector<br/>Sub-ms Latency"]
        Go["Go Engine<br/>:8091<br/>Config Deployer<br/>CoA/SNMP Automation"]
    end

    subgraph "Monitoring Stack"
        Zabbix["Zabbix Stack<br/>:8081<br/>Discovery, Alerts<br/>Metrics Collection"]
    end

    subgraph "Background Processing"
        Worker["TaskIQ Worker"]
        Scheduler["TaskIQ Scheduler"]
    end

    subgraph "Data Layer"
        DB[("TimescaleDB<br/>:5432<br/>PostgreSQL + Time-series")]
        Redis[("Redis<br/>:6379<br/>Cache, Sessions, Rate Limit")]
        RabbitMQ["RabbitMQ<br/>:5672<br/>Message Queue"]
    end

    Frontend --> Backend
    Backend <--> RADIUS
    Backend <--> DB
    Backend <--> Redis
    Backend <--> RabbitMQ
    Rust --> DB
    Rust <--> Redis
    Rust <--> RabbitMQ
    Go <--> RabbitMQ
    Go <--> Redis
    RADIUS --> DB
    Worker --> RabbitMQ
    Scheduler --> RabbitMQ
    Zabbix --> DB

    style Backend fill:#4CAF50
    style RADIUS fill:#2196F3
    style Rust fill:#FF9800
    style Go fill:#00BCD4
    style Zabbix fill:#9C27B0
```

### A.2. Component Responsibility Matrix

| Component            | Primary Role                                                 | Technologies                             | Does NOT Do                                  |
| -------------------- | ------------------------------------------------------------ | ---------------------------------------- | -------------------------------------------- |
| **FastAPI Backend**  | Control plane, business logic, API gateway, policy decisions | Python 3.12, FastAPI, SQLModel, Pydantic | Direct device polling, raw packet processing |
| **Next.js Frontend** | Web UI, user interaction                                     | React 19, Tailwind CSS 4, Recharts       | Business logic, direct DB access             |
| **FreeRADIUS**       | AAA execution engine, RADIUS protocol                        | FreeRADIUS 3.x, SQL module               | User management (managed by FastAPI)         |
| **Rust Engine**      | High-throughput telemetry, flow collection                   | Rust, Actix-web, NetFlow/IPFIX parser    | Business logic, user management              |
| **Go Engine**        | Device automation, config deployment, mass CoA               | Go, SSH/SNMP, goroutines                 | AAA decisions, policy logic                  |
| **Zabbix Stack**     | Monitoring metrics, discovery, alerting                      | Zabbix 7.0, PostgreSQL                   | AAA, user management                         |
| **TaskIQ Workers**   | Background jobs, scheduled tasks                             | Python, RabbitMQ broker, Redis result    | Real-time request handling                   |

### A.3. Data Flow Patterns

```mermaid
flowchart LR
    subgraph "User Access Flow"
        User[User Device] --> AP[AP/NAS]
        AP -->|RADIUS Auth| RADIUS[FreeRADIUS]
        RADIUS -->|SQL Query| PG[(PostgreSQL)]
        RADIUS -->|Accept/Reject| AP
    end

    subgraph "Hotspot Login Flow"
        Portal[Captive Portal] -->|OAuth| FastAPI[FastAPI]
        FastAPI -->|Verify| Google[Google OAuth]
        FastAPI -->|Create Session| PG
        FastAPI -->|MAC Cache| Redis[(Redis)]
        FastAPI -->|Accept Signal| RADIUS
    end

    subgraph "Telemetry Flow"
        Devices[Network Devices] -->|NetFlow UDP| Rust[Rust Engine]
        Rust -->|Aggregated| TS[(TimescaleDB)]
        Rust -->|Events| RMQ[RabbitMQ]
    end

    subgraph "Automation Flow"
        TaskIQ[TaskIQ Worker] -->|Job| RMQ
        Go2[Go Deployer] -->|Pull Job| RMQ
        Go2 -->|SSH/API| Devices
        Go2 -->|Result| Redis
    end
```

### A.4. Communication Matrix

| From     | To      | Protocol  | Port      | Purpose        |
| -------- | ------- | --------- | --------- | -------------- |
| Frontend | Backend | HTTP/REST | 8000      | API calls      |
| Backend  | Rust    | HTTP/gRPC | 8090      | Query flows    |
| Backend  | Go      | RabbitMQ  | 5672      | Job dispatch   |
| Backend  | Redis   | TCP       | 6379      | Cache/session  |
| Rust     | DB      | SQL       | 5432      | Store flows    |
| Go       | Devices | SSH/SNMP  | 22/161    | Config/polling |
| RADIUS   | DB      | SQL       | 5432      | Auth decisions |
| RADIUS   | AP/NAS  | UDP       | 1812/1813 | Auth/Acct      |

---

## B. Implementation Status

### B.1. Status Summary (Updated: 2025-12-11)

| Domain                    | Status          | Completion | Next Priority                  |
| ------------------------- | --------------- | ---------- | ------------------------------ |
| **Foundation & Security** | ✅ Solid        | 90%        | Enable MFA, Prometheus metrics |
| **RADIUS & AAA**          | ✅ Core done    | 70%        | AccessProfile, SessionPolicy   |
| **Billing & Voucher**     | ✅ Working      | 85%        | Reports, payment gateway       |
| **IPAM**                  | ✅ Models ready | 80%        | Overlap detection, allocation  |
| **Policy Engine**         | ✅ Models ready | 75%        | JSON Logic evaluator           |
| **Topology & Assets**     | ⚡ Basic        | 70%        | Enhanced visualization         |
| **Automation**            | ⏳ Partial      | 50%        | Go deployer completion         |
| **Zabbix Integration**    | ⏳ Skeleton     | 30%        | Stabilize API sync             |
| **Rust Engine**           | ⏳ Minimal      | 10%        | NetFlow collector              |
| **Hotspot Platform**      | 🔴 Not started  | 5%         | Models + OAuth                 |
| **Go Services**           | 🔴 Not started  | 0%         | Config deployer                |

### B.2. Backend Implementation Details

#### Models (17 files)

| File                 | Purpose                         | Status  |
| -------------------- | ------------------------------- | ------- |
| `analytics.py`       | Analytics & reporting models    | ✅ Done |
| `audit.py`           | Audit logging models            | ✅ Done |
| `auth_types.py`      | Authentication type definitions | ✅ Done |
| `automation.py`      | Automation workflow models      | ✅ Done |
| `billing.py`         | Billing & voucher models        | ✅ Done |
| `ipam.py`            | IP Address Management models    | ✅ Done |
| `location.py`        | Location/building models        | ✅ Done |
| `password.py`        | Password policy models          | ✅ Done |
| `payment.py`         | Payment transaction models      | ✅ Done |
| `policy.py`          | Policy engine models            | ✅ Done |
| `radius.py`          | RADIUS AAA models (25KB)        | ✅ Core |
| `radius_security.py` | RADIUS security models          | ✅ Done |
| `role.py`            | RBAC role models                | ✅ Done |
| `session.py`         | Session management models       | ✅ Done |
| `topology.py`        | Network topology models         | ✅ Done |
| `user.py`            | User management models          | ✅ Done |

#### API Endpoints (11 files)

| File            | Routes                   | Status     |
| --------------- | ------------------------ | ---------- |
| `analytics.py`  | Usage analytics, reports | ✅ Working |
| `auth.py`       | JWT auth, MFA, login     | ✅ Working |
| `automation.py` | Config automation        | ⏳ Partial |
| `billing.py`    | Voucher, billing         | ✅ Working |
| `login.py`      | Login flows              | ✅ Working |
| `policy.py`     | Policy CRUD              | ✅ Working |
| `radius.py`     | RADIUS/NAS management    | ✅ Working |
| `roles.py`      | Role management          | ✅ Working |
| `topology.py`   | Topology visualization   | ✅ Working |
| `users.py`      | User CRUD                | ✅ Working |

#### Services (23 files)

| Service                       | Purpose                   | Status      |
| ----------------------------- | ------------------------- | ----------- |
| `analytics_service.py`        | Analytics queries         | ✅ Done     |
| `auth_enhanced_service.py`    | Enhanced auth (16KB)      | ✅ Done     |
| `automation_service.py`       | Automation logic          | ⏳ Partial  |
| `billing_service.py`          | Billing operations        | ✅ Done     |
| `endpoint_service.py`         | Endpoint management       | ✅ Done     |
| `ipam_service.py`             | IPAM operations           | ⏳ Basic    |
| `location_service.py`         | Location logic            | ✅ Done     |
| `nas_service.py`              | NAS management            | ✅ Done     |
| `password_service.py`         | Password handling (14KB)  | ✅ Done     |
| `policy_service.py`           | Policy evaluation         | ⏳ Basic    |
| `radius_coa_service.py`       | CoA operations            | ✅ Done     |
| `radius_dimension_service.py` | RADIUS dimensions (14KB)  | ✅ Done     |
| `radius_log_service.py`       | RADIUS logging            | ✅ Done     |
| `radius_service.py`           | Core RADIUS ops (20KB)    | ✅ Done     |
| `role_service.py`             | Role operations           | ✅ Done     |
| `session_service.py`          | Session management (12KB) | ✅ Done     |
| `topology_service.py`         | Topology logic            | ✅ Done     |
| `topology_visual_service.py`  | Topology visualization    | ✅ Done     |
| `user_service.py`             | User operations           | ✅ Done     |
| `zabbix_service.py`           | Zabbix integration        | ⏳ Skeleton |

### B.3. Infrastructure Status

#### Docker Services (docker-compose.dev.yml)

| Service            | Image/Build             | Port          | Status      |
| ------------------ | ----------------------- | ------------- | ----------- |
| `db`               | TimescaleDB             | 5432          | ✅ Running  |
| `redis`            | Redis 8.2-alpine        | 6379          | ✅ Running  |
| `rabbitmq`         | RabbitMQ 4.2-management | 5672, 15672   | ✅ Running  |
| `zabbix-db`        | PostgreSQL 17-alpine    | -             | ✅ Optional |
| `zabbix-server`    | Zabbix Server 7.0       | 10051         | ✅ Optional |
| `zabbix-web`       | Zabbix Web Nginx        | 8081          | ✅ Optional |
| `radius`           | Custom FreeRADIUS       | 1812/1813 UDP | ✅ Running  |
| `go_engine`        | Go 1.24                 | 8091          | ✅ Running  |
| `frontend`         | Next.js                 | 3000          | ✅ Running  |
| `backend`          | FastAPI                 | 8000          | ✅ Running  |
| `taskiq_worker`    | FastAPI                 | -             | ✅ Running  |
| `taskiq_scheduler` | FastAPI                 | -             | ✅ Running  |

---

## C. Database Schema

### C.1. Architecture Decisions

**Why SQLModel?**

- Unifies SQLAlchemy (ORM) and Pydantic (Validation)
- Single class defines both Table and API schema
- Native async support with asyncpg driver

**Database: TimescaleDB**

- PostgreSQL with time-series extension
- Hypertables for RadAcct, flow data, metrics
- Compression & retention policies

### C.2. Core Entity Relationship Diagram

```mermaid
erDiagram
    %% Core Users & Auth
    User ||--o{ Role : "assigned"
    User {
        uuid id PK
        string username
        string password_hash
        string full_name
        string email
        string phone_number
        boolean is_active
        datetime created_at
    }

    Role {
        uuid id PK
        string name "admin, operator, user"
        json permissions
    }

    %% Network & Topology
    Router ||--o{ NAS : "manages"
    Router {
        uuid id PK
        string hostname
        inet ip_address
        string vendor "Mikrotik, Cisco"
        string location
    }

    NAS {
        uuid id PK
        inet ip_address
        string secret
        string nas_identifier
        string shortname
    }

    %% IP Address Management
    Pool ||--o{ IPAddress : "contains"
    Pool {
        uuid id PK
        string name
        cidr network
    }

    IPAddress {
        uuid id PK
        inet ip_address
        string status "available, leased, reserved"
        uuid user_id FK
    }

    %% RADIUS / AAA
    User ||--o{ RadiusCheck : "has attributes"
    User ||--o{ RadiusReply : "gets attributes"

    RadiusCheck {
        uuid id PK
        uuid user_id FK
        string attribute
        string op
        string value
    }

    RadiusReply {
        uuid id PK
        uuid user_id FK
        string attribute
        string op
        string value
    }

    NAS ||--o{ RadiusAccounting : "logs usage"
    RadiusAccounting {
        uuid id PK
        uuid user_id FK
        uuid nas_id FK
        datetime acct_start_time
        datetime acct_stop_time
        bigint acct_input_octets
        bigint acct_output_octets
        string acct_terminate_cause
        string framed_ip_address
    }

    %% Billing & Plans
    Plan ||--o{ User : "subscribed to"
    Plan {
        uuid id PK
        string name
        decimal price
        integer speed_limit_up
        integer speed_limit_down
        integer duration_days
    }

    Invoice ||--o{ Transaction : "paid by"
    User ||--o{ Invoice : "receives"

    Invoice {
        uuid id PK
        uuid user_id FK
        decimal amount
        string status "paid, pending, overdue"
        datetime due_date
    }
```

### C.3. Index Strategy

| Table            | Column          | Index Type | Reason                |
| ---------------- | --------------- | ---------- | --------------------- |
| `accounting_log` | `acctsessionid` | Hash       | O(1) duplicate checks |
| `accounting_log` | `acctstarttime` | B-Tree     | Range queries         |
| `users`          | `username`      | Unique     | Login lookups         |
| `radcheck`       | `username`      | B-Tree     | RADIUS auth           |
| `nas`            | `ip_address`    | Unique     | NAS identification    |

### C.4. Future Models (Phase 5 - Hotspot)

```python
# AccessUser - Hotspot user identity
class AccessUser:
    email: str
    google_sub: str | None
    group_key: str  # GROUP_STUDENT, GROUP_STAFF, GROUP_GUEST

# AccessDevice - User device registry
class AccessDevice:
    mac_address: str
    device_name: str
    fingerprint: str

# AccessSession - Network session tracking
class AccessSession:
    user_id: int
    device_id: int
    nas_id: int
    started_at: datetime

# EmailDomainPolicy - Email → Group mapping
class EmailDomainPolicy:
    domain_pattern: str  # e.g., "student.politala.ac.id"
    group_key: str       # GROUP_STUDENT
    radius_profile_id: int
    mac_cache_days: int = 7
```

---

## D. Implementation Roadmap

### D.1. Phase Overview

```mermaid
gantt
    title CNIAP Implementation Timeline
    dateFormat YYYY-MM-DD

    section Phase 0
    Docker Verification    :done, p0a, 2025-12-09, 2d
    Dependency Update      :done, p0b, 2025-12-10, 1d

    section Phase 1
    TaskIQ Redis Backend   :active, p1a, 2025-12-11, 2d
    Access Models          :p1b, after p1a, 3d
    Email Domain Policy    :p1c, after p1b, 2d
    API Endpoints          :p1d, after p1c, 3d
    Testing                :p1e, after p1d, 2d

    section Phase 2
    Google OAuth           :p2a, after p1e, 3d
    Portal API             :p2b, after p2a, 4d
    MAC Cache              :p2c, after p2b, 3d
    FreeRADIUS Integration :p2d, after p2c, 4d
    Testing                :p2e, after p2d, 3d

    section Phase 3
    IPAM Enhancement       :p3a, after p2e, 5d
    Config Templates       :p3b, after p3a, 5d
    Go Deployer            :p3c, after p3b, 5d

    section Phase 4
    NPM Features           :p4a, after p3c, 7d
    Zabbix Integration     :p4b, after p4a, 7d

    section Phase 5
    Rust Collector         :p5a, after p4b, 10d
    Analytics              :p5b, after p5a, 7d
```

### D.2. Phase Details

#### Phase 0: Docker & Hardening ✅ (Completed)

| Task                   | Status  |
| ---------------------- | ------- |
| Poetry lock & install  | ✅ Done |
| Docker health checks   | ✅ Done |
| All containers healthy | ✅ Done |
| Backend API responding | ✅ Done |

#### Phase 1: AAA Core (Current)

| Task                 | Priority | Status         |
| -------------------- | -------- | -------------- |
| TaskIQ Redis Backend | HIGH     | ⏳ In Progress |
| AccessProfile model  | HIGH     | [ ]            |
| SessionPolicy model  | HIGH     | [ ]            |
| BillingProfile model | HIGH     | [ ]            |
| Email Domain Policy  | HIGH     | [ ]            |
| API endpoints        | MEDIUM   | [ ]            |

#### Phase 2: Hotspot Platform

| Task                     | Priority | Status |
| ------------------------ | -------- | ------ |
| Google OAuth integration | HIGH     | [ ]    |
| Captive Portal API       | HIGH     | [ ]    |
| MAC Cache (Redis)        | HIGH     | [ ]    |
| FreeRADIUS integration   | HIGH     | [ ]    |

#### Phase 3: IPAM + Config

| Task                         | Priority | Status |
| ---------------------------- | -------- | ------ |
| Subnet overlap detection     | HIGH     | [ ]    |
| IP allocation service        | HIGH     | [ ]    |
| Config templates (3 vendors) | HIGH     | [ ]    |
| Go config deployer           | HIGH     | [ ]    |

#### Phase 4: Monitoring & NPM

| Task                     | Priority | Status |
| ------------------------ | -------- | ------ |
| Zabbix API stabilization | HIGH     | [ ]    |
| Host/trigger sync        | HIGH     | [ ]    |
| Campus Health Dashboard  | HIGH     | [ ]    |
| Top-N reports            | MEDIUM   | [ ]    |

#### Phase 5: NetFlow & Analytics

| Task                      | Priority | Status |
| ------------------------- | -------- | ------ |
| Rust NetFlow v5/v9 parser | HIGH     | [ ]    |
| IPFIX parser              | HIGH     | [ ]    |
| TimescaleDB hypertable    | HIGH     | [ ]    |
| Top Talkers endpoint      | MEDIUM   | [ ]    |
| Anomaly detection         | LOW      | [ ]    |

### D.3. Files to Create (Upcoming)

| File                            | Purpose                                 | Phase |
| ------------------------------- | --------------------------------------- | ----- |
| `models/access.py`              | AccessUser, AccessDevice, AccessSession | 1     |
| `models/email_policy.py`        | Email domain mapping                    | 1     |
| `schemas/access.py`             | Access-related schemas                  | 1     |
| `services/access_service.py`    | Hotspot business logic                  | 2     |
| `services/mac_cache_service.py` | MAC cache operations                    | 2     |
| `api/v1/endpoints/access.py`    | Access API                              | 2     |
| `api/v1/endpoints/portal.py`    | Portal API                              | 2     |
| `integrations/google_oauth.py`  | OAuth client                            | 2     |

---

## E. Technical Stack

### E.1. Core Dependencies (pyproject.toml)

#### Web Framework

| Package  | Version  | Purpose       |
| -------- | -------- | ------------- |
| FastAPI  | ^0.124.0 | API framework |
| Uvicorn  | ^0.38.0  | ASGI server   |
| Pydantic | ^2.12.5  | Validation    |

#### Database

| Package  | Version | Purpose          |
| -------- | ------- | ---------------- |
| SQLModel | ^0.0.27 | ORM + Pydantic   |
| asyncpg  | ^0.31.0 | Async PostgreSQL |
| Alembic  | ^1.17.2 | Migrations       |

#### Security

| Package         | Version | Purpose          |
| --------------- | ------- | ---------------- |
| PyJWT           | 2.10.1  | JWT tokens       |
| passlib[argon2] | 1.7.4   | Password hashing |
| argon2-cffi     | ^25.1.0 | Argon2id support |

#### Cache & Queue

| Package         | Version | Purpose              |
| --------------- | ------- | -------------------- |
| redis           | 7.0.1   | Cache/session store  |
| taskiq          | ^0.12.0 | Task queue           |
| taskiq-aio-pika | ^0.5.0  | RabbitMQ broker      |
| taskiq-redis    | ^1.2.0  | Redis result backend |

#### Network Telemetry

| Package | Version | Purpose            |
| ------- | ------- | ------------------ |
| pysnmp  | ^7.1.22 | SNMP polling       |
| pyrad   | ^2.4    | RADIUS packets     |
| napalm  | ^5.1.0  | Network automation |

#### Observability

| Package                           | Version | Purpose            |
| --------------------------------- | ------- | ------------------ |
| structlog                         | 25.5.0  | Structured logging |
| prometheus-fastapi-instrumentator | ^7.1.0  | Metrics            |
| fastapi-limiter                   | ^0.1.6  | Rate limiting      |

### E.2. Development Tools

| Tool      | Version  | Purpose        |
| --------- | -------- | -------------- |
| black     | ^25.11.0 | Code formatter |
| ruff      | ^0.14.8  | Fast linter    |
| mypy      | ^1.19.0  | Type checker   |
| pytest    | ^9.0.2   | Testing        |
| bandit    | ^1.9.2   | Security SAST  |
| pip-audit | ^2.10.0  | Dependency SCA |

### E.3. Frontend Stack

| Technology   | Version | Purpose    |
| ------------ | ------- | ---------- |
| Next.js      | 16      | Framework  |
| React        | 19      | UI Library |
| Tailwind CSS | 4       | Styling    |
| Recharts     | Latest  | Charts     |

---

## F. Security Architecture

### F.1. Zero Trust Principles

```
┌─────────────────────────────────────────────────────────────┐
│                    ZERO TRUST LAYERS                        │
├─────────────────────────────────────────────────────────────┤
│  1. VERIFY EXPLICITLY                                       │
│     • JWT token on every request                            │
│     • MFA for privileged roles                              │
│     • Device fingerprinting                                 │
├─────────────────────────────────────────────────────────────┤
│  2. LEAST PRIVILEGE ACCESS                                  │
│     • RBAC with granular permissions                        │
│     • Resource-level authorization                          │
│     • Time-based access policies                            │
├─────────────────────────────────────────────────────────────┤
│  3. ASSUME BREACH                                           │
│     • Audit logging (all actions)                           │
│     • Rate limiting (abuse prevention)                      │
│     • Encryption at rest & in transit                       │
└─────────────────────────────────────────────────────────────┘
```

### F.2. OWASP Top 10 Mitigation

| OWASP | Risk                      | Mitigation                                     |
| ----- | ------------------------- | ---------------------------------------------- |
| A01   | Broken Access Control     | RBAC, resource-level auth, audit log           |
| A02   | Cryptographic Failures    | TLS 1.3, bcrypt/Argon2, encrypted columns      |
| A03   | Injection                 | Pydantic validation, SQLAlchemy ORM, no eval() |
| A04   | Insecure Design           | Threat modeling, security reviews              |
| A05   | Security Misconfiguration | Docker hardening, env validation               |
| A06   | Vulnerable Components     | pip-audit, Dependabot, regular updates         |
| A07   | Auth Failures             | JWT rotation, MFA, account lockout             |
| A08   | Software Integrity        | Signed commits, SBOM, CI/CD security           |
| A09   | Logging Failures          | Structured logging, SIEM-ready                 |
| A10   | SSRF                      | URL validation, allowlisting                   |

### F.3. Security Headers

```python
# Implemented in FastAPI middleware
{
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "X-XSS-Protection": "1; mode=block",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Content-Security-Policy": "default-src 'self'",
    "Referrer-Policy": "strict-origin-when-cross-origin"
}
```

### F.4. Rate Limiting Configuration

| Endpoint                  | Limit | Window   |
| ------------------------- | ----- | -------- |
| `/api/v1/auth/login`      | 5     | 1 minute |
| `/api/v1/auth/register`   | 3     | 1 hour   |
| `/api/v1/access/portal/*` | 10    | 1 minute |
| General API               | 100   | 1 minute |

---

## G. Development Commands

### G.1. Docker Operations

```bash
# Start all services
make dev

# Check container health
make status

# View logs
make logs-backend
make logs-db
make logs-redis
make logs-rabbit

# Shell access
make shell          # Backend container
make db-shell       # PostgreSQL shell
make redis-cli      # Redis CLI
```

### G.2. Backend Development

```bash
# Install dependencies
cd backend && poetry install

# Run linters
make lint           # Ruff + Bandit

# Run tests
make test

# Database migrations
make migrate-new m="description"
make migrate

# API docs
open http://localhost:8000/docs
```

### G.3. Frontend Development

```bash
# Start dev server
cd frontend && pnpm dev

# Build for production
pnpm run build

# Lint & format
pnpm run lint
```

### G.4. Quick Health Check

```bash
# API health
curl http://localhost:8000/health

# Redis ping
redis-cli -a $REDIS_PASSWORD ping

# RabbitMQ status
curl -u ${API_USER}:${API_PASSWORD} http://localhost:15672/api/healthchecks/node
```

---

## H. Design Decisions (Confirmed)

### H.1. Google OAuth Configuration

| Setting         | Value                                             |
| --------------- | ------------------------------------------------- |
| Project         | `politala-campus-nms-auth`                        |
| Client Type     | OAuth 2.0 Web Application                         |
| Callback (prod) | `https://nms.politala.ac.id/auth/google/callback` |
| Callback (dev)  | `https://nms.dev.local/auth/google/callback`      |

### H.2. Email Domain → Group Mapping

| Domain Pattern             | Group Key       | RADIUS Profile  |
| -------------------------- | --------------- | --------------- |
| `*@student.politala.ac.id` | `GROUP_STUDENT` | 10Mbps, VLAN 20 |
| `*@staff.politala.ac.id`   | `GROUP_STAFF`   | 50Mbps, VLAN 10 |
| `*@politala.ac.id`         | `GROUP_STAFF`   | 50Mbps, VLAN 10 |
| `*@gmail.com`              | `GROUP_GUEST`   | 5Mbps, VLAN 30  |
| `*@*` (default)            | `GROUP_GUEST`   | 5Mbps, VLAN 30  |

### H.3. MAC Cache Duration

| Group   | Cache TTL | Rationale                    |
| ------- | --------- | ---------------------------- |
| STUDENT | 7 days    | Balance comfort vs security  |
| STAFF   | 30 days   | Stable devices               |
| GUEST   | 1 day     | Strict access, prevent abuse |

**Redis Key Pattern:** `hotspot:mac:{mac_addr}` → `{user_id, device_id, group_key, expires_at}`

---

## I. Better Comments Convention

```python
# !! BLOCKER - Critical, blocks deployment
# !  HIGH - Important warning
# WARN Non-blocking warning
# INFO Informational
# ? Question/clarification

# TODO Work to do
# FIXME Bug to fix
# HACK Temporary workaround
# NOTE Important note
# XXX Dangerous code
# DEBT Technical debt

# [SECURITY] Security note
# [RISK] Risk concern
# [ZERO-TRUST] Zero Trust principle
# [AUDIT] Audit requirement
# [PERF] Performance note
# [PII] Personal data
# [ASVS x.x.x] OWASP ASVS ref
# [OWASP xxx] OWASP Top 10 ref
```

---

## J. Success Metrics

### J.1. Technical Metrics

| Metric             | Target  |
| ------------------ | ------- |
| Uptime             | 99.9%   |
| API Response (p95) | < 200ms |
| Dashboard Load     | < 1s    |
| Concurrent Users   | 10,000+ |
| Managed Devices    | 1,000+  |

### J.2. Business Metrics

| Metric                        | Target     |
| ----------------------------- | ---------- |
| Self-service adoption         | 80%        |
| Manual config reduction       | 70%        |
| Incident response improvement | 50% faster |
| IT staff workload reduction   | 30%        |

---

## K. Quick Links

| Document              | Location                                                                                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Main README           | [README.md](file:///home/shin/deploy/campus-nms/README.md)                                                                                                |
| Backend README        | [backend/README_BACKEND.md](file:///home/shin/deploy/campus-nms/backend/README_BACKEND.md)                                                                |
| Architecture          | [docs/ARCHITECTURE.md](file:///home/shin/deploy/campus-nms/docs/ARCHITECTURE.md)                                                                          |
| Environment Setup     | [docs/ENVIRONMENT-SETUP-GUIDE.md](file:///home/shin/deploy/campus-nms/docs/ENVIRONMENT-SETUP-GUIDE.md)                                                    |
| Security Upgrade      | [docs/CORE-BACKEND-SECURITY-UPGRADE.md](file:///home/shin/deploy/campus-nms/docs/CORE-BACKEND-SECURITY-UPGRADE.md)                                        |
| Master Blueprint      | [CNIAP-Master-Blueprint.md](file:///home/shin/deploy/campus-nms/obsidian/02-Architecture/CNIAP-Master-Blueprint.md)                                   |
| Implementation Status | [CNIAP-Implementation-Status-2025-12-09.md](file:///home/shin/deploy/campus-nms/obsidian/02-Architecture/CNIAP-Implementation-Status-2025-12-09.md)   |
| Roadmap               | [CNIAP-Implementation-Roadmap-v3.md](file:///home/shin/deploy/campus-nms/obsidian/02-Architecture/CNIAP-Implementation-Roadmap-v3.md)                 |
| Database Schema       | [Database_Schema.md](file:///home/shin/deploy/campus-nms/obsidian/02-Architecture/Database_Schema.md)                                                 |
| Role Separation       | [CNIAP-Architecture-Role-Separation-v2.1.md](file:///home/shin/deploy/campus-nms/obsidian/02-Architecture/CNIAP-Architecture-Role-Separation-v2.1.md) |
| Hotspot Spec          | [Hotspot-Complete-Specification.md](file:///home/shin/deploy/campus-nms/obsidian/05-Network/Hotspot-Complete-Specification.md)     |

---

_Document Version: 3.0_
_Last Updated: 2025-12-11_
_Owner: CNIAP Development Team_
_Status: Active Development - Phase 1 AAA Core_
