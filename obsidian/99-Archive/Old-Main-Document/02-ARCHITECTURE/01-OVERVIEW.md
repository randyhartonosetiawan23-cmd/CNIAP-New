# 🏗️ Architecture Overview & Classification

## 1. Architecture Category

### Type: **Distributed Microservices + Event-Driven Hybrid**

CNIAP (Campus Network Intelligence & Access Platform) menggunakan arsitektur hybrid yang menggabungkan:

| Pattern | Implementation | Purpose |
|---------|---------------|---------|
| **Microservices** | 6+ independent services | Loose coupling, independent scaling |
| **Event-Driven** | RabbitMQ message bus | Async processing, service decoupling |
| **Layered** | 7 logical layers | Separation of concerns |
| **API Gateway** | FastAPI Backend | Single entry point, orchestration |
| **CQRS-lite** | Separate analytics path | Read optimization for reporting |

```mermaid
flowchart TB
    subgraph "Architecture Style"
        MS[Microservices]
        ED[Event-Driven]
        LA[Layered]
    end

    MS --> |Services communicate via| ED
    ED --> |Organized in| LA

    style MS fill:#4CAF50,color:#fff
    style ED fill:#FF9800,color:#fff
    style LA fill:#2196F3,color:#fff
```

---

## 2. Why This Architecture?

| Requirement | Solution | Trade-off |
|-------------|----------|-----------|
| **High availability** | Stateless services + Redis sessions | Added complexity |
| **Real-time RADIUS** | Direct DB access from FreeRADIUS | Tight coupling to schema |
| **Async processing** | RabbitMQ + TaskIQ | Eventual consistency |
| **Performance monitoring** | Separate Zabbix stack | Additional infrastructure |
| **Multi-protocol** | Rust/Go engines for NetFlow/SNMP | Polyglot complexity |

---

## 3. The 7-Layer Model

```mermaid
flowchart TB
    subgraph "Layer 1: Presentation"
        direction LR
        FE[Next.js Frontend<br/>:3000]
        Portal[Captive Portal<br/>Static HTML]
        style FE fill:#61DAFB
        style Portal fill:#61DAFB
    end

    subgraph "Layer 2: Control Plane"
        API[FastAPI Backend<br/>:8000<br/>─────────────<br/>• REST API Gateway<br/>• Business Logic<br/>• RBAC Authorization<br/>• Policy Engine<br/>• Job Orchestration]
        style API fill:#4CAF50,color:#fff
    end

    subgraph "Layer 3: AAA Execution"
        RADIUS[FreeRADIUS<br/>:1812/1813 UDP<br/>─────────────<br/>• Auth Protocol<br/>• Accounting<br/>• CoA/EAP<br/>• Group Policies]
        style RADIUS fill:#2196F3,color:#fff
    end

    subgraph "Layer 4: High-Performance Engines"
        direction LR
        RUST[Rust Engine<br/>:8090<br/>─────────────<br/>• NetFlow/IPFIX<br/>• sFlow Collection<br/>• Pre-aggregation]
        GO[Go Engine<br/>:8091<br/>─────────────<br/>• Config Deploy<br/>• SNMP Polling<br/>• Mass CoA]
        style RUST fill:#FF9800,color:#fff
        style GO fill:#00BCD4,color:#fff
    end

    subgraph "Layer 5: Background Processing"
        direction LR
        WORKER[TaskIQ Worker<br/>─────────────<br/>• Async Jobs<br/>• Email/Alerts]
        SCHED[TaskIQ Scheduler<br/>─────────────<br/>• Cron Jobs<br/>• Reports]
        style WORKER fill:#9C27B0,color:#fff
        style SCHED fill:#9C27B0,color:#fff
    end

    subgraph "Layer 6: Monitoring"
        ZABBIX[Zabbix Stack<br/>:8081<br/>─────────────<br/>• Discovery<br/>• Alerting<br/>• Metrics]
        style ZABBIX fill:#E91E63,color:#fff
    end

    subgraph "Layer 7: Data"
        direction LR
        DB[(TimescaleDB<br/>:5432)]
        REDIS[(Redis<br/>:6379)]
        RMQ[RabbitMQ<br/>:5672]
    end

    FE --> API
    Portal --> API
    API <--> RADIUS
    API <--> DB
    API <--> REDIS
    API <--> RMQ
    RADIUS --> DB
    RUST --> DB
    RUST <--> RMQ
    GO <--> RMQ
    GO <--> REDIS
    WORKER <--> RMQ
    SCHED <--> RMQ
    ZABBIX --> DB
```

---

## 4. Layer Responsibilities

### Layer 1: Presentation
| Component | Role | Tech Stack |
|-----------|------|------------|
| **Next.js Frontend** | Admin dashboard, analytics UI | React 19, TypeScript |
| **Captive Portal** | User login page (OAuth/Voucher) | Static HTML, Vanilla JS |

