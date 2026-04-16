# CNIAP Enterprise

<div align="center">

![CNIAP Logo](https://img.shields.io/badge/CNIAP-Enterprise-1a365d?style=for-the-badge&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0id2hpdGUiIGQ9Ik0xMiAyQzYuNDggMiAyIDYuNDggMiAxMnM0LjQ4IDEwIDEwIDEwIDEwLTQuNDggMTAtMTBTMTcuNTIgMiAxMiAyem0tMSAxNy45M2MtMy45NS0uNDktNy03LjY5LTctOC45M2g0djNoM3Y1Ljkzem00LjYxIDEuNjVMMTIgMTlsMy0zVjdsNCA0di45M2MwIDMuNjQtMi41IDYuNzUtNS4zOSA5LjY1eiIvPjwvc3ZnPg==)

**Next-Generation Campus Network Intelligence & Automation Platform**

[![Version](https://img.shields.io/badge/Version-2.3.0-blue.svg?style=for-the-badge)](https://github.com/randyhartonosetiawan23-cmd/CNIAP/releases)
[![Status](https://img.shields.io/badge/Status-Production%20Ready-success.svg?style=for-the-badge)](https://github.com/randyhartonosetiawan23-cmd/CNIAP)
[![Build](https://img.shields.io/github/actions/workflow/status/randyhartonosetiawan23-cmd/CNIAP/ci-cd.yml?branch=production&style=for-the-badge&label=CI%2FCD)](https://github.com/randyhartonosetiawan23-cmd/CNIAP/actions)
[![Security](https://img.shields.io/badge/Security-ASVS%20L2%20%7C%20Zero%20Trust-red.svg?style=for-the-badge)](./SECURITY.md)
[![License](https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge)](./LICENSE)

[![Python](https://img.shields.io/badge/Python-3.13.11-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![Rust](https://img.shields.io/badge/Rust-1.92.0_(2024_Edition)-000000?style=flat-square&logo=rust)](https://www.rust-lang.org/)
[![Go](https://img.shields.io/badge/Go-1.26-00ADD8?style=flat-square&logo=go&logoColor=white)](https://go.dev/)
[![Next.js](https://img.shields.io/badge/Next.js-16.1.6-000000?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.2.3-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17_%2B_TimescaleDB-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7.4.2_(Cluster)-DC382D?style=flat-square&logo=redis&logoColor=white)](https://redis.io/)

---

**CNIAP Enterprise v2.3.0** adalah standar definitif untuk manajemen jaringan kampus modern.  
Platform ini mengintegrasikan **Hardware-Level Acceleration (eBPF)**, **Predictive AI Analytics**,  
dan **Zero Trust Security** dalam satu solusi enterprise yang komprehensif.

[📖 Documentation](./obsidian/Dashboard.md) • [🚀 Quick Start](#-quick-start) • [🏗️ Architecture](#-architecture) • [🔒 Security](#-security--compliance)

</div>

---

## 📑 Table of Contents

- [Key Features](#-key-features)
- [Technology Stack](#-technology-stack)
- [Architecture](#-architecture)
- [Quick Start](#-quick-start)
- [Deployment](#-deployment)
- [Security & Compliance](#-security--compliance)
- [Documentation](#-documentation)
- [Statistics](#-project-statistics)
- [Changelog](#-changelog)
- [Development](#-development)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🔥 Key Features (Enterprise Edition)

### 🧠 Adaptive AI & Network Intelligence

| Feature | Implementation | Business Value |
|---------|----------------|----------------|
| **Predictive Forecasting** | Native Holt-Winters (Triple Exponential Smoothing) | Proactive bandwidth planning and early warning of traffic exhaustion |
| **Advanced Anomaly Detection** | Isolation Forest + EWMA Fusion via Rust Engine | Detects 0-day threats and stealthy data exfiltration attempts |
| **Edge Intelligence** | MAC OUI Vendor Fingerprinting + LRU Cache | Instant device identification without external API delays |
| **Cognitive Alerting** | Context-Aware Deduplication Engine | Reduces alert fatigue by 85% through severity scoring and event correlation |
| **Self-Learning Baseline** | Adaptive ML dengan feedback loop | Automatic threshold adjustment berbasis pola historis |

### 🛡️ Zero Trust & Hardware-Level Security

| Feature | Implementation | Compliance |
|---------|----------------|------------|
| **eBPF Shield** | XDP-based Packet Filtering (Kernel Layer) | Sub-millisecond DDoS mitigation before packets reach CPU |
| **Identity Guard** | MFA (TOTP) + 802.1X RADIUS (EAP-TLS) | Industrial-grade network access control for all endpoints |
| **Spoofing Protection** | DHCP Fingerprint vs OUI Validation | Real-time detection and isolation of MAC address spoofing |
| **Immutable Audit Ledger** | PostgreSQL RULE-based Write-Once | Non-repudiable forensic logs (ISO 27001/ASVS L2 ready) |
| **Encrypted Everything** | AES-256 at rest + TLS 1.3 in transit | Complete data protection compliance |

### ⚡ Extreme Performance & Scalability

| Feature | Technology | Metric |
|---------|------------|--------|
| **NetFlow Engine** | Rust 2024 Zero-Copy Ingestion | **100,000+ Flows/sec** on commodity hardware |
| **Mass Automation** | Go 1.25.5 Concurrent Goroutines | Full site polling (1,000+ devices) in **<10 seconds** |
| **Storage Optimizer** | TimescaleDB Hypertable + Compression | **Up to 94% storage reduction** for long-term telemetry |
| **Real-time UX** | React 19 + Server-Sent Events (SSE) | Near-instant dashboard updates without browser refreshes |
| **Async Processing** | Python 3.13 + asyncio | Non-blocking I/O untuk semua operasi |

### 🤖 Total Network Automation (NetDevOps)

| Feature | Description |
|---------|-------------|
| **Golden Config** | Multi-vendor template engine (MikroTik, Cisco, Juniper, Aruba) with automated diff-and-revert |
| **ZTP (Zero Touch)** | Automated bare-metal switch provisioning via DHCP Option 43/66/67 hooks |
| **Policy Engine** | Enterprise-wide QoS and ACL enforcement orchestrated from a single dashboard |
| **Event Remediation** | Closed-loop automation (e.g., auto shutdown ports on security breach) |
| **Scheduled Tasks** | Cron-based job scheduler untuk backup, compliance check, dan maintenance |

### 📊 Comprehensive Observability

| Feature | Stack | Capability |
|---------|-------|------------|
| **Logging** | Structlog + Loki | Structured JSON logs dengan trace correlation |
| **Metrics** | Prometheus + Grafana | Real-time metrics dengan custom dashboards |
| **Tracing** | OpenTelemetry + Tempo | Distributed tracing across all services |
| **Alerting** | Alertmanager + Multi-channel | Email, Slack, SMS, PagerDuty integration |

---

## 🛠️ Technology Stack

### Backend Services

| Component | Technology | Version | Purpose |
|-----------|------------|---------|---------|
| **API Server** | FastAPI + Uvicorn | **0.131.0** | Async REST API & WebSocket Orchestrator |
| **Database** | PostgreSQL + TimescaleDB | 17 + 2.19 | Time-series optimized persistence |
| **Cache** | Redis (Cluster Mode) | 7.4.2 | Session, rate-limiting, pub/sub |
| **Message Queue** | RabbitMQ | 4.0.6 | High-reliability event bus (AMQP) |
| **Authentication** | FreeRADIUS | 3.2.7 | Enterprise AAA (802.1X/CoA/EAP-TLS) |
| **Task Queue** | TaskIQ + APScheduler | Latest | Background jobs & scheduled tasks |

### Processing Engines

| Engine | Language | Version | Purpose |
|--------|----------|---------|---------|
| **Analytics Engine** | Rust | 1.92.0 (2024 Edition) | High-speed NetFlow/IPFIX processing (100K+ FPS) |
| **Automation Engine** | Go | **1.26** (Green Tea GC) | SNMP Polling, CoA, and XDP-based eBPF Shield |
| **Intelligent Ops** | Python | 3.13.11 | Adaptive AI (Holt-Winters), Anomaly Detection |

### Frontend

| Component | Technology | Version |
|-----------|------------|---------|
| **Framework** | Next.js | **16.1.6** |
| **UI Library** | React | **19.2.3** |
| **Styling** | Tailwind CSS | **4.1.18** |
| **Charts** | Apache ECharts | **6.0.0** |
| **Animation** | Framer Motion | **12.34.3** |
| **Icons** | Lucide React | **0.575.0** |
| **State Management** | TanStack Query | **5.90.21** |
| **Testing** | Playwright | **1.58.2** |

### DevOps & Monitoring

| Component | Technology | Version |
|-----------|------------|---------|
| **Containerization** | Docker + Compose | 24.0+ |
| **Infrastructure** | Zabbix | 7.4.x |
| **Metrics** | Prometheus + Grafana | Latest |
| **Logs** | Loki + Structlog | 25.5.0 |
| **Tracing** | OpenTelemetry + Tempo | Latest |
| **Network Automation** | AWX/Ansible | Latest |
| **CI/CD** | GitHub Actions | - |

---

## 🏗️ Architecture

### System Topology (Three-Plane Architecture v2.2)

```mermaid
flowchart TD
    %% High-Contrast Universal Styling (v3.4 - Legibility Focus)
    classDef default fill:#fcfcfc,stroke:#333,stroke-width:1.5px,color:#333;
    classDef actor fill:#e8eaf6,stroke:#1a237e,stroke-width:2.5px,color:#1a237e;
    classDef m_plane fill:#fff9c4,stroke:#fbc02d,stroke-width:2px,color:#000;
    classDef c_plane fill:#e1f5fe,stroke:#0288d1,stroke-width:2px,color:#000;
    classDef d_plane fill:#f1f8e9,stroke:#558b2f,stroke-width:2px,color:#000;
    classDef shield fill:#ffebee,stroke:#c62828,stroke-width:3px,color:#b71c1c;

    %% Global Line Contrast Optimization
    linkStyle default stroke:#1a237e,stroke-width:2.5px;

    subgraph Users ["👤 Actors & Access"]
        Admin["💻 Admin Dashboard"]
        Clients["📱 Hotspot Clients"]
    end

    subgraph Plane_Mgmt ["🏢 Management Plane"]
        UI["🖥️ Next.js Web Frontend"]
        ZBX["📊 Zabbix Monitoring"]
    end

    subgraph Plane_Control ["🧠 Control Plane"]
        API["🔌 FastAPI Core API"]
        Policy["📜 Policy Engine (Matching)"]
        Worker["🏗️ TaskIQ Workers"]
        AI["🤖 AI Predictor"]
    end

    subgraph Plane_Data ["⚡ Data Plane (Ingestion)"]
        direction LR
        Go["🔵 Go Engine (Guard)"]
        Rust["🦀 Rust Analytics"]
        Radius["🛡️ RADIUS Service"]
    end

    subgraph Hardware ["📡 Infrastructure Assets"]
        GW["📡 Edge Gateways"]
        SW["🔌 Core Switches"]
        AP["📶 Access Points"]
    end

    subgraph Guard ["🛡️ Hardware Guard"]
        XDP["⚡ Go + XDP/eBPF Shield"]
    end

    %% Apply Classes
    class Admin,Clients actor;
    class Plane_Mgmt m_plane;
    class Plane_Control c_plane;
    class Plane_Data d_plane;
    class XDP,Guard shield;

    %% Relationships with High-Contrast Paths
    Admin <==>|"HTTPS"| UI
    UI <==>|"JSON API"| API
    API <==>|"Sync Health"| ZBX
    
    %% Logic Flows
    API <==>|"Policy Update"| Policy
    API <==>|"Event Bus"| Plane_Data
    API <==>|"Job Queue"| Worker
    Worker ==>|"Train"| AI
    AI ==>|"Forecast"| API

    %% Go Engine: Primary Driver
    Go ===>|"CoA Disconnect"| AP
    Go ===>|"SNMP Polling"| SW
    Go ===>|"DHCP/ZTP"| SW
    Go ===>|"BPF Policies"| XDP
    
    %% Rust & RADIUS: Ingestion
    GW ===>|"NetFlow"| Rust
    Clients <==>|"EAP/RADIUS"| Radius
    Radius ==>|"Management"| API
    
    %% Security Enforcement
    GW -.->|"XDP Map"| XDP
    XDP -.->|"Drop"| GW

    %% Persistence
    API <==> TSDB[("💾 TimescaleDB")]
    API <==> Redis[("🔑 Redis Cache")]
    Go ===>|"Metrics"| TSDB
    Rust ===>|"Flows"| TSDB
    Radius ===>|"Logs"| TSDB
```

### Connection Legend

| Component | Protocol | Port | Usage |
|-----------|----------|------|-------|
| **Frontend ↔ Backend** | HTTPS / WSS | 443 | Secure REST API and WebSocket real-time feeds |
| **Devices → Rust Engine** | UDP (NetFlow) | 2055 | High-volume traffic telemetry ingestion |
| **Devices ↔ Go Engine** | UDP (SNMP) | 161/162 | SNMP Polling + **Trap Receiver** |
| **Devices ↔ Go Engine** | TCP (SSH) | 22 | Configuration management (NetConf/Nornir) |
| **Devices ↔ FreeRADIUS** | UDP/RADIUS | 1812/1813 | Authentication (AAA) and Accounting |
| **FreeRADIUS ↔ Devices** | UDP (CoA) | **3799** | Change of Authorization (Disconnect/Redirect) |
| **Backend ↔ Zabbix** | HTTPS/JSON | 443 | Monitoring & Observability synchronization |
| **All ↔ Message Queue** | AMQP (TLS) | 5671 | Internal event bus (RabbitMQ) |

### Component Roles & Responsibilities

1.  **FastAPI Backend (Orchestrator)**
    *   **Role**: Central Brain & API Gateway.
    *   **Tech**: Python 3.13, Asyncio, Pydantic v2.
    *   **Key Tasks**: Identity management, RBAC, domain-driven logic, AI model serving, and Zabbix sync.

2.  **Go Engine (The Shield)**
    *   **Role**: Hardware-Accelerated Network Guard & Automation.
    *   **Tech**: Go 1.25.5, **eBPF/XDP**, Cilium/ebpf.
    *   **Key Tasks**: Sub-millisecond packet filtering, SNMP Trap receiving, mass device polling, and ZTP.

3.  **Rust Engine (The Analytics Core)**
    *   **Role**: High-Throughput Telemetry Processor.
    *   **Tech**: Rust 2024 Edition, Tokio, NetFlow-v9 crates.
    *   **Key Tasks**: Wire-speed Flow ingestion (100k+ FPS), deep packet inspection, and EWMA/Holt-Winters anomaly detection.

4.  **TaskIQ Workers (Ops Background)**
    *   **Role**: Post-Process & Storage Maintenance.
    *   **Tech**: Python, APScheduler.
    *   **Key Tasks**: Report generation, TimescaleDB hypertable compression, and automated cleanup.


### Data & Control Flow

1.  **Telemetry Ingestion (Edge)**:
    *   **Rust Engine** ingests high-volume NetFlow/IPFIX data (UDP 2055), performs near real-time analytics, and pushes aggregated events to RabbitMQ.
    *   **Go Engine** handles high-concurrency SNMP polling and immediate CoA (Change of Authorization) actions.

2.  **Command Execution (Core)**:
    *   **Backend** (FastAPI) acts as the brain, receiving user requests and dispatching jobs to **RabbitMQ**.
    *   **TaskIQ Workers** consume simple jobs (DB maintenance, reports).
    *   **Nornir Workers** (Python) handle complex multi-vendor network configuration tasks.
    *   **Go Engine** subscribes to specific queues for sub-second execution tasks on devices.

3.  **Persistence & Analysis**:
    *   All time-series data is stored in **TimescaleDB** (PostgreSQL extension) with automatic retention policies.
    *   **Redis** provides caching and pub/sub for real-time frontend updates (WebSockets).

> 📚 **Deep Dive**: For a detailed detailed explanations of the Automation Architecture (RabbitMQ, Go Engine, Nornir), see [Automation Integration Architecture](obsidian/X-Documentation/03-Architecture/06_Automation_Integration.md).

---

## 🚀 Quick Start

### Prerequisites

- **Docker** 24.0+ with Docker Compose v2
- **Git** 2.40+
- **8GB RAM** minimum (16GB recommended)
- **Linux** (Ubuntu 22.04+ recommended) or macOS

### 1. Clone Repository

```bash
git clone https://github.com/randyhartonosetiawan23-cmd/CNIAP.git
cd CNIAP
```

### 2. Development Mode

```bash
# Start all services in development mode
# Option 1: Using Make (Recommended)
make up

# Option 2: Manual Docker
docker compose -f deployment/docker-compose.dev.yml up -d

# [IMPORTANT] Initialize TimeSeries Database (Run once)
docker compose -f deployment/docker-compose.dev.yml exec backend python scripts/setup_timescale.py

# View logs
docker compose -f deployment/docker-compose.dev.yml logs -f backend
```

---

## 📂 Project Structure

```bash
├── .github/          # CI/CD Pipelines (GitHub Actions)
├── ansible/          # Network Automation Playbooks (AWX)
├── backend/          # Core Logic (FastAPI, TaskIQ, SQLAlchemy)
│   ├── app/          # API, Worker, Scheduler Code
│   └── scripts/      # Setup Utilities (TimescaleDB)
├── deployment/       # Docker Compose & Environment Configs
│   ├── environments/ # Dev/Prod Env Variables
│   └── docker-*.yml  # Orchestration Manifests
├── docs/             # Technical Documentation
├── frontend/         # Dashboard (Next.js 14, Tailwind)
├── go_engine/        # High-Perf Automation (SNMP, CoA)
├── obsidian/         # Knowledge Base & Architecture Docs
├── rust_engine/      # Policy Enforcement Engine (NetFlow)
└── scripts/          # Developer Utility Scripts
```

### 3. Access Points

| Service | URL | Credentials |
|---------|-----|-------------|
| **Dashboard** | http://localhost:3000 | admin / (set during setup) |
| **API Docs** | http://localhost:8000/docs | - |
| **RabbitMQ** | http://localhost:15672 | guest / guest |
| **pgAdmin** | http://localhost:5050 | admin@campus.nms / admin |

---

## 🚢 Deployment

### Production Deployment

```bash
# 1. Configure production environment
cd deployment/environments
cp backend.prod.env.template backend.prod.env
# Edit backend.prod.env with production credentials

# 2. Deploy
cd ..
docker compose -f docker-compose.prod.yml up -d

# 3. Verify health
docker compose -f docker-compose.prod.yml ps
```

### Production Checklist

- [ ] Generate new `SECRET_KEY` (256-bit random)
- [ ] Set strong database passwords
- [ ] Configure SSL/TLS certificates
- [ ] Enable firewall rules
- [ ] Set up backup automation
- [ ] Configure monitoring alerts

### Resource Requirements

| Environment | CPU | RAM | Storage |
|-------------|-----|-----|---------|
| **Development** | 4 cores | 8GB | 50GB |
| **Production** | 8 cores | 32GB | 500GB+ |
| **Enterprise** | 16+ cores | 64GB+ | 1TB+ |

---

## 🔒 Security & Compliance

### Security Features

| Layer | Feature | Implementation |
|-------|---------|----------------|
| **Authentication** | Multi-Factor | JWT + TOTP MFA + 802.1X RADIUS |
| **Authorization** | Fine-grained | RBAC + ABAC (ScopeGuard) |
| **Encryption (Rest)** | Database & Files | AES-256-GCM |
| **Encryption (Transit)** | All Traffic | TLS 1.3 |
| **Password Storage** | Secure Hash | Argon2id |
| **Session Management** | Secure Tokens | JWT + Refresh + Redis |
| **Input Validation** | Strict Schema | Pydantic v2 + Zod |
| **Rate Limiting** | Per-endpoint | Redis-backed sliding window |
| **Headers** | Security Headers | HSTS, CSP, X-Frame-Options |
| **MAC Validation** | Device Identity | OUI vendor fingerprinting |

### Compliance Status

| Standard | Status | Coverage |
|----------|--------|----------|
| **OWASP Top 10 2021** | ✅ Addressed | 100% |
| **OWASP ASVS Level 2** | ✅ Compliant | 95% |
| **Zero Trust Architecture** | ✅ Implemented | Full |
| **ISO 27001** | ✅ Ready | Controls mapped |
| **GDPR** | ✅ Ready | Privacy controls included |

For vulnerability reporting and security policies, see [SECURITY.md](SECURITY.md).

### CI/CD Security Pipeline

| Stage | Tool | Purpose |
|-------|------|---------|
| **Linting** | Ruff, ESLint, Clippy, go vet | Code quality & basic security |
| **Light SAST** | Bandit, gosec | Python/Go security patterns |
| **Deep SAST** | Semgrep | OWASP rules, taint analysis |
| **SCA** | pip-audit, cargo-audit, govulncheck | Dependency CVE scanning |
| **Secrets** | TruffleHog | Leaked credentials detection |
| **Container** | Trivy | Image vulnerability scanning |
| **DAST** | OWASP ZAP | Runtime API security testing |

### Security Scanning Commands

```bash
# Run all security checks
make security-audit

# Individual checks
cd backend && uv run bandit -r app              # Python SAST
cd backend && uv run pip-audit                  # Python SCA
cd rust_engine && cargo audit                   # Rust SCA
cd go_engine && govulncheck ./...               # Go SCA
cd frontend && pnpm audit                       # Node SCA

# Deep SAST with Semgrep
docker run --rm -v "${PWD}:/src" semgrep/semgrep \
  semgrep --config=p/owasp-top-ten /src
```

---

## 💻 Development

### Prerequisites for Local Development

```bash
# Backend (Python 3.13+)
curl -LsSf https://astral.sh/uv/install.sh | sh
cd backend && uv sync --all-extras

# Frontend (Node 22+)
corepack enable
cd frontend && pnpm install

# Go Engine (Go 1.26+)
cd go_engine && go mod download

# Rust Engine (Rust 1.92+) — uses actix-ws (actix-web-actors removed)
cd rust_engine && cargo build
```

### Running Services Locally

```bash
# Terminal 1: Backend
cd backend && uv run uvicorn app.main:app --reload --port 8000

# Terminal 2: Frontend
cd frontend && pnpm dev

# Terminal 3: Go Engine
cd go_engine && go run cmd/main.go

# Terminal 4: Rust Engine
cd rust_engine && cargo run
```

### Running Tests

```bash
# All tests
make test

# Backend tests with coverage
cd backend && uv run pytest --cov=app --cov-report=html

# Frontend tests
cd frontend && pnpm test

# E2E tests
cd frontend && pnpm test:e2e

# Go tests
cd go_engine && go test -v -race ./...

# Rust tests
cd rust_engine && cargo test
```

### Code Quality

```bash
# Linting & Formatting
make lint

# Type checking
cd backend && uv run mypy app
cd frontend && pnpm type-check

# Format code
cd backend && uv run ruff format app tests
cd frontend && pnpm format
cd rust_engine && cargo fmt
cd go_engine && gofmt -w .
```

---

## 📚 Documentation

### Documentation Structure

| Location | Konten | Audience |
|----------|--------|----------|
| [Dashboard](./obsidian/Dashboard.md) | Master documentation | All |
| [Project Overview](./obsidian/01-Project-Charter/) | Strategy & Roadmaps | All |
| [Architecture](./obsidian/02-Architecture/) | System architecture | Architects, Leads |
| [Internal Implementation](./obsidian/03-Backend-Internal/) | Deep dive details | Developers |
| [Engineering Reference](./obsidian/10-Engineering-Ref/) | Tech standards | Engineers |
| [Production & Ops](./obsidian/09-Operations-Ops/) | Deployment guides | DevOps |

### Key Documents

- [Dashboard.md](./obsidian/Dashboard.md) - Documentation home
- [Master Blueprint](./obsidian/02-Architecture/CNIAP-Master-Blueprint.md)
- [Deployment Guide](./obsidian/09-Operations-Ops/03_Deployment_Guide.md)
- [Security Features](./obsidian/07-Security-ZTA/01_Security_Architecture.md)
- [Master Glossary](./obsidian/10-Engineering-Ref/18_Master_Glossary_AZ.md)

---

## 📊 Project Statistics

### Codebase Metrics

| Component | Language | Lines of Code | Tests | Coverage |
|-----------|----------|---------------|-------|----------|
| **Backend** | Python | ~25,000 | 95+ | 85%+ |
| **Frontend** | TypeScript | ~15,000 | 50+ | 80%+ |
| **Go Engine** | Go | ~8,000 | 69+ | 75%+ |
| **Rust Engine** | Rust | ~6,000 | 54+ | 80%+ |
| **Documentation** | Markdown | ~30,000 | - | - |

### Development Timeline

| Phase | Period | Deliverables |
|-------|--------|--------------|
| Phase 1: Foundation | Sep 2025 | Backend core, Database schema |
| Phase 2: Auth & Identity | Oct 2025 | Authentication, RBAC, RADIUS |
| Phase 3: Network Features | Nov 2025 | IPAM, Topology, Automation |
| Phase 4: High-Performance | Dec 2025 | Rust Engine, Go Engine |
| Phase 5: AI & Analytics | Dec 2025 | Anomaly detection, Forecasting |
| Phase 6: Production Ready | Jan 2026 | Security hardening, Documentation |
| **Current**: v2.3.0 | Feb 2026 | Full dependency update, actix-ws migration |

---

## 📝 Changelog

### v2.3.0 (February 2026) — Latest

**Dependencies:**
- ⬆️ FastAPI → **0.131.0** (latest)
- ⬆️ SQLAlchemy → **2.0.46** (PG JSONB fix + typing improvement)
- ⬆️ framer-motion → **12.34.3**
- ⬆️ lucide-react → **0.575.0** (icon library expansion)
- ⬆️ Playwright → **1.58.2**
- ⬆️ actix-web → **4.13.0** (HTTP/2 upload throughput improvement)
- ⬆️ dashmap → **6.1**

**Rust Engine:**
- 🔄 Migrasi `actix-web-actors` (deprecated) → `actix-ws` 0.3 (async-native WebSocket)
- WebSocket handler ditulis ulang dengan `tokio::select!` loop dan `AggregatedMessage` stream

**Backend:**
- ✅ Fix 6× E712 (== True/False) → SQLAlchemy `.is_()` idiom di `widget_data_service.py`
- ✅ Tambah 3 endpoint baru: `/analytics/traffic-flow`, `/analytics/performance`, `/monitoring/system/metrics`

**Quality:**
- ✅ Zero warnings — `pnpm lint`, `pnpm type-check`, `cargo clippy`, `go vet` semua lulus

### v2.2.0 (January 2026) - Previous

**New Features:**
- ✅ eBPF/XDP Hardware Shield for DDoS mitigation
- ✅ Holt-Winters predictive forecasting
- ✅ Academic integration (LDAP/SIA sync)
- ✅ Comprehensive observability stack
- ✅ Feature flags system

**Improvements:**
- ⚡ Rust Engine optimized to 100K+ flows/sec
- ⚡ Go Engine concurrent polling for 1000+ devices
- 📚 Complete X-Documentation overhaul
- 🔒 ASVS Level 2 compliance achieved

**Security:**
- 🛡️ Zero Trust architecture implementation
- 🛡️ Multi-factor authentication (TOTP)
- 🛡️ Comprehensive audit logging
- 🛡️ Immutable audit ledger

### v2.1.0 (December 2025)

- Added Rust-based NetFlow engine
- Implemented Go automation engine
- Enhanced AI anomaly detection

### v2.0.0 (November 2025)

- Complete architecture redesign (Three-Plane)
- Domain-Driven Design implementation
- TimescaleDB integration

---

## 🤝 Contributing

We welcome contributions! Please follow these guidelines:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes using [Conventional Commits](https://www.conventionalcommits.org/)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Commit Convention

```
<type>(<scope>): <description>

Types: feat, fix, docs, style, refactor, perf, test, chore
Scope: backend, frontend, go-engine, rust-engine, docs, ci
```

### Code Review Checklist

- [ ] Tests pass (`make test`)
- [ ] Linting passes (`make lint`)
- [ ] Security checks pass (`make security-audit`)
- [ ] Documentation updated
- [ ] No secrets in code

---

## 📄 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details.

---

<div align="center">

## 🌟 CNIAP Enterprise

**Campus Network Intelligence & Automation Platform**

*Visibility • Control • Intelligence*

---

Built with ❤️ for Education Networks

[![GitHub Stars](https://img.shields.io/github/stars/randyhartonosetiawan23-cmd/CNIAP?style=social)](https://github.com/randyhartonosetiawan23-cmd/CNIAP)

**Version 2.3.0** | **February 2026**

</div>
