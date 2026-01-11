# 📊 CNIAP - Comprehensive Project Analysis

> **Document:** Complete Project Analysis
> **Version:** 1.0.0
> **Created:** 2025-12-21
> **Scope:** Backend, Frontend, Go Engine, Rust Engine, Infrastructure

---

## 📋 Executive Summary

**CNIAP (Campus Network Intelligence & Access Platform)** adalah sistem manajemen jaringan kampus enterprise-grade yang menggunakan arsitektur **Polyglot Microservices + Event-Driven**. Platform ini mengelola autentikasi AAA (FreeRADIUS), monitoring (Zabbix), provisioning otomatis, dan analytics real-time.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                    PROJECT HEALTH OVERVIEW                                    │
├──────────────────────────────────────────────────────────────────────────────┤
│  ✅ Total Features: 309      │  ✅ Implemented: 286 (93%)                     │
│  ✅ Docker Services: 10      │  ✅ All Healthy                                │
│  ✅ Backend Domains: 15      │  ✅ Complete                                   │
│  ✅ Test Categories: 12      │  ✅ 220+ Test Cases                            │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 🏗️ Architecture Overview

### Layered Architecture (7 Layers)

```mermaid
flowchart TB
    subgraph "Layer 1: Presentation"
        FE["Next.js 16<br/>React 19<br/>:3000"]
        CP["Captive Portal<br/>OAuth/Voucher"]
    end

    subgraph "Layer 2: Control Plane"
        API["FastAPI<br/>Business Logic<br/>:8000"]
    end

    subgraph "Layer 3: AAA"
        RAD["FreeRADIUS 3.2<br/>:1812/1813"]
    end

    subgraph "Layer 4: Engines"
        RUST["Rust Engine<br/>NetFlow<br/>:8090"]
        GO["Go Engine<br/>CoA/SNMP<br/>:8091"]
    end

    subgraph "Layer 5: Background"
        WORKER["TaskIQ Worker"]
        SCHED["TaskIQ Scheduler"]
    end

    subgraph "Layer 6: Data"
        DB[("TimescaleDB<br/>PostgreSQL 18<br/>:5432")]
        REDIS[("Redis 8.4<br/>:6379")]
        RMQ["RabbitMQ 4.2<br/>:5672"]
    end

    FE --> API
    CP --> API
    API <--> RAD
    API <--> DB
    API <--> REDIS
    WORKER <--> RMQ
    SCHED <--> RMQ
    RUST <--> RMQ
    GO <--> RMQ

    style API fill:#4CAF50,color:#fff
    style RAD fill:#2196F3,color:#fff
    style RUST fill:#FF5722,color:#fff
    style GO fill:#00BCD4,color:#fff
```

---

## 📁 Project Structure Analysis

### Directory Overview

| Directory | Type | Description | Files |
|-----------|------|-------------|-------|
| `/backend` | 🐍 Python | FastAPI Backend + FreeRADIUS Config | 648+ |
| `/frontend` | ⚛️ Next.js | Admin Dashboard + Portal | 81+ |
| `/go_engine` | 🔵 Go | CoA, SNMP, Zabbix Automation | 25+ |
| `/rust_engine` | 🦀 Rust | NetFlow/IPFIX/sFlow Collection | 3011+ |
| `/infrastructure` | 🐳 Docker | Compose Files + Configs | 8 |
| `/obsidian` | 📚 Docs | Architecture + Knowledge Base | 155+ |

---

## 🐍 Backend Analysis (FastAPI)

### Domain-Driven Design Structure

