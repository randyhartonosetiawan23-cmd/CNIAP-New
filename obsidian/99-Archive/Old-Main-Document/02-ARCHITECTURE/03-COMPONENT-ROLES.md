# 🎯 Component Roles & Responsibilities Matrix

## 1. Executive Summary

CNIAP menggunakan **arsitektur hybrid polyglot** untuk mencapai standar enterprise:
- **FastAPI (Python):** Control Plane, Business Logic, ML/Analytics
- **Go Engine:** High-Performance Network I/O, Device Automation
- **Rust Engine:** Ultra-High Performance Data Plane, Flow Processing

> [!IMPORTANT]
> **Strategi Hybrid:** Menutupi kelemahan Python (GIL, performance) dengan Go/Rust untuk operasi high-throughput, sambil mempertahankan kekuatan Python untuk rapid development dan ML ecosystem.

---

## 2. Enterprise Role Matrix

```mermaid
flowchart TB
    subgraph "Control Plane [Python/FastAPI]"
        direction LR
        API[API Gateway\n13K req/s]
        BIZ[Business Logic]
        ML[ML/Analytics\nscikit-learn]
    end

    subgraph "Data Plane [Rust]"
        direction LR
        FLOW[NetFlow/sFlow\n100K+ flows/s]
        CACHE[High-Perf Cache\n<1ms lookup]
    end

    subgraph "Network Plane [Go]"
        direction LR
        COA[CoA/Disconnect\n<100ms]
        SNMP[SNMP Polling\n1000+ devices]
        ZABBIX[Zabbix Sync]
    end

    API --> RMQ[RabbitMQ]
    RMQ --> COA
    RMQ --> FLOW

    style API fill:#4CAF50,color:#fff
    style FLOW fill:#FF5722,color:#fff
    style COA fill:#00BCD4,color:#fff
```

| Component | Primary Role | Performance Target | Does NOT Do | Owner |
|-----------|-------------|-------------------|-------------|-------|
| **FastAPI** | API Gateway, Business Logic | 13K req/s, <300ms p95 | Device polling, Packet processing | Backend |
| **Go Engine** | Network Automation, CoA | <100ms latency, 10K+ concurrent | Policy decisions, User CRUD | Platform |
| **Rust Engine** | Flow Collection, Cache | 100K+ flows/s, <1ms cache | AAA, Business decisions | Platform |
| **FreeRADIUS** | RADIUS Protocol | 1000+ TPS, <50ms auth | User CRUD, Business logic | Network |
| **TaskIQ** | Async Jobs, Scheduling | Handle 1000+ pending jobs | Real-time requests | Backend |
| **Zabbix** | Monitoring, Alerting | 10K+ metrics/min | AAA, Billing | Ops |
| **TimescaleDB** | Persistent Data | 100K+ inserts/s | Real-time cache | DBA |
| **Redis** | Session/Cache | 1M+ ops/s, <1ms | Persistent storage | Backend |
| **RabbitMQ** | Message Queue | 50K+ msg/s | Data storage | Platform |

---

## 3. Detailed Role Breakdown

### 3.1 FastAPI Backend - "The Brain" (Control Plane)

```mermaid
flowchart LR
    subgraph "FastAPI Responsibilities"
        A[API Gateway\nRate Limiting\nAuth]
        B[Business Logic\nCRUD\nValidation]
        C[Policy Engine\nRule Evaluation]
        D[ML Pipeline\nscikit-learn]
        E[Job Dispatch\nTaskIQ]
    end

    Client --> A --> B --> C --> D
    B --> DB[(PostgreSQL)]
    C --> E --> RMQ[RabbitMQ]
```

**✅ FastAPI DOES:**
| Category | Features | Why Python |
|----------|----------|------------|
| **API Gateway** | REST endpoints, auth, rate limiting | FastAPI auto-docs, middleware |
| **Business Logic** | User CRUD, policies, billing | Rapid development |
| **ML/Analytics** | Anomaly detection, forecasting | scikit-learn, pandas native |
| **Orchestration** | Job scheduling, workflow coordination | TaskIQ integration |
| **Integration** | OAuth, email, webhooks | Rich library ecosystem |

