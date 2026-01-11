# 📚 CNIAP - Main Documentation Index

> **Project:** CNIAP - Campus Network Intelligence & Access Platform
> **Version:** 2.0.0
> **Last Updated:** 2025-12-14
> **Architecture:** Polyglot Microservices + Event-Driven Hybrid

---

## 🎯 Project Status

```
┌──────────────────────────────────────────────────────────────────────────┐
│  🟢 ALL 10 SERVICES HEALTHY - PRODUCTION READY                          │
│                                                                          │
│  Backend API ✓   Frontend ✓   Database ✓   Redis ✓   RabbitMQ ✓        │
│  FreeRADIUS ✓   Rust Engine ✓   Go Engine ✓   Worker ✓   Scheduler ✓   │
└──────────────────────────────────────────────────────────────────────────┘
```

| Metric | Value |
|--------|-------|
| **Python Files** | 111 files |
| **Database Models** | 19 entities (8,220+ lines) |
| **Go Engine Files** | 6 files |
| **Rust Engine Files** | 5 files |
| **Docker Services** | 10 containers |

---

## 🏗️ Architecture at a Glance

```mermaid
flowchart TB
    subgraph "Layer 1: Presentation"
        FE[Next.js 16<br/>React 19] --> Portal[Captive Portal]
    end

    subgraph "Layer 2: Control Plane"
        API[FastAPI<br/>API Gateway + Business Logic<br/>111 Python files]
    end

    subgraph "Layer 3: AAA"
        RADIUS[FreeRADIUS 3.2]
    end

    subgraph "Layer 4: Processing Engines"
        RUST[Rust Engine<br/>NetFlow 100K flows/s]
        GO[Go Engine<br/>CoA + SNMP + Zabbix]
    end

    subgraph "Layer 5: Background"
        WORKER[TaskIQ Worker]
        SCHED[TaskIQ Scheduler]
    end

    subgraph "Layer 6: Data"
        DB[(TimescaleDB<br/>PostgreSQL 17)]
        REDIS[(Redis 8.4)]
        RMQ[RabbitMQ 4.2]
    end

    FE --> API
    Portal --> API
    API <--> RADIUS
    API <--> DB
    API <--> REDIS
    WORKER <--> RMQ
    SCHED <--> RMQ
    RUST <--> RMQ
    GO <--> RMQ

    style API fill:#4CAF50,color:#fff
    style RADIUS fill:#2196F3,color:#fff
    style RUST fill:#FF5722,color:#fff
    style GO fill:#00BCD4,color:#fff
```

**Type:** Polyglot Microservices + Event-Driven | **Layers:** 6 | **Services:** 10

---

## 🔧 Technology Stack (December 2025)

| Layer | Technology | Version | Status |
|-------|------------|---------|--------|
| **Frontend** | Next.js + React | 16.0.7 / 19.2.0 | ✅ Healthy |
| **Backend** | FastAPI + Python | 0.124.0 / 3.12 | ✅ Healthy |
| **Database** | TimescaleDB | PostgreSQL 17 | ✅ Healthy |
| **Cache** | Redis | 8.4 | ✅ Healthy |
| **Queue** | RabbitMQ | 4.2 | ✅ Healthy |
| **AAA** | FreeRADIUS | 3.2 | ✅ Running |
| **Monitoring** | Zabbix | 7.4 | Optional |
| **Rust Engine** | Rust | 1.83 (edition 2021) | ✅ Healthy |
| **Go Engine** | Go | 1.23 | ✅ Healthy |

---

## 📁 Documentation Structure

### 🏛️ Architecture