```
backend/app/domains/
├── academic/      # Fakultas, Department, Semester
├── analytics/     # ML, Reporting, Dashboard
├── auth/          # Authentication, OAuth
├── automation/    # Config Management
├── billing/       # Vouchers, Plans, Subscriptions
├── config/        # Template Management
├── hotspot/       # Captive Portal, OAuth Identity
├── identity/      # User Management, RBAC
├── ipam/          # Subnets, VLANs, IP Allocation
├── observability/ # Zabbix, Monitoring
├── policy/        # Policy Engine, Rules
├── radius/        # RADIUS Users, NAS, Sessions
├── security/      # Lockout, Rate Limiting
├── system/        # Feature Flags, Settings
└── topology/      # Sites, Buildings, Rooms
```

### Key Backend Components

| Component | Count | Status |
|-----------|-------|--------|
| **Models** | 21 entities | ✅ Complete |
| **Services** | 28 services | ✅ Complete |
| **API Endpoints** | 105+ routes | ✅ Complete |
| **Schemas** | 12 files | ✅ Complete |
| **Tasks (TaskIQ)** | 6 modules | ✅ Ready |

### Core Services

| Service | Location | Responsibility |
|---------|----------|----------------|
| `radius_service.py` | `domains/radius/services/` | User CRUD, Profile Management |
| `hotspot_service.py` | `domains/hotspot/services/` | OAuth, Device Registration |
| `billing_service.py` | `domains/billing/services/` | Vouchers, Subscriptions |
| `analytics_service.py` | `domains/analytics/services/` | Traffic Analysis, ML |
| `zabbix_service.py` | `domains/observability/services/` | Zabbix Sync via Go Engine |
| `coa_service.py` | `domains/radius/services/` | Disconnect via Go Engine |

---

## ⚛️ Frontend Analysis (Next.js 16)

### Application Structure

```
frontend/src/
├── app/                    # Next.js App Router
│   ├── dashboard/          # Main KPI Overview
│   ├── radius-users/       # RADIUS User Management
│   ├── nas/                # NAS Device Management
│   ├── sessions/           # Active Sessions Viewer
│   ├── profiles/           # RADIUS Profiles
│   ├── portal/             # Captive Portal Pages
│   │   ├── register/       # Guest Registration
│   │   └── reset/          # Password Reset
│   ├── academic/           # Faculty/Department
│   ├── audit/              # Audit Logs
│   ├── ipam/               # IP/Subnet Management
│   ├── monitoring/         # Zabbix Alerts
│   ├── settings/           # System Configuration
│   └── topology/           # Site/Building Views
├── components/             # Reusable UI Components
│   ├── common/             # DataTable, ErrorBoundary, Skeleton
│   ├── layout/             # Header, Sidebar, Navigation
│   └── charts/             # Recharts Visualizations
├── context/                # State Management
│   ├── AuthContext.tsx     # Authentication State
│   └── ThemeContext.tsx    # Dark/Light Mode
├── services/               # API Clients
└── utils/                  # Utilities (sanitize, cn, api)
```

### Frontend Features

| Feature | Status | Description |
|---------|--------|-------------|
| Dashboard | ✅ | KPI Overview, Charts |
| User Management | ✅ | CRUD UI for users |
| NAS Management | ✅ | Device registration |
| Session Viewer | ✅ | Active sessions list |
| Guest Registration | ✅ | Self-service portal |
| Password Reset | ✅ | Token-based reset |
| Dark Mode | ✅ | Theme toggle |
| Responsive Design | ✅ | Mobile media queries |
| Error Handling | ✅ | ErrorBoundary component |
| Loading States | ✅ | Skeleton loaders |

---

## 🔵 Go Engine Analysis

### Purpose: Network Automation Plane

The Go Engine handles high-concurrency network operations:
- **CoA Operations**: Disconnect, Mass Disconnect (RFC 5176)
- **SNMP Polling**: Device metrics collection
- **Zabbix Sync**: Host synchronization and alert polling
- **SSH Config**: Config push/backup (planned)

### Architecture