**❌ FastAPI does NOT:**
| Don't Do | Why | Use Instead |
|----------|-----|-------------|
| Device polling (SNMP) | GIL limits concurrency | Go Engine |
| Packet processing | Python too slow | Rust Engine |
| High-freq cache lookups | Need <1ms latency | Rust Engine |
| Mass CoA operations | Need 10K+ concurrent | Go Engine |
| Direct RADIUS protocol | Use specialized server | FreeRADIUS |

**📊 Performance Optimizations:**
```yaml
Connection Pooling:
  asyncpg: 50 connections
  Redis: 100 connections

Caching Strategy:
  Query Results: Redis (5-min TTL)
  API Responses: Redis (1-min TTL)
  Session Tokens: Redis (30-min TTL)

Serialization:
  JSON: orjson (10x faster than stdlib)

Workers:
  Gunicorn: 4 workers
  Uvicorn: per-worker event loop
```

---

### 3.2 Go Engine - "The Network Executor" (Network Plane)

```mermaid
flowchart LR
    subgraph "Go Engine High-Performance I/O"
        COA[CoA Sender\n<100ms per request]
        SNMP[SNMP Poller\n1000+ devices parallel]
        ZABBIX[Zabbix Sync\nHost CRUD, Alerts]
        SSH[SSH Executor\nConfig Push]
    end

    RMQ[RabbitMQ] --> COA
    RMQ --> SNMP
    RMQ --> ZABBIX

    COA --> NAS[Mikrotik/NAS]
    SNMP --> DEVICES[Network Devices]
    ZABBIX --> ZAPI[Zabbix API]
```

**✅ Go Engine DOES:**
| Category | Features | Performance Target |
|----------|----------|-------------------|
| **CoA Operations** | Disconnect, mass disconnect | <100ms single, <5s for 100 users |
| **SNMP Polling** | Interface metrics, client count | 100 devices in <10s |
| **Zabbix Sync** | Host CRUD, alert fetch | 1000 hosts in <30s |
| **SSH Operations** | Config push, backup | Concurrent to 50 devices |
| **Discovery** | Network scanning | Scan /24 in <60s |

**Why Go for Network Operations:**
| Advantage | Benefit for CNIAP |
|-----------|-------------------|
| **Goroutines** | 10K+ concurrent connections, minimal memory |
| **Native UDP/TCP** | Direct CoA packet construction |
| **Single Binary** | No dependencies, easy deployment |
| **Cross-compile** | Same code for Linux/Windows |
| **SNMP Libraries** | gosnmp, production-proven |

**🔌 Integration with Zabbix:**
```go
// Zabbix Host Sync Flow
1. FastAPI triggers: RMQ → go.zabbix.sync
2. Go Engine fetches NAS list from DB
3. Go Engine calls Zabbix API:
   - host.create: New NAS → Zabbix host
   - host.update: Changed NAS → Update template
   - host.delete: Removed NAS → Disable in Zabbix
4. Go Engine fetches alerts: problem.get
5. Go Engine publishes: go.zabbix.alerts → RMQ
6. FastAPI stores alerts for dashboard
```

**🔌 Integration with FreeRADIUS:**
```go
// CoA Disconnect Flow (RFC 5176)
1. FastAPI triggers: RMQ → go.coa.requests
   {session_id, nas_ip, username, acct_session_id}
2. Go Engine builds Disconnect-Request packet:
   - User-Name
   - Acct-Session-Id
   - Message-Authenticator (HMAC-MD5)
3. Go Engine sends UDP to NAS:3799
4. Go waits for Disconnect-ACK/NAK
5. Go publishes result: go.coa.results → RMQ
```

---

### 3.3 Rust Engine - "The Packet Machine" (Data Plane)

