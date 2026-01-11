    # 🏗️ CNIAP - Complete System Architecture

**Campus Network Intelligence & Access Platform**
**Version:** 2.6.2 | **Date:** 2025-12-19

---

## 📋 Overview

CNIAP adalah platform manajemen jaringan kampus berbasis arsitektur **Polyglot Microservices** yang mengintegrasikan:

| Engine | Language | Role | Port |
|--------|----------|------|------|
| **Control Plane** | Python (FastAPI) | CRUD, Auth, Business Logic | 8000 |
| **Network Plane** | Go | CoA, SNMP, Zabbix Sync | 8091 |
| **Data Plane** | Rust | NetFlow, High-speed Caching | 8090 |
| **Frontend** | Next.js | Web UI | 3000 |
| **RADIUS** | FreeRADIUS | AAA Server | 1812/1813 |

---

## 🔌 Service Architecture

```mermaid
graph TB
    subgraph "Frontend Layer"
        UI[Next.js Frontend<br/>:3000]
    end

    subgraph "API Gateway"
        API[FastAPI Backend<br/>:8000]
    end

    subgraph "Processing Engines"
        GO[Go Engine<br/>:8091<br/>CoA/SNMP/Zabbix]
        RUST[Rust Engine<br/>:8090<br/>NetFlow/Cache]
    end

    subgraph "AAA Layer"
        RADIUS[FreeRADIUS<br/>:1812-1813]
    end

    subgraph "Data Layer"
        DB[(PostgreSQL<br/>TimescaleDB<br/>:5432)]
        REDIS[(Redis<br/>:6379)]
        MQ[RabbitMQ<br/>:5672]
    end

    subgraph "External"
        NAS[Network Devices<br/>MikroTik/Cisco]
        ZABBIX[Zabbix Server]
        USERS((End Users))
    end

    USERS --> UI
    UI --> API
    API --> DB
    API --> REDIS
    API --> MQ
    API --> RADIUS

    MQ --> GO
    MQ --> RUST

    GO --> NAS
    GO --> ZABBIX
    GO --> DB

    RUST --> DB

    NAS --> RADIUS
    RADIUS --> DB
```

---

## 🔐 Authentication Flow

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend
    participant API as FastAPI
    participant DB as PostgreSQL
    participant REDIS as Redis
    participant RADIUS as FreeRADIUS

    Note over U,RADIUS: 1. Web Login Flow
    U->>FE: Enter credentials
    FE->>API: POST /auth/login
    API->>DB: Verify user
    API->>API: Check password (Argon2id)

    alt MFA Enabled
        API->>FE: Return MFA challenge
        U->>FE: Enter OTP
        FE->>API: POST /auth/mfa/verify
    end

    API->>REDIS: Store session
    API->>FE: Return JWT token
    FE->>U: Redirect to dashboard

    Note over U,RADIUS: 2. RADIUS Auth Flow
    U->>NAS: Connect to WiFi
    NAS->>RADIUS: Access-Request
    RADIUS->>DB: Verify credentials
    DB-->>RADIUS: User data + policy
    RADIUS-->>NAS: Access-Accept + VLAN
    NAS-->>U: Connected
```

---

## 📡 Network Control Flow (CoA)

```mermaid
sequenceDiagram
    participant ADMIN as Admin
    participant API as FastAPI
    participant MQ as RabbitMQ
    participant GO as Go Engine
    participant NAS as Network Device
    participant USER as User Session

    ADMIN->>API: POST /sessions/{id}/disconnect
    API->>MQ: Publish disconnect_user message
    MQ->>GO: Consume message
    GO->>GO: Build CoA Packet (RFC 5176)
    GO->>NAS: Send Disconnect-Request (UDP:3799)
    NAS->>USER: Terminate session
    NAS-->>GO: Disconnect-ACK
    GO->>API: Update session status
    API-->>ADMIN: Session disconnected
```

---

## 📊 Data Flow (NetFlow)

```mermaid
flowchart LR
    subgraph "Network Devices"
        R1[Router 1]
        R2[Router 2]
        SW[Switch]
    end

    subgraph "Data Plane"
        RUST[Rust Engine<br/>UDP:2055]
        CACHE[(In-Memory Cache)]
        AGG[Aggregator]
    end

    subgraph "Storage"
        TS[(TimescaleDB)]
    end

    subgraph "Analytics"
        API[FastAPI]
        ML[ML Models]
    end

    R1 -->|NetFlow v5| RUST
    R2 -->|NetFlow v9| RUST
    SW -->|sFlow| RUST

    RUST --> CACHE
    RUST --> AGG
    AGG -->|1-min rollup| TS
    AGG -->|5-min rollup| TS

    TS --> API
    API --> ML
    ML -->|Anomaly Detection| API