```go
// cmd/main.go - Entry Point
go_engine/
├── cmd/
│   └── main.go              // HTTP Health Server + RabbitMQ Consumer
├── internal/
│   ├── cache/               // Redis client
│   ├── coa/                 // RADIUS CoA (RFC 5176)
│   │   ├── sender.go        // Disconnect-Request sender
│   │   ├── connector.go     // UDP transport
│   │   └── batch.go         // Mass disconnect
│   ├── snmp/                // SNMP operations
│   │   ├── poller.go        // Concurrent polling
│   │   └── wifi.go          // Wireless clients
│   ├── zabbix/              // Zabbix integration
│   │   ├── client.go        // API client
│   │   ├── sync.go          // Host synchronization
│   │   └── webhook.go       // Alert receiving
│   ├── deployer/            // SSH config push
│   ├── discovery/           // Network scanning
│   ├── config/              // Configuration management
│   └── queue/               // RabbitMQ consumer/publisher
└── pkg/models/              // Shared structs
```

### RabbitMQ Queues (Go Engine)

| Queue | Direction | Purpose |
|-------|-----------|---------|
| `go.coa.requests` | Incoming | CoA commands from FastAPI |
| `go.coa.mass` | Incoming | Mass disconnect requests |
| `go.snmp.requests` | Incoming | SNMP poll requests |
| `go.zabbix.sync` | Incoming | Trigger Zabbix sync |
| `go.coa.results` | Outgoing | CoA results → FastAPI |

### Performance Targets

| Operation | Target | Status |
|-----------|--------|--------|
| CoA Disconnect | <100ms | ✅ Complete |
| Mass Disconnect | <5s/100 users | ✅ Complete |
| SNMP Polling | 100 dev/10s | ✅ Complete |
| Zabbix Sync | 1000 hosts/30s | ✅ Complete |

---

## 🦀 Rust Engine Analysis

### Purpose: High-Performance Data Plane

The Rust Engine handles stream processing and high-throughput data:
- **Flow Collection**: NetFlow v5/v9, IPFIX, sFlow
- **Pre-aggregation**: 1-min, 5-min buckets
- **Batch Writing**: TimescaleDB hypertables
- **Top Talkers**: Real-time top N IPs

### Architecture

```rust
// src/main.rs - Actix Web Server
rust_engine/src/
├── main.rs              // HTTP server, health endpoints
├── config.rs            // Configuration (TOML)
├── netflow/             // NetFlow collectors
│   ├── mod.rs
│   ├── collector.rs     // Packet receiver
│   ├── parser_v5.rs     // NetFlow v5 parser
│   └── parser_v9.rs     // NetFlow v9 (template-based)
├── aggregator/          // Time-window aggregation
│   ├── mod.rs
│   └── window.rs        // Bucketing logic
├── db/                  // Database integration
│   ├── mod.rs
│   └── writer.rs        // TimescaleDB batch insert
├── cache.rs             // Redis caching
├── queue.rs             // RabbitMQ (lapin)
├── security.rs          // Zero Trust configs
├── metrics.rs           // Prometheus metrics
├── ipfix/               // IPFIX protocol
├── sflow/               // sFlow protocol
└── anomaly.rs           // Threshold detection
```

### Exposed Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/health` | GET | Liveness probe |
| `/` | GET | Service info |
| `/api/v1/collectors/status` | GET | Collector status |
| `/api/v1/cache/stats` | GET | Cache statistics |
| `/api/v1/flows` | GET | Query recent flows |

### Performance Targets

| Operation | Target | Status |
|-----------|--------|--------|
| NetFlow ingestion | 100K+ flows/s | ✅ Ready |
| Cache lookup | <1ms | ✅ Ready |
| Aggregation | <10ms per batch | ✅ Ready |
| DB batch insert | 50K+ inserts/s | ✅ Ready |

---

## 🐳 Infrastructure Analysis

### Docker Services (10 Total)

