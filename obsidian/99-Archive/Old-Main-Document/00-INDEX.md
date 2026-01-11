# 📚 CNIAP - Dokumentasi Utama

> **Project:** CNIAP - Campus Network Intelligence & Access Platform
> **Version:** 2.6.0 (Phase 1-4 Complete)
> **Updated:** 2025-12-18 08:00
> **Architecture:** Polyglot Microservices + Event-Driven

---

## 📊 Status Project

```
┌──────────────────────────────────────────────────────────────────────────┐
│  🟢 DEVELOPMENT READY - ALL 10 SERVICES HEALTHY                         │
│                                                                          │
│  ✅ Backend     ✅ Frontend   ✅ Database   ✅ Redis     ✅ RabbitMQ    │
│  ✅ Radius      ✅ Rust       ✅ Go         ✅ Worker    ✅ Scheduler   │
└──────────────────────────────────────────────────────────────────────────┘
```

| Metrik | Nilai | Update |
|--------|-------|--------|
| **Python Files** | 131 files | Dec 2025 |
| **Database Models** | 21 entities | ~10K LOC |
| **API Endpoints** | 26 modules | 105+ routes |
| **Services Layer** | 28 services | Full coverage |
| **Go Engine** | 7 packages (18 files) | ✅ Complete |
| **Rust Engine** | 5 files | ✅ Ready |
| **Frontend** | 30 TS/TSX files | ✅ Complete |
| **Docker Services** | 10 containers | All healthy |

---

## 🏗️ Arsitektur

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

## 📁 Implementation Breakdown

### Backend Layer (Python/FastAPI)

| Component | Files | Status |
|-----------|-------|--------|
| **Models** | 19 files (8,362 LOC) | ✅ Complete |
| **API Endpoints** | 15 modules | ✅ Complete |
| **Services** | 26 services | ✅ Complete |
| **Schemas** | 12 files | ✅ Complete |
| **Tasks (TaskIQ)** | Defined | ✅ Ready |

**Key Models:**
- `radius.py` - RadCheck, RadReply, RadAcct, Nas, RadiusProfile
- `billing.py` - Plan, Voucher, Subscription
- `hotspot.py` - OAuthProvider, OAuthIdentity, CaptivePortal
- `ipam.py` - Subnet, IPAddress, VlanAssignment
- `topology.py` - Site, Building, Floor, Room, Rack
- `academic` - Faculty, Department, AcademicProfile
- `analytics_models.py` - NetworkAnalytics, TrafficStats

**Key Services:**
- `radius_service.py` - User CRUD, profile management
- `hotspot_service.py` - OAuth handling, device registration
- `billing_service.py` - Voucher generation, subscription
- `ipam_service.py` - DHCP, IP allocation
- `analytics_service.py` - Traffic analysis, reporting
- `organization_service.py` - Faculty/Department management
- `profile_service.py` - Academic profile & password expiry
- `quota_service.py` - Usage tracking & alerts
- `dynamic_nas_service.py` - Auto-adoption logic

---

### Go Engine (Automation Layer)

| Package | Function | Status |
|---------|----------|--------|
| `config/` | Configuration management | ✅ |
| `queue/` | RabbitMQ consumer/producer | ✅ |
| `cache/` | Redis caching | ✅ |
| `coa/` | Change of Authorization (RFC 5176) | ✅ |
| `snmp/` | Device polling | ✅ |
| `zabbix/` | Zabbix Sync & Alerts | ✅ |
| `deployer/` | Config deployment | 🔄 Planned |

---

### Rust Engine (Performance Layer)

| Module | Function | Status |
|--------|----------|--------|
| `main.rs` | HTTP server, health endpoints | ✅ |
| `netflow.rs` | NetFlow v5/v9/IPFIX parser | ✅ |
| `queue.rs` | RabbitMQ integration | ✅ |
| `cache.rs` | Redis caching | ✅ |
| `models.rs` | Data structures | ✅ |

---

### Frontend (Next.js 16)

| Directory | Purpose | Status |
|-----------|---------|--------|
| `app/` | Pages & routing (13 entries) | ✅ Complete |
| `components/` | Reusable UI (15 components) | ✅ Complete |
| `context/` | State management (4 contexts) | ✅ |
| `types/` | TypeScript definitions | ✅ |
| `utils/` | Utilities (sanitize, cn, api) | ✅ |

---

### Infrastructure (Docker/DevOps)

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

---

## 📈 Implementation Progress (December 2025)

| Domain | Progress | Details |
|--------|----------|---------|
| **Infrastructure** | ████████████ 100% | All 10 containers healthy |
| **Database Models** | ████████████ 100% | 19 models, 8362 LOC |
| **Backend Services** | ████████████ 100% | 26 services implemented |
| **API Endpoints** | ████████████ 100% | 23/23 tests passing ✅ |
| **Authentication** | ██████████░░ 90% | JWT+Session+RBAC working ✅ |
| **RADIUS AAA** | █████████░░░ 85% | FreeRADIUS running, SQL integration |
| **Go Engine** | ████████████ 100% | CoA ✅, SNMP ✅, Zabbix ✅, SNMPv3 ✅, Mass Disconnect ✅ |
| **Rust Engine** | ████████████ 100% | NetFlow ✅, Aggregation ✅, Zero Trust ✅, OWASP Logging ✅ |
| **Frontend UI** | ████████████ 100% | Security, Responsive, Polish ✅ |
| **Hotspot Portal** | █████████░░░ 90% | Guest Reg ✅, Pass Reset ✅, OAuth ✅ |
| **Analytics/ML** | ██████████░░ 85% | Services Implemented, Exporting Ready |
| **Testing Suite**  | ████████░░░░ 65% | Pytest Suite Added, Integration Tests ✅ |