```mermaid
flowchart LR
    subgraph "Rust Ultra-High Performance"
        NF[NetFlow Parser\n100K+ flows/s]
        AGG[Pre-aggregator\n1-min/5-min buckets]
        CACHE[High-Perf Cache\n<1ms lookup]
        TOP[Top Talkers\nReal-time ranking]
    end

    ROUTER[Routers] -->|UDP :2055| NF
    NF --> AGG --> DB[(TimescaleDB)]
    NF --> TOP --> RMQ[RabbitMQ]
    CACHE <-->|gRPC| RADIUS[FreeRADIUS]
```

**✅ Rust Engine DOES:**
| Category | Features | Performance Target |
|----------|----------|-------------------|
| **Flow Collection** | NetFlow v5/v9, sFlow, IPFIX | 100K+ flows/sec |
| **Pre-aggregation** | 1-min, 5-min buckets | <10ms per batch |
| **Batch Writing** | TimescaleDB hypertables | 50K+ inserts/sec |
| **Top Talkers** | Real-time top N IPs | Update every 5s |
| **High-Perf Cache** | MAC auth, session lookup | <1ms, 1M+ ops/s |

**Why Rust for Flow Data:**
| Advantage | Benefit for CNIAP |
|-----------|-------------------|
| **Zero-copy parsing** | Parse packets without allocation |
| **No GC pauses** | Predictable <1ms latency |
| **SIMD operations** | Vectorized aggregation |
| **Memory safety** | No buffer overflows |
| **Tokio async** | 100K+ concurrent connections |

**🔌 Integration with FreeRADIUS (Future):**
```rust
// High-Performance MAC Cache (Future Phase)
// FreeRADIUS → Rust (gRPC) → Response

1. FreeRADIUS receives Access-Request
2. FreeRADIUS calls Rust via gRPC:
   rust_cache.lookup(mac_address)
3. Rust checks in-memory HashMap (O(1))
4. If HIT: Return user attributes (<1ms)
5. If MISS: FreeRADIUS queries PostgreSQL
6. FreeRADIUS populates cache via Rust

// Performance: Redis ~5ms → Rust <1ms
```

---

### 3.4 FreeRADIUS - "The Protocol Executor"

```mermaid
sequenceDiagram
    participant NAS as MikroTik/NAS
    participant RADIUS as FreeRADIUS
    participant CACHE as Redis/Rust
    participant DB as PostgreSQL
    participant GO as Go Engine

    NAS->>RADIUS: Access-Request (MAC/User)
    RADIUS->>CACHE: Check MAC Cache
    alt Cache HIT (<5ms)
        CACHE-->>RADIUS: User attributes
    else Cache MISS
        RADIUS->>DB: SELECT radcheck/radreply
        DB-->>RADIUS: Attributes
        RADIUS->>CACHE: Populate cache
    end
    RADIUS->>DB: SELECT radgroupreply (policies)
    RADIUS-->>NAS: Access-Accept + VLAN + BW

    Note over NAS,GO: Session Disconnect (CoA)
    GO->>NAS: Disconnect-Request (UDP :3799)
    NAS-->>GO: Disconnect-ACK
```

**✅ FreeRADIUS DOES:**
| Category | Features |
|----------|----------|
| **Authentication** | PAP, CHAP, MS-CHAPv2, EAP-PEAP, EAP-TLS |
| **Authorization** | Group policies, VLAN assignment, bandwidth |
| **Accounting** | Session tracking via radacct |
| **CoA Handling** | Receive and process RFC 5176 requests |

**❌ FreeRADIUS does NOT:**
- Create/Update/Delete users (FastAPI does)
- Make business decisions (just executes SQL results)
- Send notifications (TaskIQ does)
- Generate reports (FastAPI + TaskIQ)

---

## 4. Data Ownership Matrix

```mermaid
flowchart TB
    subgraph "FastAPI Writes"
        style A fill:#4CAF50,color:#fff
        A[users, roles, policies\nsubnets, vlans, nas\naudit_logs, vouchers]
    end

    subgraph "Go Engine Writes"
        style B fill:#00BCD4,color:#fff
        B[zabbix_alerts, snmp_metrics\ncoa_logs, discovery_results]
    end

    subgraph "Rust Engine Writes"
        style C fill:#FF5722,color:#fff
        C[flow_records, aggregations\ntop_talkers, anomaly_flags]
    end

    subgraph "FreeRADIUS Writes"
        style D fill:#2196F3,color:#fff
        D[radacct, radpostauth]
    end

    subgraph "Shared Read"
        style E fill:#9C27B0,color:#fff
        E[nas, radius_profiles\nusers, policies]
    end
```