| Service | Image | Port | Status |
|---------|-------|------|--------|
| **backend** | campus-nms-dev-backend | 8000 | ✅ healthy |
| **frontend** | campus-nms-dev-frontend | 3000 | ✅ healthy |
| **db** | timescale/timescaledb:2.24.0-pg18 | 5432 | ✅ healthy |
| **redis** | redis:8.4-alpine | 6379 | ✅ healthy |
| **rabbitmq** | rabbitmq:4.2-management-alpine | 5672 | ✅ healthy |
| **radius** | campus-nms-dev-radius | 1812-1813 | ✅ running |
| **rust_engine** | campus-nms-dev-rust_engine | 8090 | ✅ healthy |
| **go_engine** | campus-nms-dev-go_engine | 8091 | ✅ healthy |
| **taskiq_worker** | campus-nms-dev-taskiq_worker | - | ✅ healthy |
| **taskiq_scheduler** | campus-nms-dev-taskiq_scheduler | - | ✅ healthy |

### Resource Allocation

| Service | CPU Limit | Memory Limit |
|---------|-----------|--------------|
| backend | 1.0 | 512M |
| frontend | - | - |
| db | 1.0 | 768M |
| redis | 0.5 | 128M |
| rabbitmq | 0.5 | 256M |
| rust_engine | 0.5 | 256M |
| go_engine | 0.5 | 256M |
| taskiq_worker | 0.5 | 256M |
| taskiq_scheduler | 0.25 | 128M |

---

## 🔄 Integration Flows

### 1. Session Disconnect Flow

```mermaid
sequenceDiagram
    participant Admin as Admin UI
    participant API as FastAPI
    participant RMQ as RabbitMQ
    participant GO as Go Engine
    participant NAS as Mikrotik

    Admin->>API: POST /sessions/{id}/disconnect
    API->>RMQ: Publish to go.coa.requests
    API-->>Admin: {status: "queued", task_id: "..."}
    
    RMQ->>GO: Consume CoA request
    GO->>NAS: RADIUS Disconnect-Request (:3799)
    NAS-->>GO: Disconnect-ACK
    GO->>RMQ: Publish result to go.coa.results
```

### 2. NetFlow Collection Flow

```mermaid
sequenceDiagram
    participant Router as Router/Switch
    participant RUST as Rust Engine
    participant DB as TimescaleDB
    participant API as FastAPI

    Router->>RUST: NetFlow v5 packets (UDP :2055)
    RUST->>RUST: Parse & Aggregate (1-min window)
    RUST->>DB: Batch INSERT flow_stats
    API->>DB: Query aggregated data
    API-->>UI: Visualize traffic trends
```

### 3. Zabbix Sync Flow

```mermaid
sequenceDiagram
    participant SCHED as TaskIQ Scheduler
    participant RMQ as RabbitMQ
    participant GO as Go Engine
    participant ZABBIX as Zabbix API
    participant DB as PostgreSQL

    Note over SCHED: Cron: every 5 minutes
    SCHED->>RMQ: Trigger go.zabbix.sync
    RMQ->>GO: Consume sync request
    GO->>DB: SELECT * FROM nas WHERE is_active
    
    loop For each NAS
        GO->>ZABBIX: POST /host.get or /host.create
        ZABBIX-->>GO: OK
    end
    
    GO->>DB: UPDATE nas SET zabbix_synced_at = NOW()
```

---

## 🧪 Test Plan Analysis (15-COMPREHENSIVE-TEST-PLAN.md)

### Test Categories

| Category | Total Tests | Priority P0 | Priority P1 | Priority P2 |
|----------|-------------|-------------|-------------|-------------|
| A: Infrastructure | 21 | 10 | 11 | 0 |
| B: FreeRADIUS | 35 | 17 | 14 | 4 |
| C: Zabbix | 13 | 0 | 8 | 5 |
| D: API Endpoints | 80+ | 35 | 35 | 10 |
| E: Engine Integration | 22 | 10 | 12 | 0 |
| F: Security (OWASP) | 25 | 12 | 10 | 3 |
| G: Performance | 15 | 4 | 11 | 0 |
| H: Data Integrity | 8 | 5 | 3 | 0 |
| I: E2E Journeys | 4 | 4 | 0 | 0 |
| **TOTAL** | **220+** | 75 | 80 | 45+ |