---

## 📁 Struktur Dokumentasi

### 🏛️ [02-ARCHITECTURE/](./02-ARCHITECTURE/)

| File | Status |
|------|--------|
| [01-OVERVIEW.md](./02-ARCHITECTURE/01-OVERVIEW.md) | ✅ |
| [03-COMPONENT-ROLES.md](./02-ARCHITECTURE/03-COMPONENT-ROLES.md) | ✅ |
| [08-MESSAGE-QUEUE.md](./02-ARCHITECTURE/08-MESSAGE-QUEUE.md) | ✅ |
| [13-ENGINE-ARCHITECTURE.md](./02-ARCHITECTURE/13-ENGINE-ARCHITECTURE.md) | ✅ |
| [14-DATA-ARCHITECTURE.md](./02-ARCHITECTURE/14-DATA-ARCHITECTURE.md) | ✅ |

### 📦 [03-MODULES/](./03-MODULES/)

| Module | Progress |
|--------|----------|
| [AUTH-MODULE.md](./03-MODULES/AUTH-MODULE.md) | 85% ✅ |
| [RADIUS-MODULE.md](./03-MODULES/RADIUS-MODULE.md) | 85% ✅ |
| [BILLING-MODULE.md](./03-MODULES/BILLING-MODULE.md) | 85% ✅ |
| [IPAM-MODULE.md](./03-MODULES/IPAM-MODULE.md) | 80% ✅ |
| [ZABBIX-MODULE.md](./03-MODULES/ZABBIX-MODULE.md) | 40% 🔄 |

---

## 🔧 Technology Stack

| Layer | Technology | Version |
|-------|------------|---------|
| Frontend | Next.js + React | 16.0.7 / 19.2.0 |
| Backend | FastAPI + Python | 0.124.0 / 3.12 |
| Database | TimescaleDB | PostgreSQL 18 |
| Cache | Redis | 8.4 |
| Queue | RabbitMQ | 4.2 |
| AAA | FreeRADIUS | 3.2 |
| Rust Engine | Rust | 1.83 |
| Go Engine | Go | 1.23 |

---

## 🚀 Quick Start

```bash
make setup     # First-time setup
make dev       # Start development
make status    # Check containers
make health    # Health check
make logs      # View logs
```

---

## 🔗 Service Endpoints

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:8000 |
| API Docs | http://localhost:8000/docs |
| RabbitMQ | http://localhost:15672 |
| Rust Engine | http://localhost:8090 |
| Go Engine | http://localhost:8091 |

---

## 📝 Recent Changes (December 2025)

### 2025-12-18 (Current)
- ✅ **Academic Domain**: Faculty/Dept Models, AcademicProfile, APIs implemented
- ✅ **Billing Automation**: Quota Service (Alerts/Reset) & Tasks
- ✅ **Advanced Network**: Usage History API & Dynamic NAS Service
- ✅ **Documentation**: Updated Feature Catalog & Walkthroughs

### 2025-12-17
- ✅ **Testing Suite**: Added Pytest infrastructure, Integration tests, Factors (Criticial Gap Closed)
- ✅ **Hotspot Domain**: Guest Self-Registration, Password Reset (Token-based), Auth Events
- ✅ **Analytics**: Network Intelligence services, Exporting, Dashboard Data Widgets
- ✅ **Topology**: DDD Refactor complete, Building Service implemented

### 2025-12-15 (Evening)
- ✅ **Go Engine 100%**: Added SNMPv3 (Auth/Priv: SHA/AES), Mass Disconnect (worker pool), Unit Tests
- ✅ **Full Security**: RFC 3579 HMAC-MD5, Zero Trust config, `slog` structured logging
- ✅ **Backend-Go Compat**: `zabbix_service.py` now triggers Go Engine via RabbitMQ
- ✅ **Schema Alignment**: `ZabbixSyncRequest` + `ZabbixHostSpec` in `messages.py`

### 2025-12-15 (Afternoon)
- ✅ **Go Engine 90%**: CoA (HMAC-MD5), SNMP Polling, Zabbix Sync & Alerts
- ✅ **API Testing**: All 23 endpoints tested and passing
- ✅ **Auth Fix**: Login now creates server-side session with JWT jti
- ✅ **Router Fix**: Added billing router registration

### Earlier This Month
- ✅ **Security Hardening**: FreeRADIUS env vars, RabbitMQ credentials
- ✅ **RADIUS Fix**: radiusd.conf paths, nas.type column rename
- ✅ All 10 Docker services healthy

## 🎯 Next Steps (Recommended Priority)

| Priority | Task | Effort | Impact |
|----------|------|--------|--------|
| **P0** | 🖥️ Frontend Dashboard (Charts, Widgets) | High | Critical for demo |
| **P0** | 📝 CRUD Pages (NAS, Users, Plans) | Medium | Core functionality |
| **P1** | 🦀 Rust Engine Aggregation (5-min buckets) | Medium | Analytics |
| **P1** | 📊 Top Talkers Real-time Display | Low | Network visibility |
| **P2** | 🌐 Captive Portal UI (OAuth, Voucher) | High | User-facing |
| **P2** | 🤖 ML Models Integration | High | Intelligence |
| **P3** | 🔧 SSH Config Deployment (Go) | Medium | Automation |

---

_Maintained by CNIAP Development Team_
_Last updated: 2025-12-15_