### Layer 2: Control Plane (Orchestrator)
| Component | Primary Role | Does NOT Do |
|-----------|-------------|-------------|
| **FastAPI Backend** | API Gateway, Business Logic, RBAC | Device polling, Packet processing |

**Key Responsibilities:**
- REST API Gateway (single entry point)
- Business logic & validation
- Policy engine & rule evaluation
- Job orchestration (TaskIQ dispatch)
- User/Admin management

### Layer 3: AAA Execution
| Component | Primary Role | Does NOT Do |
|-----------|-------------|-------------|
| **FreeRADIUS** | RADIUS Protocol, Auth/Acct | User CRUD, Business logic |

**Key Responsibilities:**
- RADIUS Access-Request/Accept/Reject
- Accounting Start/Stop/Interim
- CoA (Change of Authorization)
- Group policy application via SQL

### Layer 4: High-Performance Engines
| Component | Primary Role | Performance | Does NOT Do |
|-----------|-------------|-------------|-------------|
| **Rust Engine** | NetFlow/IPFIX/sFlow collection | 100K+ flows/s | AAA, User management |
| **Go Engine** | Device automation, CoA, SNMP, Zabbix | <100ms latency | Policy decisions |

**Why Separate Engines?**
- CPU-intensive packet processing → 🦀 Rust (zero-copy, no GC)
- Concurrent SSH/SNMP/CoA operations → 🔵 Go (goroutines)
- Better memory safety and performance than Python for network I/O

### Layer 5: Background Processing
| Component | Primary Role | Does NOT Do |
|-----------|-------------|-------------|
| **TaskIQ Worker** | Async job execution | Real-time requests |
| **TaskIQ Scheduler** | Cron/scheduled jobs | On-demand jobs |

**Job Types:**
- Email notifications
- Report generation
- Cleanup tasks (expired sessions)
- Zabbix synchronization

### Layer 6: Monitoring
| Component | Primary Role | Does NOT Do |
|-----------|-------------|-------------|
| **Zabbix** | Metrics, Alerting, Discovery | AAA, Billing |

### Layer 7: Data
| Component | Purpose | Data Type |
|-----------|---------|-----------|
| **TimescaleDB** | All persistent data | Relational + Time-series |
| **Redis** | Cache, Sessions, Rate limit | Ephemeral, Key-Value |
| **RabbitMQ** | Message queue | Job messages |

---

## 5. Key Design Principles

### 5.1 Separation of Concerns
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

### 5.2 Data Ownership
- **FastAPI owns:** users, roles, policies, audit_logs
- **FreeRADIUS owns:** radcheck, radreply, radacct, radusergroup
- **Shared (FastAPI writes, RADIUS reads):** nas, radius_profiles
- **Redis owns:** mac_cache, session_tokens, rate_limits

### 5.3 Communication Patterns
| Pattern | Use Case | Example |
|---------|----------|---------|
| **Sync REST** | User-facing requests | Frontend → Backend |
| **Async AMQP** | Background jobs | Backend → Worker via RabbitMQ |
| **Direct SQL** | RADIUS queries | FreeRADIUS → TimescaleDB |
| **UDP** | RADIUS protocol | NAS → FreeRADIUS |

---

## 6. Scaling Strategy

### Horizontal Scaling (Recommended)
| Service | Stateless? | Scale Method |
|---------|------------|--------------|
| Backend | ✅ Yes | Add replicas behind LB |
| Frontend | ✅ Yes | Add replicas behind LB |
| Worker | ✅ Yes | Add workers (auto-balanced) |
| FreeRADIUS | ✅ Yes | Add replicas with shared DB |
| Rust Engine | ⚠️ Partitioned | Shard by flow source |
| Go Engine | ✅ Yes | Add replicas |

### Vertical Scaling
| Service | When to Scale Up |
|---------|------------------|
| TimescaleDB | High query load, large dataset |
| Redis | Memory pressure |
| RabbitMQ | High message throughput |

---

## 7. Security Zones

```mermaid
flowchart TB
    subgraph "Zone 0: Internet [UNTRUSTED]"
        INT[End Users / Attackers]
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

    subgraph "Zone 4: Management [RESTRICTED]"
        ADMIN[Admin Only via VPN]
    end

    INT -->|HTTPS 443| LB
    INT -->|RADIUS 1812| RAD
    LB --> FE
    LB --> BE
    BE --> DB
    BE --> REDIS
    RAD --> DB
    ADMIN -.->|VPN| BE

    style INT fill:#f44336,color:#fff
    style LB fill:#ff9800,color:#fff
    style FE fill:#4caf50,color:#fff
    style BE fill:#4caf50,color:#fff
    style DB fill:#2196f3,color:#fff
    style ADMIN fill:#9c27b0,color:#fff
```

---

_Next: [02-LAYERS.md](./02-LAYERS.md) for detailed layer breakdown_
_See also: [03-COMPONENT-ROLES.md](./03-COMPONENT-ROLES.md) for role matrix_