| Data Category | Primary Writer | Readers | Storage |
|---------------|----------------|---------|---------|
| Users, Roles, Policies | FastAPI | All | PostgreSQL |
| RADIUS Attributes | FastAPI | FreeRADIUS | PostgreSQL |
| RADIUS Accounting | FreeRADIUS | FastAPI, Reports | PostgreSQL |
| Session Cache | FastAPI | FreeRADIUS, Rust | Redis |
| Flow Records | Rust | Analytics | TimescaleDB |
| SNMP Metrics | Go | Dashboard | TimescaleDB |
| Zabbix Alerts | Go | Dashboard | PostgreSQL |
| CoA Logs | Go | Audit | PostgreSQL |

---

## 5. Request Routing Decision

```mermaid
flowchart TD
    REQ[Incoming Request] --> TYPE{Protocol?}

    TYPE -->|HTTP REST| API[FastAPI]
    TYPE -->|RADIUS| RADIUS[FreeRADIUS]
    TYPE -->|NetFlow/sFlow| RUST[Rust Engine]
    TYPE -->|SNMP/SSH| GO[Go Engine]

    API --> ASYNC{Async Job?}
    ASYNC -->|Yes| WORKER[TaskIQ → RabbitMQ]
    ASYNC -->|No| RESP[Direct Response]

    WORKER --> ENGINE{Engine Needed?}
    ENGINE -->|Network I/O| GO
    ENGINE -->|Data Processing| RUST
    ENGINE -->|Report/ML| WORKER
```

| Request Type | Handler | Performance | Why |
|--------------|---------|-------------|-----|
| REST API (CRUD) | FastAPI | <300ms | Pydantic validation, ORM |
| RADIUS Auth | FreeRADIUS | <50ms | Specialized protocol |
| Session Disconnect | FastAPI → Go | <100ms | Concurrent UDP |
| Bulk Disconnect | FastAPI → Go | <5s/100 users | Goroutines |
| NetFlow Ingestion | Rust | 100K/s | Zero-copy parsing |
| SNMP Polling | Go | 100 devices/10s | Concurrent I/O |
| ML Training | TaskIQ | Background | CPU-intensive |
| Report Generation | TaskIQ | Background | Long-running |

---

## 6. High-Throughput Load Distribution

```
                        ┌─────────────────────────────────────────┐
                        │           NGINX (Load Balancer)          │
                        │           Rate Limit: 10K req/s          │
                        └────────────────┬────────────────────────┘
                                         │
              ┌──────────────────────────┼──────────────────────────┐
              │                          │                          │
              ▼                          ▼                          ▼
    ┌─────────────────┐      ┌─────────────────┐      ┌─────────────────┐
    │  FastAPI #1     │      │  FastAPI #2     │      │  FastAPI #3     │
    │  4 workers      │      │  4 workers      │      │  4 workers      │
    │  ~4K req/s      │      │  ~4K req/s      │      │  ~4K req/s      │
    └────────┬────────┘      └────────┬────────┘      └────────┬────────┘
             │                        │                        │
             └────────────────────────┴────────────────────────┘
                                      │
                                      ▼
                        ┌─────────────────────────────────────────┐
                        │             RabbitMQ                     │
                        │        (Message Distribution)            │
                        └────────────────┬────────────────────────┘
                                         │
              ┌──────────────────────────┼──────────────────────────┐
              │                          │                          │
              ▼                          ▼                          ▼
    ┌─────────────────┐      ┌─────────────────┐      ┌─────────────────┐
    │  Go Engine      │      │  Rust Engine    │      │  TaskIQ Worker  │
    │  ~60K conn      │      │  ~100K flows/s  │      │  ~1K jobs/min   │
    │  256MB RAM      │      │  512MB RAM      │      │  512MB RAM      │
    └─────────────────┘      └─────────────────┘      └─────────────────┘
```