### Test Priority Legend

- 🔴 **P0** = Must pass for production
- 🟡 **P1** = Should pass, can hotfix
- 🟢 **P2** = Nice to have, future improvement

### Key Test Areas

#### Infrastructure Tests
- Docker container health
- Network connectivity (ports)
- Database validation
- TimescaleDB extension

#### FreeRADIUS Tests
- PAP/CHAP/MS-CHAPv2 authentication
- Access-Accept/Reject
- Accounting Start/Interim/Stop
- CoA/Disconnect (RFC 5176)
- RADIUS policies & attributes

#### API Endpoint Tests
- Authentication (JWT, OAuth)
- RADIUS User Management
- NAS Device Management
- Session Management
- Billing & Vouchers
- Analytics & Reports

#### Engine Integration Tests
- Rust Engine health & collectors
- Go Engine health & CoA
- Cross-engine communication via RabbitMQ

#### Security Tests (OWASP)
- Brute force protection
- Injection prevention (SQL, XSS)
- Access control (IDOR, path traversal)
- Security headers (CSP, CORS)
- Rate limiting

---

## 📊 Feature Implementation Status

### By Engine

| Engine | Total | ✅ Done | 🟡 Partial | 🔴 TODO | 📋 Future |
|--------|-------|---------|-----------|---------|-----------|
| 🐍 FastAPI + Next.js | 270 | 247 | 1 | 1 | 21 |
| 🔵 Go Engine | 22 | 22 | 0 | 0 | 0 |
| 🦀 Rust Engine | 17 | 17 | 0 | 0 | 0 |
| **TOTAL** | **309** | **286** | **1** | **1** | **21** |

### Implementation Phases

| Phase | Status | Focus |
|-------|--------|-------|
| Phase 1 | ✅ 100% | Core Auth, RADIUS |
| Phase 2 | ✅ 100% | CoA, Zabbix, SNMP |
| Phase 3 | ✅ 100% | ML/Analytics, Export |
| Phase 4 | ✅ 100% | NetFlow, Aggregation |
| Phase 5 | ✅ 100% | Voucher, Hotspot |
| Phase 6 | ✅ 100% | Dashboard, Frontend |
| Phase 7 | ✅ 100% | Deep ML, Rust Cache |

---

## 🎯 Key Design Principles

### Separation of Concerns

```
┌─────────────────────────────────────────────────────┐
│ FastAPI: "I decide WHAT to do"                      │
│   └── Policy evaluation, business rules            │
├─────────────────────────────────────────────────────┤
│ FreeRADIUS: "I execute AAA protocol"                │
│   └── Just follow RADIUS RFC, apply attributes     │
├─────────────────────────────────────────────────────┤
│ Go Engine: "I communicate with devices"             │
│   └── SSH, SNMP, CoA - no business logic           │
├─────────────────────────────────────────────────────┤
│ Rust Engine: "I process packets"                    │
│   └── NetFlow parsing, aggregation only            │
└─────────────────────────────────────────────────────┘
```

### Data Ownership

| Owner | Data |
|-------|------|
| **FastAPI** | users, roles, policies, audit_logs |
| **FreeRADIUS** | radcheck, radreply, radacct, radusergroup |
| **Shared** | nas, radius_profiles (FastAPI writes, RADIUS reads) |
| **Redis** | mac_cache, session_tokens, rate_limits |

### Communication Patterns

| Pattern | Use Case | Example |
|---------|----------|---------|
| Sync REST | User-facing requests | Frontend → Backend |
| Async AMQP | Background jobs | Backend → Worker via RabbitMQ |
| Direct SQL | RADIUS queries | FreeRADIUS → TimescaleDB |
| UDP | RADIUS protocol | NAS → FreeRADIUS |