```

---

## 🗄️ Database Schema (Simplified)

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : has
    USERS ||--o{ DEVICES : owns
    USERS }o--|| GROUPS : belongs_to
    GROUPS ||--o{ POLICIES : has

    NAS ||--o{ SESSIONS : hosts
    NAS }o--|| SITES : located_at

    SITES ||--o{ VLANS : contains
    VLANS ||--o{ SUBNETS : has

    VOUCHERS }o--|| PROFILES : uses
    PROFILES ||--o{ QOS_RULES : defines

    USERS {
        int id PK
        string username UK
        string password_hash
        bool is_active
        int group_id FK
    }

    SESSIONS {
        int id PK
        int user_id FK
        int nas_id FK
        datetime start_time
        bigint bytes_in
        bigint bytes_out
    }

    NAS {
        int id PK
        string ip_address UK
        string secret
        int site_id FK
    }
```

---

## 🛡️ Security Architecture

```mermaid
flowchart TB
    subgraph "Zero Trust Layers"
        L1[Layer 1: Network<br/>TLS 1.3, mTLS]
        L2[Layer 2: Identity<br/>JWT, MFA, OAuth]
        L3[Layer 3: Authorization<br/>RBAC, Policy Engine]
        L4[Layer 4: Data<br/>Argon2id, AES-256]
    end

    subgraph "OWASP Controls"
        A1[A1: Access Control ✅]
        A2[A2: Crypto Failures ✅]
        A3[A3: Injection ✅]
        A5[A5: Security Config ✅]
        A7[A7: XSS ✅]
        A9[A9: Logging ✅]
    end

    L1 --> L2 --> L3 --> L4

    L1 -.-> A5
    L2 -.-> A1
    L3 -.-> A1
    L4 -.-> A2
```

---

## 🐳 Docker Services Status

| Service | Container | Port | Status |
|---------|-----------|------|--------|
| **Database** | campus_nms_db_dev | 5432 | ✅ Healthy |
| **Redis** | campus_nms_redis_dev | 6379 | ✅ Healthy |
| **RabbitMQ** | campus_nms_rabbitmq_dev | 5672, 15672 | ✅ Healthy |
| **Backend** | campus_nms_backend_dev | 8000 | ✅ Healthy |
| **Frontend** | campus_nms_frontend_dev | 3000 | ✅ Healthy |
| **Go Engine** | campus_nms_go_engine_dev | 8091 | ✅ Healthy |
| **Rust Engine** | campus_nms_rust_engine_dev | 8090 | ✅ Healthy |
| **RADIUS** | campus_nms_radius_dev | 1812-1813 | ✅ Running |

---

## 📁 Project Structure

```
campus-nms/
├── backend/                 # 🐍 FastAPI (Control Plane)
│   ├── app/
│   │   ├── api/            # REST endpoints
│   │   ├── core/           # Security, config, middleware
│   │   ├── domains/        # DDD modules (15 domains)
│   │   └── tasks/          # TaskIQ background jobs
│   └── tests/              # Pytest tests
│
├── frontend/               # ⚛️ Next.js (Web UI)
│   ├── src/app/           # 17 pages
│   ├── src/components/    # 16 UI components
│   └── src/utils/         # API client, security utils
│
├── go_engine/             # 🔵 Go (Network Plane)
│   └── internal/
│       ├── coa/           # CoA/PoD sender
│       ├── snmp/          # SNMP poller
│       └── zabbix/        # Zabbix integration
│
├── rust_engine/           # 🦀 Rust (Data Plane)
│   └── src/
│       ├── netflow/       # NetFlow v5/v9 collector
│       ├── sflow/         # sFlow collector
│       └── cache/         # High-speed cache
│
├── infrastructure/        # 🐳 Docker configs
│   ├── docker-compose.dev.yml
│   ├── radius-config/     # FreeRADIUS
│   └── environments/      # .env files
│
└── obsidian/             # 📚 Documentation
    └── 99-Archive/Old-Main-Document/
```

---

## ✅ Architecture Compliance

| Requirement | Status | Notes |
|-------------|--------|-------|
| Polyglot Architecture | ✅ | Python + Go + Rust |
| Zero Trust | ✅ | JWT + MFA + RBAC |
| OWASP Top 10 | ✅ | All controls implemented |
| High Performance | ✅ | 100K+ flows/s (Rust) |
| Scalable | ✅ | Message queue decoupling |
| Secure SDLC | ✅ | Linters, tests, audit logs |