**Scale Triggers:**
| Component | Scale When | Scale How |
|-----------|------------|-----------|
| FastAPI | Latency >300ms | Add replica (horizontal) |
| Go Engine | CPU >80% | Add CPU (vertical first) |
| Rust Engine | Flow drop >1% | Add CPU/memory |
| TaskIQ | Queue >100 jobs | Add worker replica |

---

## 7. Anti-Patterns (What NOT to Do)

| ❌ Anti-Pattern | ✅ Correct Approach | Impact |
|----------------|---------------------|--------|
| FastAPI polling SNMP | Dispatch to Go Engine | Avoid GIL blocking |
| FreeRADIUS HTTP calls | Use SQL or sync job | RADIUS must be fast |
| Frontend calling DB | Go through FastAPI API | Security, validation |
| Go Engine evaluating policies | FastAPI evaluates, Go executes | Single source of truth |
| Python processing NetFlow | Use Rust Engine | 100x performance gap |
| Storing sessions in PostgreSQL | Use Redis | <5ms vs >50ms |
| Sync Zabbix from FastAPI | Dispatch to Go Engine | Network I/O optimized |

---

## 8. Zabbix Integration Architecture

```mermaid
sequenceDiagram
    participant SCHED as TaskIQ Scheduler
    participant RMQ as RabbitMQ
    participant GO as Go Engine
    participant ZABBIX as Zabbix API
    participant DB as PostgreSQL
    participant API as FastAPI

    Note over SCHED: Cron: Every 5 minutes
    SCHED->>RMQ: go.zabbix.sync
    RMQ->>GO: Consume job

    GO->>DB: SELECT nas WHERE zabbix_sync = true
    DB-->>GO: NAS list

    loop Each NAS
        GO->>ZABBIX: host.get(name=nas.name)
        alt Not exists
            GO->>ZABBIX: host.create(...)
        else Exists
            GO->>ZABBIX: host.update(...)
        end
    end

    GO->>ZABBIX: problem.get(recent=true)
    ZABBIX-->>GO: Active problems
    GO->>RMQ: go.zabbix.alerts
    RMQ->>API: Consume alerts
    API->>DB: INSERT zabbix_alerts
```

---

## 9. FreeRADIUS Integration Architecture

```mermaid
flowchart TB
    subgraph "Authentication Flow"
        NAS[MikroTik NAS] -->|UDP :1812| RADIUS[FreeRADIUS]
        RADIUS -->|SQL| DB[(PostgreSQL)]
        RADIUS -->|Cache Check| REDIS[(Redis)]
    end

    subgraph "Session Control Flow"
        API[FastAPI] -->|RMQ| GO[Go Engine]
        GO -->|UDP :3799| NAS
    end

    subgraph "Data Sync Flow"
        API -->|CRUD| DB
        RADIUS -->|Read| DB
    end

    style RADIUS fill:#2196F3,color:#fff
    style GO fill:#00BCD4,color:#fff
    style API fill:#4CAF50,color:#fff
```

| Integration Point | Protocol | Data Flow |
|-------------------|----------|-----------|
| User Auth | RADIUS (UDP :1812) | NAS → FreeRADIUS → PostgreSQL |
| Session Control | CoA (UDP :3799) | FastAPI → Go → NAS |
| User Sync | SQL | FastAPI → radcheck/radreply |
| Policy Sync | SQL | FastAPI → radgroupcheck/radgroupreply |
| Session Logs | SQL | FreeRADIUS → radacct → FastAPI (read) |
| MAC Cache | Redis | FastAPI populate, FreeRADIUS read |

---

_See also: [13-ENGINE-ARCHITECTURE.md](./13-ENGINE-ARCHITECTURE.md) for implementation details_
_See also: [14-DATA-ARCHITECTURE.md](./14-DATA-ARCHITECTURE.md) for database schema_