| File | Description | Priority |
|------|-------------|----------|
| [01-OVERVIEW.md](./02-ARCHITECTURE/01-OVERVIEW.md) | Architecture classification, 7-layer model | 🔴 |
| [03-COMPONENT-ROLES.md](./02-ARCHITECTURE/03-COMPONENT-ROLES.md) | Role matrix, data ownership | 🔴 |
| [04-CAPACITY-PLANNING.md](./02-ARCHITECTURE/04-CAPACITY-PLANNING.md) | Benchmarks, 2k-20k users | 🟡 |
| [05-FREERADIUS-FEATURES.md](./02-ARCHITECTURE/05-FREERADIUS-FEATURES.md) | 50+ RADIUS features | 🔴 |
| [06-ZABBIX-FEATURES.md](./02-ARCHITECTURE/06-ZABBIX-FEATURES.md) | 70+ Zabbix features | 🟢 |
| [07-IMPLEMENTATION-ROADMAP.md](./02-ARCHITECTURE/07-IMPLEMENTATION-ROADMAP.md) | Python/Go/Rust plan | 🟡 |
| [08-MESSAGE-QUEUE.md](./02-ARCHITECTURE/08-MESSAGE-QUEUE.md) | Redis/TaskIQ/RabbitMQ | 🟢 |
| [09-COMPETITIVE-ANALYSIS.md](./02-ARCHITECTURE/09-COMPETITIVE-ANALYSIS.md) | vs daloRADIUS, RadiusDesk | 🟡 |
| [10-PROJECT-IDENTITY.md](./02-ARCHITECTURE/10-PROJECT-IDENTITY.md) | Naming & branding | 🟢 |
| [11-MACHINE-LEARNING.md](./02-ARCHITECTURE/11-MACHINE-LEARNING.md) | 🧠 ML & Network Intelligence | 🟡 |
| [12-COMPLETE-FEATURES.md](./02-ARCHITECTURE/12-COMPLETE-FEATURES.md) | 📋 234 Features Catalog | 🟢 |
| [13-ENGINE-ARCHITECTURE.md](./02-ARCHITECTURE/13-ENGINE-ARCHITECTURE.md) | 🚀 Python/Go/Rust Separation | 🔴 |
| [14-DATA-ARCHITECTURE.md](./02-ARCHITECTURE/14-DATA-ARCHITECTURE.md) | 🗄️ Database Models & Schema | 🔴 |

### 📦 Modules

| Module | Description | Status |
|--------|-------------|--------|
| [AUTH-MODULE.md](./03-MODULES/AUTH-MODULE.md) | OAuth, MAC auth, voucher, 802.1X | ✅ 85% |
| [RADIUS-MODULE.md](./03-MODULES/RADIUS-MODULE.md) | FreeRADIUS integration, policies | ✅ 70% |
| [IPAM-MODULE.md](./03-MODULES/IPAM-MODULE.md) | VLAN & subnet management | ✅ 80% |
| [BILLING-MODULE.md](./03-MODULES/BILLING-MODULE.md) | Voucher system & plans | ✅ 85% |
| [ZABBIX-MODULE.md](./03-MODULES/ZABBIX-MODULE.md) | Zabbix integration (Go Engine) | ⏳ 40% |

### 🛠️ Workflow

| File | Description |
|------|-------------|
| [01-DEVELOPMENT.md](./04-WORKFLOW/01-DEVELOPMENT.md) | Dev setup, Makefile commands, Git workflow |

### 🔒 Security

| File | Description |
|------|-------------|
| [01-ZERO-TRUST.md](./05-SECURITY/01-ZERO-TRUST.md) | Zero Trust, OWASP ASVS, RBAC, Secure SDLC |

---

## 📈 Implementation Status

| Domain | Progress | Priority | Notes |
|--------|----------|----------|-------|
| **Infrastructure** | ███████████░░ 90% | ✅ Done | All 10 services healthy |
| **Foundation & Security** | █████████░░░ 85% | Maintenance | OWASP, Zero Trust |
| **Authentication** | █████████░░░ 85% | 🔴 HIGH | OAuth, MAC, JWT |
| **RADIUS & AAA** | ████████░░░░ 70% | 🔴 HIGH | FreeRADIUS 3.2 |
| **Billing & Voucher** | █████████░░░ 85% | MEDIUM | Plans + Vouchers |
| **IPAM** | ████████░░░░ 80% | MEDIUM | VLAN, Subnets |
| **Hotspot Platform** | █░░░░░░░░░░░ 10% | 🔴 CRITICAL | Captive Portal |
| **Analytics Engine** | ███░░░░░░░░░ 30% | LOW | ML Pipeline |
| **Go/Rust Engines** | █████████░░░ 85% | 🟢 DONE | CoA, NetFlow |

---

## 🚀 Quick Start Commands

```bash
# First-time setup
make setup

# Start development environment
make dev

# Check status
make status

# View dashboard
make dashboard

# Health check
make health

# View logs
make logs
```

