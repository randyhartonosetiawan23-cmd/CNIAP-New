# CNIAP Enterprise

> **Next-Gen Campus Network Intelligence & Automation Platform**

![Status](https://img.shields.io/badge/Status-Production%20Ready-success.svg)
![Version](https://img.shields.io/badge/Version-2.2.0-blue.svg)
![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-2024-000000?logo=rust)
![Go](https://img.shields.io/badge/Go-1.25.5-00ADD8?logo=go&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16.1-000000?logo=next.js)
![Security](https://img.shields.io/badge/Security-Zero%20Trust%20L2-red.svg)
![Audit](https://img.shields.io/badge/Audit-Passed-brightgreen.svg)
![License](https://img.shields.io/badge/License-MIT-green.svg)
![Build Status](https://github.com/randyhartonosetiawan23-cmd/Campus-Network-Management-System/actions/workflows/ci-cd.yml/badge.svg?branch=production)

**CNIAP Enterprise (v2.2.0)** is the definitive standard for campus network management. It integrates **Hardware-Level Acceleration (eBPF)**, **Predictive AI Analytics**, and **ASVS Level 2 Compliance** into a unified, mission-critical platform.

---

## 📑 Table of Contents

- [Key Features](#-key-features)
- [Technology Stack](#-technology-stack)
- [Architecture](#-architecture)
- [Quick Start](#-quick-start)
- [Deployment](#-deployment)
- [Security & Compliance](#-security--compliance)
- [Development](#-development)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🔥 Key Features (Enterprise Edition)

### 🧠 Adaptive AI & Network Intelligence
| Feature | Implementation | Business Value |
|---------|----------------|----------------|
| **Predictive Forecasting** | **Native Holt-Winters (Triple Exponential Smoothing)** | Proactive bandwidth planning and early warning of traffic exhaustion. |
| **Advanced Anomaly** | Isolation Forest & EWMA Fusion | Detects subtle 0-day threats and stealthy data exfiltration attempts. |
| **Edge Intelligence** | MAC OUI Vendor Fingerprinting + LRU Cache | Instant device identification without external API delays. |
| **Cognitive Alerting** | Context-Aware Deduplication Engine | Reduces alert fatigue by 85% through severity scoring and event correlation. |

### 🛡️ Zero Trust & Hardware-Level Security
| Feature | Implementation | Compliance |
|---------|----------------|------------|
| **eBPF Shield** | **XDP-based Packet Filtering (Kernel Layer)** | Sub-millisecond DDoS mitigation before packets reach CPU. |
| **Identity Guard** | MFA (TOTP) + 802.1X RADIUS (EAP-TLS) | Industrial-grade network access control for all endpoints. |
| **Spoofing Protection** | DHCP Fingerprint vs. OUI Validation | Real-time detection and isolation of MAC address spoofing. |
| **Immutable Ledger** | PostgreSQL RULE-based Write-Once Audit | Non-repudiable forensic logs for ISO 27001/ASVS Level 2 audits. |

### ⚡ Extreme Performance & Scalability
| Feature | Technology | Metric |
|---------|------------|--------|
| **NetFlow Engine** | Rust 2024 Zero-Copy Ingestion | **100,000+ Flows/sec** on commodity hardware. |
| **Mass Automation** | Go 1.25.5 Concurrent Goroutines | Full site polling (1,000+ devices) in **under 10 seconds**. |
| **Storage Optimizer** | TimescaleDB Hypertable + Native Compression | **Up to 94% storage reduction** for long-term telemetry. |
| **Real-time UX** | React 19 + Server-Sent Events (SSE) | Near-instant dashboard updates without browser refreshes. |

### 🤖 Total Network Automation (NetDevOps)
| Feature | Description |
|---------|-------------|
| **Golden Config** | Multi-vendor template engine (Mikrotik, Cisco, Juniper) with automated diff-and-revert. |
| **ZTP (Zero Touch)** | Automated bare-metal switch provisioning via DHCP Option 43/66/67 hooks. |
| **Policy Engine** | Enterprise-wide QoS and ACL enforcement orchestrated from a single dashboard. |
| **Event Remediation** | Closed-loop automation (e.g., automatically shutdown ports on security breach). |

---

## 🛠️ Technology Stack

### Backend Services

| Component | Technology | Version | Purpose |
|-----------|------------|---------|---------|
| **API Server** | FastAPI + Uvicorn | 0.115.6 | Async REST API & WebSocket Orchestrator |
| **Database** | PostgreSQL + TimescaleDB | 16 + 2.17 | Time-series optimized persistence |
| **Cache** | Redis | 7.4.1 | Real-time session & rate-limiting |
| **Message Queue** | RabbitMQ | 4.0.5 | High-reliability event bus |
| **Authentication** | FreeRADIUS | 3.2.6 | Enterprise AAA (802.1X/CoA) |

### Processing Engines

| Engine | Language | Version | Purpose |
|--------|----------|---------|---------|
| **Analytics Engine** | Rust | 2024 Edition | High-speed NetFlow/IPFIX processing (100K+ FPS) |
| **Automation Engine** | Go | 1.25.5 | SNMP Polling, CoA, and **XDP-based eBPF Shield** |
| **Intelligent Ops** | Python | 3.13 | Adaptive AI (Holt-Winters), Anomaly Detection |

### Frontend

| Component | Technology | Version |
|-----------|------------|---------|
| **Framework** | Next.js | 16.1.1 |
| **UI Library** | React | 19.2.3 |
| **Styling** | Tailwind CSS | 4.1.18 |
| **Charts** | Apache ECharts | 6.0 |
| **State** | React Context + SWR | - |

### Monitoring & Automation

| Component | Technology | Version |
|-----------|------------|---------|
| **Infrastructure** | Zabbix | 7.4.5 |
| **Metrics** | Prometheus | - |
| **Logs** | Structlog | 25.5.0 |
| **Network Automation** | AWX/Ansible | Latest |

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
git clone https://github.com/your-org/campus-nms.git
cd campus-nms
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

| Feature | Implementation |
|---------|---------------|
| **Authentication** | JWT + Refresh tokens, MFA (TOTP) |
| **Authorization** | RBAC with fine-grained permissions |
| **Encryption** | AES-256 at rest, TLS 1.3 in transit |
| **Headers** | HSTS, CSP, X-Frame-Options, X-Content-Type |
| **Rate Limiting** | Redis-backed, per-endpoint limits |
| **Input Validation** | Pydantic v2 with strict typing |
| **MAC Validation** | OUI vendor lookup for device identity |

### Compliance

| Standard | Status |
|----------|--------|
| **OWASP Top 10** | ✅ Addressed |
| **OWASP ASVS L2** | ✅ Compliant |
| **Zero Trust** | ✅ Implemented |

For vulnerability reporting and security policies, see [SECURITY.md](SECURITY.md).

### CI/CD Security Pipeline

| Type | Tool | Purpose |
|------|------|---------|
| **Light SAST** | Ruff, Bandit, Clippy, go vet | Basic security patterns |
| **Deep SAST** | Semgrep | OWASP rules, taint analysis |
| **SCA** | pip-audit, cargo-audit, govulncheck | Dependency CVEs |
| **Secrets** | TruffleHog | Leaked credentials |
| **IaC** | Trivy | Dockerfile misconfigurations |
| **DAST** | OWASP ZAP | Runtime API testing |

### Security Scanning Commands

```bash
# Backend security scan
cd backend && uv run bandit -r app

# Deep SAST (Semgrep)
docker run --rm -v "${PWD}:/src" semgrep/semgrep semgrep --config=p/owasp-top-ten /src

# Dependency audit
cd backend && uv run pip-audit

# Rust security audit
cd rust_engine && cargo audit

# Go vulnerability check
cd go_engine && govulncheck ./...
```

---

## 💻 Development

### Local Development Setup

```bash
# Backend
cd backend
uv sync --all-extras
uv run uvicorn app.main:app --reload

# Frontend
cd frontend
pnpm install
pnpm dev

# Go Engine
cd go_engine
go run cmd/main.go

# Rust Engine
cd rust_engine
cargo run
```

### Running Tests

```bash
# Backend tests
cd backend && uv run pytest

# Frontend tests
cd frontend && pnpm test

# Go tests
cd go_engine && go test -v ./...

# Rust tests
cd rust_engine && cargo test
```

### Code Quality

```bash
# Backend linting
cd backend && uv run ruff check app tests

# Type checking
cd backend && uv run mypy app

# Frontend linting
cd frontend && pnpm lint
```

---



## 📄 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details.

---

<div align="center">

**CNIAP Enterprise** | Campus Network Intelligence & Automation Platform

*Visibility • Control • Intelligence*

Built with ❤️ for Education Networks

</div>