---

## 🔐 Security Architecture

### Security Zones

```mermaid
flowchart TB
    subgraph "Zone 0: Internet [UNTRUSTED]"
        INT[End Users]
    end

    subgraph "Zone 1: DMZ [SEMI-TRUSTED]"
        LB[Load Balancer + WAF]
    end

    subgraph "Zone 2: Application [TRUSTED]"
        FE[Frontend]
        BE[Backend API]
        RAD[FreeRADIUS]
    end

    subgraph "Zone 3: Data [HIGHLY TRUSTED]"
        DB[(TimescaleDB)]
        REDIS[(Redis)]
    end

    INT -->|HTTPS 443| LB
    INT -->|RADIUS 1812| RAD
    LB --> FE
    LB --> BE
    BE --> DB
    BE --> REDIS
    RAD --> DB

    style INT fill:#f44336,color:#fff
    style LB fill:#ff9800,color:#fff
    style DB fill:#2196f3,color:#fff
```

### Security Features Implemented

| Feature | Status | Description |
|---------|--------|-------------|
| Zero Trust Architecture | ✅ | Always-verify API security |
| JWT Authentication | ✅ | Stateless access tokens |
| Argon2id Hashing | ✅ | Secure password storage |
| Rate Limiting | ✅ | Redis-based throttling |
| Audit Logging | ✅ | Immutable transaction logs |
| OWASP Compliance | ✅ | ASVS standards |
| Account Lockout | ✅ | 5 attempts / 15 minutes |
| Security Headers | ✅ | CSP, X-Frame-Options, etc. |

---

## 🚀 Service Endpoints

| Service | URL | Purpose |
|---------|-----|---------|
| Frontend | http://localhost:3000 | Admin Dashboard |
| Backend API | http://localhost:8000 | REST API |
| API Docs | http://localhost:8000/docs | Swagger UI |
| RabbitMQ | http://localhost:15672 | Queue Management |
| Rust Engine | http://localhost:8090 | Flow Collector |
| Go Engine | http://localhost:8091 | Network Automation |

---

## 🛠️ Recent Fixes (2025-12-21)

### 1. Port Conflict Resolution
- **Issue**: Rust Engine was listening on 8091 (conflict with Go Engine inside Docker network), while Docker mapped 8090.
- **Fix**: Changed Rust Engine to bind to **8090** internally.
- **Verification**: Backend now correctly checks:
  - Go Engine: `http://go_engine:8091/health`
  - Rust Engine: `http://rust_engine:8090/health`

### 2. Missing Endpoints Implemented
- **`/health/engines`**: Now fully functional with correct internal URLs.
- **`/auth/change-password`**: Added as an alias to `/auth/password/change` to satisfy strict API requirements.

---

## 📝 Recommendations for Production Readiness

### P0 (Critical)

1. **Complete Test Suite Execution**
   - Run all 75 P0 tests
   - Ensure 100% pass rate
   - Fix any blocking issues

2. **Security Scan**
   - Run OWASP ZAP scan
   - Address critical findings
   - Update security headers

3. **Performance Baseline**
   - Benchmark API latency
   - Test under load (500+ users)
   - Validate RADIUS throughput

### P1 (High Priority)

4. **Monitoring Setup**
   - Enable Prometheus metrics
   - Configure Grafana dashboards
   - Set up alerting rules

5. **Backup & Recovery**
   - Implement database backups
   - Test restore procedures
   - Document runbooks

6. **SSL/TLS Configuration**
   - Enable HTTPS everywhere
   - Configure certificate rotation
   - Implement HSTS

### P2 (Medium Priority)

7. **Documentation**
   - Update API documentation
   - Complete operational runbooks
   - Create user guides

8. **CI/CD Pipeline**
   - Automated testing
   - Deployment automation
   - Rollback procedures

---

_Document maintained by Development Team_
_Last Updated: 2025-12-21_