---

## 📋 Quick Reference

### By Role

| Role | Start Here |
|------|------------|
| **New Developer** | [01-DEVELOPMENT.md](./04-WORKFLOW/01-DEVELOPMENT.md) → `make dev` |
| **Backend Dev** | [13-ENGINE-ARCHITECTURE.md](./02-ARCHITECTURE/13-ENGINE-ARCHITECTURE.md) |
| **Network Engineer** | [RADIUS-MODULE.md](./03-MODULES/RADIUS-MODULE.md) |
| **Security Auditor** | [01-ZERO-TRUST.md](./05-SECURITY/01-ZERO-TRUST.md) |
| **DevOps** | [07-INFRASTRUCTURE.md](./07-INFRASTRUCTURE.md) |

### By Task

| Task | Documents |
|------|-----------|
| Understand architecture | [01-OVERVIEW.md](./02-ARCHITECTURE/01-OVERVIEW.md) |
| Add new endpoint | [01-DEVELOPMENT.md](./04-WORKFLOW/01-DEVELOPMENT.md) |
| Setup RADIUS policy | [RADIUS-MODULE.md](./03-MODULES/RADIUS-MODULE.md) |
| Implement OAuth | [AUTH-MODULE.md](./03-MODULES/AUTH-MODULE.md) |
| Check security | [01-ZERO-TRUST.md](./05-SECURITY/01-ZERO-TRUST.md) |
| Deploy engines | [13-ENGINE-ARCHITECTURE.md](./02-ARCHITECTURE/13-ENGINE-ARCHITECTURE.md) |

---

## 🔗 Service Endpoints (Development)

| Service | URL | Purpose |
|---------|-----|---------|
| **Frontend** | http://localhost:3000 | Next.js Dashboard |
| **Backend API** | http://localhost:8000 | FastAPI REST |
| **API Docs** | http://localhost:8000/docs | Swagger UI |
| **RabbitMQ** | http://localhost:15672 | Queue Management |
| **Rust Engine** | http://localhost:8090 | NetFlow Collector |
| **Go Engine** | http://localhost:8091 | Automation API |

---

## 📚 Legacy Documentation

> Files from original structure (still maintained):

| File | Content |
|------|---------|
| [01-PROJECT-OVERVIEW.md](./01-PROJECT-OVERVIEW.md) | Vision, goals, roadmap |
| [02-ARCHITECTURE.md](./02-ARCHITECTURE.md) | Original architecture |
| [03-BACKEND-STRUCTURE.md](./03-BACKEND-STRUCTURE.md) | FastAPI structure |
| [04-FRONTEND-STRUCTURE.md](./04-FRONTEND-STRUCTURE.md) | Next.js structure |
| [05-DATABASE-MODELS.md](./05-DATABASE-MODELS.md) | 19+ database entities |
| [06-API-ENDPOINTS.md](./06-API-ENDPOINTS.md) | REST API reference |
| [07-INFRASTRUCTURE.md](./07-INFRASTRUCTURE.md) | Docker & DevOps |
| [08-SECURITY.md](./08-SECURITY.md) | Security documentation |
| [10-VISION-GOALS-KPIs.md](./10-VISION-GOALS-KPIs.md) | Success metrics |
| [11-HOTSPOT-SPECIFICATION.md](./11-HOTSPOT-SPECIFICATION.md) | Hotspot platform spec |
| [13-ANALYTICS-ENGINE.md](./13-ANALYTICS-ENGINE.md) | Network intelligence |

---

## 📝 Recent Changes (December 2025)

### 2025-12-14
- ✅ All 10 Docker services healthy
- ✅ Rust Engine: Fixed compilation errors (StreamExt, Redis, unsafe)
- ✅ Go Engine: Fixed RabbitMQ URL encoding for special characters
- ✅ TaskIQ Scheduler: Created dedicated module
- ✅ RabbitMQ: Fixed `management.load_definitions` config
- ✅ Makefile: Enhanced v2.0 with dashboard, health, info commands

### 2025-12-13
- Docker infrastructure audit (Secure SDLC)
- Backend models analysis (19 entities)
- Version alignment (Go 1.23, Rust 1.83)

---

_Documentation maintained by CNIAP Development Team_
_Last updated: 2025-12-14 | Version 2.0.0_
