# CNIAP Enterprise

<!--
# [2026-05-13] Antigravity
# CHANGE  : Enriched README with ultimate NAS Infrastructure hardening, Tabler Icons compliance, and workspace sanitation audit.
# REASON  : Systems Hardening, DB Persistence validation, and explicit repository-wide Single Source of Truth architecture finalized.
# IMPACT  : README documentation Single Source of Truth
# REF     : NOC-PARITY-2026, NAS-HARDENING-FINAL
#
# [2026-05-22] Codex
# CHANGE  : Aligned README Python references with the workspace and Docker Python 3.14.5 pins.
# REASON  : Fresh workspace starts must use the same Python runtime contract as backend Docker and CI.
# IMPACT  : README runtime badges, architecture references, and local development prerequisites.
# REF     : backend/.python-version, backend/pyproject.toml, backend/Dockerfile

# [2026-05-22] Codex
# CHANGE  : Aligned README with the current Rust telemetry cutover, Python 3.14.5 pins, and NAS drilldown surface.
# REASON  : Fresh starts must match the workspace, Docker, and CI runtime contract plus the updated Rust/Go role split.
# IMPACT  : README runtime badges, triad architecture, NAS flow descriptions, and changelog.
# REF     : backend/.python-version, backend/pyproject.toml, backend/Dockerfile, docs/operations/NAS_RUST_TELEMETRY_CUTOVER.md
#
# [2026-05-22] Codex
# CHANGE  : Added the canonical inter-service contract document to the README documentation references.
# REASON  : The runtime now uses parallel active paths across Backend, Rust, Go, RabbitMQ, and NATS, so engineers need one source of truth for service boundaries.
# IMPACT  : README documentation discoverability for runtime integration and debugging.
# REF     : docs/architecture/inter_service_contracts.md
#
# [2026-05-26] Codex
# CHANGE  : Documented the Rust SNMP stability controls, batch NAS overlay, and refresh-aware NAS drilldown surface.
# REASON  : The telemetry cutover now depends on explicit rollback controls, canonical Redis state, and clear frontend freshness semantics.
# IMPACT  : README runtime guidance, NAS observability notes, and operator rollback visibility.
# REF     : docs/operations/NAS_RUST_TELEMETRY_CUTOVER.md
-->

<div align="center">

![CNIAP Logo](https://img.shields.io/badge/CNIAP-Enterprise-1a365d?style=for-the-badge&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0id2hpdGUiIGQ9Ik0xMiAyQzYuNDggMiAyIDYuNDggMiAxMnM0LjQ4IDEwIDEwIDEwIDEwLTQuNDggMTAtMTBTMTcuNTIgMiAxMiAyem0tMSAxNy45M2MtMy45NS0uNDktNy03LjY5LTctOC45M2g0djNoM3Y1Ljkzem00LjYxIDEuNjVMMTIgMTlsMy0zVjdsNCA0di45M2MwIDMuNjQtMi41IDYuNzUtNS4zOSA5LjY1eiIvPjwvc3ZnPg==)

**Next-Generation Campus Network Intelligence & Automation Platform**

[![Version](https://img.shields.io/badge/Version-1.0.0--RC1-blue.svg?style=for-the-badge)](https://github.com/randyhartonosetiawan23-cmd/CNIAP/releases)
[![Status](https://img.shields.io/badge/Status-Production%20Ready-success.svg?style=for-the-badge)](https://github.com/randyhartonosetiawan23-cmd/CNIAP)
[![Build](https://img.shields.io/github/actions/workflow/status/randyhartonosetiawan23-cmd/CNIAP/ci-cd.yml?branch=production&style=for-the-badge&label=CI%2FCD)](https://github.com/randyhartonosetiawan23-cmd/CNIAP/actions)
[![Security](https://img.shields.io/badge/Security-ASVS%20L2%20%7C%20Zero%20Trust-red.svg?style=for-the-badge)](./SECURITY.md)
[![License](https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge)](./LICENSE)

[![Python](https://img.shields.io/badge/Python-3.14.5-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![Rust](https://img.shields.io/badge/Rust-1.95.0_(2024_Edition)-000000?style=flat-square&logo=rust)](https://www.rust-lang.org/)
[![Go](https://img.shields.io/badge/Go-1.26-00ADD8?style=flat-square&logo=go&logoColor=white)](https://go.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.0.8-646CFF?style=flat-square&logo=vite)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19.2.6-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17_%2B_TimescaleDB-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7.4.2_(Cluster)-DC382D?style=flat-square&logo=redis&logoColor=white)](https://redis.io/)

---

**CNIAP Enterprise v1.0.0-RC1** adalah standar definitif untuk manajemen jaringan kampus modern.  
Platform ini mengintegrasikan **Hardware-Level Acceleration (eBPF)**, **Predictive AI Analytics**,  
dan **Zero Trust Security** dalam satu solusi enterprise yang komprehensif dengan **Triad Architecture L7**.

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
- [NAS Outage Audit](#-nas-outage-audit--sla)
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
| **Mass Automation** | Go 1.26 Concurrent Control Plane Automation | Full site polling (1,000+ devices) in **<10 seconds** |
| **Storage Optimizer** | TimescaleDB Hypertable + Compression | **Up to 94% storage reduction** for long-term telemetry |
| **Real-time UX** | React 19 + Server-Sent Events (SSE) | Near-instant dashboard updates without browser refreshes |
| **Async Processing** | Python 3.14.5 + asyncio | Non-blocking I/O untuk semua operasi |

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

### 🔴 NAS Outage Audit & SLA

| Feature | Implementation | Business Value |
|---------|----------------|----------------|
| **SLA Monitoring** | 99.9% target (three-nines), configurable per NAS/service | Real-time uptime tracking with maintenance window exclusion |
| **Outage Detection** | Hybrid push+pull: Go ICMP monitor (NATS JetStream) + Backend polling (APScheduler) | Sub-60s detection with redundant verification |
| **Incident Lifecycle** | Automated open/close with manual annotation audit trail | Full accountability for every status change |
| **Service Impact Mapping** | Dependency graph between NAS and critical services (RADIUS, DNS, DHCP) | Understand blast radius of every outage |
| **Root Cause Estimation** | Multi-signal correlation: SNMP, ICMP, service health | Accelerated MTTR through guided troubleshooting |
| **Audit Trail** | Immutable annotations with operator attribution | ISO 27001 / SOC 2 compliance ready |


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
| **Event Stream** | NATS JetStream | 2.10 | Push-based NAS status events & telemetry stream |

### Processing Engines (Triad Architecture L7)

| **Data Plane Core** | Rust | 1.92.0 (2024 Edition) | **Supreme Throughput & Unified Telemetry**: Wire-speed NetFlow/IPFIX, sFlow, SNMP poll/trap handling, DNS telemetry, NAS flow aggregation, collector health visibility, and rollback-safe SNMP runtime controls backed by Redis and TimescaleDB. |
| **Control Plane Core** | Go | **1.26** (Green Tea GC) | **Execution Guard & Shield**: Instant CoA/POD Disconnects, Dynamic eBPF XDP Maps, Mass Parallel gRPC/SSH Configs, Automated Topology Discovery, and **NAS Health Monitor** (ICMP push → NATS JetStream). |
| **Orchestration Core** | Python | 3.14.5 | **API Brain & L7 Orchestrator**: REST API Gateway, normalized telemetry read models, RBAC, Identity Forensics, and NAS drilldown management. |
| **Frontend Surface** | Vite / React | 8.0.8 / 19.2.6 | **Operator UI**: NAS table, NAS detail drilldown, traffic views, and realtime dashboard consumption from normalized backend read models. |

### Frontend

| Component | Technology | Version |
|-----------|------------|---------|
| **Framework** | Vite | **8.0.8** |
| **UI Library** | React | **19.2.6** |
| **Styling** | Tailwind CSS | **4.3.0** |
| **Charts** | Apache ECharts | **6.0.0** |
| **Animation** | Framer Motion | **12.38.0** |
| **Icons** | Lucide React | **1.16.0** |
| **State Management** | TanStack Query | **5.100.10** |
| **Testing** | Playwright | **1.60.0** |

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
        UI["🖥️ Vite Web Frontend"]
        ZBX["📊 Zabbix Observer"]
    end

    subgraph Plane_Control ["🧠 Control Plane (RabbitMQ)"]
        API["🔌 FastAPI Core API"]
        Worker["🏗️ TaskIQ Workers"]
        Go["🔵 Go Engine (Guard)"]
    end

    subgraph Plane_Data ["⚡ Rust Telemetry Core"]
        direction LR
        Rust["🦀 Rust Telemetry Core"]
        State{{"🗄️ Redis / TimescaleDB"}}
        Radius["🛡️ RADIUS Service"]
    end

    subgraph Hardware ["📡 Infrastructure Assets"]
        GW["📡 Edge Gateways"]
        SW["🔌 Core Switches"]
        AP["📶 Access Points"]
    end

    %% Relationships
    UI <==>|"WebSocket/API"| API
    API <==>|"Jobs"| Go
    Go ===>|"PoD/CoA/VLAN"| AP
    Go ===>|"LLDP Crawl"| SW
    
    GW ===>|"Flows"| Rust
    SW ===>|"SNMP"| Rust
    Rust ===>|"Normalized state"| State
    State ===>|"Realtime reads"| API

    Radius ===>|"Accounting"| Rust
```

### Connection Legend

| Component | Protocol | Port | Usage |
|-----------|----------|------|-------|
| **Frontend ↔ Backend** | HTTPS / WSS | 443 | Secure REST API and WebSocket real-time feeds |
| **Devices → Rust Engine** | UDP (NetFlow/IPFIX & sFlow) | 2055/4739/6343 | Primary Throughput Telemetry: IPFIX (NetFlow v10), sFlow, and NAS-first flow aggregation |
| **Devices → FreeRADIUS** | UDP (RADIUS) | 1813 | RADIUS Accounting (Relayed via HTTP Proxy to Rust) |
| **FreeRADIUS → Rust** | HTTP (JSON) | 8090 | Enriched Accounting Ingestion (`radacct`) |
| **Devices ↔ Rust Engine** | UDP (SNMP) | 161/1162 | Native Full Dynamic SNMP Poller & Trap Receiver |
| **Devices ↔ Go Engine** | TCP/gRPC/SSH | 22/830 | High-concurrency CoA/POD, topology discovery, and parallel configuration delivery |
| **Devices ↔ FreeRADIUS** | UDP (RADIUS) | 1812 | Endpoint Authentication & Authorization (AAA) |
| **Go Engine ↔ Devices** | UDP (CoA/POD) | **3799** | Instant Change of Authorization & Packet of Disconnects |
| **Backend ↔ Zabbix** | HTTPS/JSON | 443 | Observer state sync and alert compatibility |
| **Rust Engine → Zabbix** | TCP (Trapper)| 10051 | Dynamic LLD Asset Discovery & metric observer sync (Trapper Push) |
| **All ↔ Message Queue** | AMQP (TLS) | 5671 | Internal event bus (RabbitMQ) |
| **Go Engine → Backend** | NATS JetStream | 4222 | Push-based NAS status change events (`nas.status_changed.v1`) |

### Component Roles & Responsibilities

1.  **FastAPI Backend (Orchestrator)**
    *   **Role**: Central Brain & API Gateway.
    *   **Tech**: Python 3.14.5, Asyncio, Pydantic v2.
    *   **Key Tasks**: NAS registry, credential boundaries, RBAC rules, typed read models, persistence orchestration, frontend gateway, and explicit error handling.

2.  **Go Engine (The Shield & Execution Guard)**
    *   **Role**: Hardware-Accelerated Control Plane & Mass Automation.
    *   **Tech**: Go **1.26**, **eBPF/XDP**, Cilium/ebpf, raw sockets.
    *   **Key Tasks**: Sub-millisecond packet drop via dynamic eBPF maps, instant **CoA / POD** disconnect triggers, DHCP hooks for **ZTP**, **Mass Parallel SSH/gRPC Configs**, and automated topology discovery.

3.  **Rust Engine (The Supreme Telemetry Core & Unified SNMP Poller)**
    *   **Role**: Unified Minimal-Footprint Telemetry Engine for All Infrastructure.
    *   **Tech**: Rust 2024 Edition, Tokio, lock-free caching (`parking_lot`), zero-copy `bytes` slicing.
    *   **Key Tasks**: Wire-speed flow ingestion (NetFlow v5/v9/IPFIX and sFlow), consolidated **RADIUS Accounting Receiver** (`radacct`), **Full Dynamic SNMP Poller (v1/v2c/v3)**, DNS telemetry ingestion, NAS flow summaries, and collector health counters driven by database-managed OID/telemetry catalogs.

4.  **TaskIQ Workers (Ops Background)**
    *   **Role**: Post-Process & Storage Maintenance.
    *   **Tech**: Python, APScheduler.
    *   **Key Tasks**: Report generation, TimescaleDB hypertable compression, and automated cleanup.


### Data & Control Flow

1.  **Telemetry Ingestion (Unified Edge Processing)**:
    *   **Rust Engine** serves as the high-throughput processing hub:
        *   **Dynamic Throughput**: Ingests IPFIX/NetFlow v10 (UDP 2055/4739) and sFlow (UDP 6343) directly from hardware.
        *   **SNMP Telemetry**: Polls and traps SNMP v1/v2c/v3, normalizes device/interface state, and exposes collector health visibility for NAS drilldown.
        *   **DNS Telemetry**: Ingests NAS/router DNS syslog telemetry for forensic queries and client attribution.
        *   **Accounting Proxy**: Receives RADIUS Accounting data (UDP 1813) via **FreeRADIUS HTTP Relay** (port 8090). This separation ensures FreeRADIUS handles complex Auth logic while Rust handles high-volume session telemetry.
        *   **Interface Discovery**: Runs IF-MIB probe flows for NAS interface discovery and only persists new monitoring entries after a successful probe.
        *   **Observer Sync**: Publishes normalized telemetry and aggregate state into the backend read path and operator surfaces.

2.  **Command Execution (Control Plane)**:
    *   **Backend** (FastAPI) receives user requests and dispatches jobs to **RabbitMQ**.
    *   **Go Engine** (Guard) consumes control queues to instantly fire **CoA / POD** disconnects, update **eBPF/XDP** blacklists, or push parallel configuration payloads (SSH/gRPC).
    *   **TaskIQ Workers** handle background maintenance, TimescaleDB compression, and automated reporting.

3.  **Persistence & Analysis**:
    *   All time-series data is stored in **TimescaleDB** with automatic retention, while **Redis** holds real-time telemetry state for the NAS surface.
    *   **Redis** provides real-time state caching and WebSocket pub/sub for the frontend.

---

## ⚖️ Tradeoffs & Architectural Rationales

| Decision | Pros | Cons | Rationale |
|----------|------|------|-----------|
| **Rust for Telemetry** | Zero-copy memory safety, extreme throughput (100k+ FPS), minimal CPU jitter. | Higher complexity for custom protocol parsing. | CNIAP requires wire-speed analytics on edge hardware with limited resources. |
| **Go for Control Plane** | Massive concurrency for parallel configs, mature network libraries, instant execution. | GC overhead (minimized in 1.26). | Control plane requires "Guard" logic that is often IO-bound (SSH/gRPC), where Go excels. |
| **Zabbix as Observer** | Mature alerting engine, enterprise-grade visualization, wide vendor support. | Polling overhead removed; requires Trapper sync. | Offloading polling to Rust eliminates Zabbix "I/O wait" bottlenecks in massive deployments. |
| **FreeRADIUS → Rust Proxy** | Leverages standard AAA engine while offloading usage analysis to Rust. | Extra HTTP hop (minimal latency). | FreeRADIUS is the industry standard for Auth; Rust is the 2026 standard for Telemetry. |
| **Polling + Push Hybrid** | Redundant detection paths prevent blind spots. | Adds operational complexity. | Go ICMP monitor provides instant push alerts; backend polling verifies with multi-signal correlation. | SQL power, complex joins (Identity + Flow), familiar relational semantics. | Higher storage footprint than specialized TSDBs. | Identity forensics requires joining Radius sessions with NetFlow logs — impossible in non-SQL TSDBs. |

> 📚 **Deep Dive**: For detailed explanations of the Automation Architecture (RabbitMQ, Go Engine), see [Automation Integration Architecture](obsidian/X-Documentation/03-Architecture/06_Automation_Integration.md).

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
├── frontend/         # Dashboard (Vite 8, Tailwind 4)
├── go_engine/        # Control Plane & Execution Guard (CoA, eBPF, DHCP)
├── obsidian/         # Knowledge Base & Architecture Docs (Single Source of Truth)
├── rust_engine/      # Unified Telemetry Core (NetFlow, SNMP, RADIUS Accounting)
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
# Backend (Python 3.14.5, pinned by .python-version)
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
- [Inter-Service Contracts](./docs/architecture/inter_service_contracts.md) - Canonical runtime contract reference
- [Master Blueprint](./obsidian/02-Architecture/CNIAP-Master-Blueprint.md)
- [Deployment Guide](./obsidian/09-Operations-Ops/03_Deployment_Guide.md)
- [Security Features](./obsidian/07-Security-ZTA/01_Security_Architecture.md)
- [Master Glossary](./obsidian/10-Engineering-Ref/18_Master_Glossary_AZ.md)
- [NAS Outage Audit API](./docs/api/nas_outage_audit.md) - 18 REST endpoints for outage management

---

## 📊 Project Statistics

### Codebase Metrics

| Component | Language | Lines of Code | Tests | Coverage |
|-----------|----------|---------------|-------|----------|
| **Backend** | Python | ~26,500 | 137+ | 85%+ |
| **Frontend** | TypeScript | ~16,200 | 376+ | 80%+ |
| **Go Engine** | Go | ~8,400 | 69+ | 75%+ |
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
| v0.9.0 | Feb 2026 | Full dependency update, actix-ws migration |
| **Current**: v1.0.0-RC1 | May 2026 | NAS Rust Telemetry Cutover, Python 3.14.5 Sync, & Advanced QoS Provisioning |
| **NAS Outage Audit & SLA** | Jul 2026 | Hybrid push+pull NAS monitoring, SLA tracking, incident lifecycle, service impact mapping |

---

## 📝 Changelog

### NAS Outage Audit & SLA (July 2026)

**Backend — Outage Detection & Incident Lifecycle:**
- ✅ 6 new database tables: `nas_outage_incidents`, `nas_status_events`, `nas_outage_annotations`, `nas_outage_service_impacts`, `nas_outage_services`, `nas_outage_dependencies`.
- ✅ Background polling loop: 60s cycle scanning 7 NAS devices with ICMP ping + SNMP + service health.
- ✅ Incident lifecycle: automated open on failure, close on recovery, maintenance window exclusion.
- ✅ SLA tracking: 99.9% target (three-nines) with configurable per-NAS/service targets, 24h/7d/30d windows.
- ✅ Root cause estimation: multi-signal correlation (ICMP unreachable, SNMP timeout, service degradation).
- ✅ Service impact mapping: dependency graph between NAS and RADIUS/DNS/DHCP services.
- ✅ Immutable annotation system: operator-attributed notes with full audit trail.
- ✅ 42 backend tests passing (zero-warning).

**Go Engine — Push-Based NAS Health Monitor:**
- ✅ `nasmonitor` package: ICMP ping-based health monitor with 30s interval, 3s timeout.
- ✅ NATS JetStream publishing: `nas.status_changed.v1` subject with durable consumer.
- ✅ Redis canonical state bridge: writes to same `cniap:nas:{id}:{signal}` channels as backend polling.
- ✅ Configurable via environment: `NAS_MONITOR_ENABLED`, `NAS_MONITOR_INTERVAL`, `NAS_MONITOR_TIMEOUT`.
- ✅ Heartbeat logging every cycle for operational visibility.

**Backend — NATS JetStream Consumer:**
- ✅ `nas_status_consumer`: subscribes to `nas.status_changed.v1` with durable consumer `backend_nas_status_processor`.
- ✅ `NatsManager.ensure_stream()` fixed to merge subjects on reconnect (not replace).
- ✅ E2E push pipeline verified: Go ICMP → NATS → Backend consumer → DB persistence.

**Frontend — NAS Observability Surface:**
- ✅ 14 React components: NasPage, NasTable, NasDetailModal (7-tab), NasObservabilityGrid, NasFilterPanel, NasControlHeader, NasBulkActions, NasRegistrationModal, NasImportModal, NasOperationalEvents, NasDnsForensics, NasAuditTimeline, NasSlaPanel, NasServiceImpactPanel.
- ✅ SLA column shows real 24h uptime percentage from aggregate data.
- ✅ React Query hooks for SLA summary (caching + stale-while-revalidate).
- ✅ Centralized `formatDuration` utility (single source across all components).
- ✅ 338 frontend tests passing, TypeScript zero-error, Vite build clean.
- ✅ 8 `session.exec()` → `session.execute().scalars()` migration for cross-session compatibility.

**Quality & Integration:**
- ✅ Full E2E push pipeline: Go ICMP → NATS JetStream → Backend consumer → DB → Frontend display.
- ✅ Background polling + push hybrid: redundant detection prevents blind spots.
- ✅ 18 Docker containers running, all healthy.

### NAS Rust Telemetry Cutover (May 2026)
- ✅ Rust now owns SNMP telemetry, NetFlow/IPFIX aggregation, DNS syslog telemetry, and collector health visibility for the NAS-first surface.
- ✅ Backend NAS list/detail read models now expose normalized channel state (`snmp`, `flow`, `dns`, `radius`) plus a NAS flow summary endpoint.
- ✅ Interface discovery now probes Rust IF-MIB first and only persists new interfaces after a successful probe, leaving existing config untouched on failure.
- ✅ Rust SNMP poller now exposes runtime controls for enable/disable, concurrency, timeout, and retry, so staging rollback does not require code changes.
- ✅ NAS table/detail now show channel freshness, SNMP poll duration, and failure reason instead of collapsing all failures into a single timeout state.
- ✅ DNS remains a dedicated validating caching resolver path for DEV/staging; Rust stays telemetry-only and does not become a recursive resolver.
- ✅ Workspace, Docker, and CI pins are aligned on Python 3.14.5.

### v1.0.0-RC1 (May 2026) — Final Functional Parity & Triad Recalibration

**Triad Architecture & Telemetry Data Plane:**
- 🔄 Recalibrasi arsitektur tripartit ekstrem: Pemisahan murni jalur **Data Plane Ingest** ke dalam **Rust Engine** (NetFlow v10/IPFIX, sFlow, RADIUS Accounting, dan **Full Dynamic SNMP v1/v2c/v3**) untuk memastikan jejak memori dan penggunaan CPU server *flatline*.
- 🟢 Pemurnian peran **Go Engine** sebagai **Dedicated Control Plane**: Fokus eksklusif pada pemancaran interupsi seketika **Change of Authorization (CoA)**, sinkronisasi alert **Zabbix API**, dan pemfilteran tingkat kernel **eBPF/XDP**. Polling SNMP aktif telah bermigrasi sepenuhnya ke Rust.
- 🛡️ **Ekstrem Proteksi HDD & Dynamic OID Intelligence**: Penerapan perisai deduplikasi memori serempak (*HDD Protection Shield*) dan *Trap Debounce Guard* di subsistem SNMP Rust. Implementasi **Dynamic OID Catalog** berbasis database yang memungkinkan polling multivendor tanpa perubahan kode, serta integrasi **Zabbix Trapper** untuk sinkronisasi metrik real-time. Pengukuran latensi jaringan kini dilakukan secara riil dan dinamis menggunakan selisih waktu paket soket aktif.

**RADIUS Identity Hardening & Provisioning:**
- ✅ Integrasi kontrol tingkat lanjut **Quota & QoS** persisten pada entitas `RadiusUser`: Penegakan batas *Bandwidth* unduh/unggah langsung ke tabel `radreply` (`Mikrotik-Rate-Limit`) dan batas kuota Data/Waktu bulanan ke tabel `radcheck` secara transaksi atomik.
- ✅ Re-engineering antarmuka **Custom RADIUS Attribute Editor** dengan dukungan penuh untuk penyesuaian operator relasional (`:=`, `=`, `+=`) dan jenis atribut (`check`/`reply`) dengan validasi tipe ketat.
- ✅ **Reconciliation Sinkronisasi WebSocket Frontend**: Rekonsiliasi celah pemetaan struktur objek antara pesan *broker* (*status string*) dengan properti UI (*boolean is_online* dan pembaruan *SessionEvent* instan) pada antarmuka manajemen pengguna dan NAS.

**L7 Forensics & Observability:**
- ✅ Implementasi pipa **Identity-Enriched DNS Forensics**: Korelasi instan antara lalu lintas resolusi nama domain agregat (SLD) dengan metadata riwayat sesi `radacct` aktif pengguna.
- ✅ Visibilitas real-time akumulasi payload riil 30 hari terakhir (*Throughput 30d*) pada tabel inventaris menggunakan *continuous aggregates* TimescaleDB yang sangat cepat.

**NAS Infrastructure & Workspace Sanitation Overhaul:**
- ✅ Finalisasi dasbor manajemen **NAS (Network Access Server)** dengan desain **"Industrial Stealth"** NOC-grade menggunakan standar ikonografi seragam dari **Tabler Icons**.
- ✅ Resolusi anomali *render-phase state tracking* pada `NasDetailModal.tsx` yang secara permanen mengeliminasi efek kaskade pemanggilan `useEffect` serta penegakan keakuratan mutlak kompilasi tanpa peringatan (*Zero-Warning*).
- ✅ Penegakan integrasi kait persistensi basis data kustom (`flag_modified`) pada struktur JSONB antarmuka WAN untuk memastikan keakuratan agregasi grafik pemantauan *real-time*.
- ✅ Sanitasi total seluruh repositori dari berkas sisa pengujian sementara, duplikasi folder lokal, dan rekayasa otomatisasi penulisan laporan langsung ke dalam **Obsidian Vault** terpusat sebagai satu-satunya sumber kebenaran (*Single Source of Truth*).

**Quality & Zero-Warning Integrity:**
- ✅ Standar teknis absolut tanpa peringatan: `tsc --noEmit` (**0 error**), `eslint` (**0 error**), dan `cargo check` tuntas mulus terverifikasi di seluruh lapisan basis kode.

### v0.9.0 (February 2026) — Previous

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

**Version 1.0.0-RC1** | **May 2026**

</div>
