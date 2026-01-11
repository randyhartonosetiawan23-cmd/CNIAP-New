# 🚀 Engine Architecture & Role Separation

## 1. Multi-Engine Enterprise Strategy

CNIAP menggunakan **arsitektur polyglot enterprise** untuk mencapai throughput tinggi dan skalabilitas:

```mermaid
flowchart TB
    subgraph "Control Plane [Python/FastAPI]"
        direction TB
        FASTAPI[FastAPI Backend\n• API Gateway: 13K req/s\n• Business Logic\n• ML/Analytics\n• Orchestration]
        TASKIQ[TaskIQ Workers\n• Async Jobs\n• Reports\n• ML Training]
    end

    subgraph "Network Plane [Go]"
        direction TB
        GOENG[Go Engine\n• CoA: <100ms\n• SNMP: 1000+ devices\n• Zabbix Sync\n• 10K+ concurrent]
    end

    subgraph "Data Plane [Rust]"
        direction TB
        RUSTENG[Rust Engine\n• NetFlow: 100K+ flows/s\n• Cache: <1ms lookup\n• Pre-aggregation\n• Zero GC pause]
    end

    subgraph "Infrastructure"
        RMQ[RabbitMQ\n50K+ msg/s]
        REDIS[(Redis\n1M+ ops/s)]
        DB[(TimescaleDB\n100K+ inserts/s)]
    end

    subgraph "External Systems"
        ZABBIX[Zabbix API]
        NAS[Mikrotik/NAS]
        RADIUS[FreeRADIUS]
    end

    FASTAPI <--> RMQ
    TASKIQ <--> RMQ
    GOENG <--> RMQ
    RUSTENG <--> RMQ

    GOENG --> ZABBIX
    GOENG --> NAS
    FASTAPI --> REDIS
    RUSTENG --> DB

    style FASTAPI fill:#4CAF50,color:#fff
    style GOENG fill:#00BCD4,color:#fff
    style RUSTENG fill:#FF5722,color:#fff
```

---

## 2. Why Multi-Engine? (Enterprise Justification)

| Aspect | Python (FastAPI) | Go | Rust |
|--------|-----------------|-----|------|
| **Best For** | Business logic, ML | Network I/O | Raw performance |
| **Concurrency** | async/await (GIL limited) | Goroutines (true parallel) | Zero-cost async |
| **Throughput** | ~13K req/s | ~60K req/s | ~100K+ flows/s |
| **Latency p99** | 50-300ms | 5-50ms | <1-5ms |
| **Memory/Instance** | 200-500MB | 20-100MB | 50-200MB |
| **Container Size** | 400MB | 15MB | 30MB |
| **Team Learning** | Native | 1-2 months | 2-4 months |

> [!IMPORTANT]
> **Strategi:** Python untuk kecepatan development + ML ecosystem, Go untuk network I/O, Rust untuk packet processing + cache.

---

## 3. Python (FastAPI) - Control Plane

### 3.1 Responsibilities

| Category | Features | Performance |
|----------|----------|-------------|
| **API Gateway** | REST endpoints, auth, rate limiting | 13K req/s |
| **Business Logic** | User CRUD, policies, billing | <300ms p95 |
| **ML/Analytics** | Anomaly, clustering, forecasting | Background jobs |
| **Orchestration** | Job dispatch, workflow | TaskIQ |
| **Integration** | OAuth, email, webhooks | Async |

### 3.2 Module Structure

```
backend/app/
├── api/v1/                    # REST Endpoints
│   ├── auth.py                # OAuth, JWT
│   ├── users.py               # User CRUD
│   ├── nas.py                 # NAS management
│   ├── sessions.py            # Session control → Go
│   ├── analytics.py           # ML predictions
│   ├── monitoring.py          # Zabbix proxy
│   └── automation.py          # Config push → Go
├── services/                  # Business Logic
│   ├── auth_enhanced_service.py  # Security, rate limit
│   ├── radius_service.py      # RADIUS data sync
│   ├── analytics_service.py   # ML pipeline
│   ├── zabbix_service.py      # Dispatch to Go
│   └── coa_service.py         # Dispatch to Go
├── tasks/                     # TaskIQ Async Jobs
│   ├── ml_training.py         # Model training
│   ├── reports.py             # PDF/Email reports
│   ├── cleanup.py             # Data retention
│   └── sync_jobs.py           # Periodic sync
└── core/
    ├── config.py              # 577-line secure config
    ├── database.py            # asyncpg pool
    └── taskiq_broker.py       # RabbitMQ broker
```

### 3.3 Performance Optimizations

```yaml
# Enterprise Configuration
Connection Pooling:
  asyncpg: 50 connections (DB_POOL_SIZE)
  Redis: 100 connections

Caching (Redis):
  Query Results: 5-min TTL
  API Responses: 1-min TTL
  Session Tokens: 30-min TTL
  MAC Cache: 15-min TTL

Serialization:
  JSON: orjson (10x faster than json)

Workers:
  Gunicorn: 4 workers per instance
  Uvicorn: asyncio event loop
  Replicas: 2-3 for HA

Rate Limiting:
  Global: 60/min per IP
  Login: 5/min per user
  API Write: 30/min
```

### 3.4 FastAPI ←→ Go Engine Communication

```python
# services/coa_service.py
async def disconnect_session(session_id: int, nas_ip: str) -> CoAResult:
    """Dispatch disconnect to Go Engine via RabbitMQ."""
    task_id = str(uuid.uuid4())

    message = {
        "task_id": task_id,
        "action": "disconnect",
        "session_id": session_id,
        "nas_ip": nas_ip,
        "username": session.username,
        "acct_session_id": session.acct_session_id,
    }

    # Publish to Go Engine queue
    await broker.publish(
        message=message,
        queue="go.coa.requests",
        exchange="cniap.direct",
    )

    # Wait for result (with timeout)
    result = await wait_for_result(task_id, timeout=5.0)
    return result
```

---

## 4. Go Engine - Network Automation Plane

### 4.1 Responsibilities

| Category | Features | Performance Target |
|----------|----------|-------------------|
| **CoA Operations** | Disconnect, mass disconnect | <100ms single, <5s/100 users |
| **SNMP Polling** | Interface metrics, clients | 100 devices in <10s |
| **Zabbix Sync** | Host CRUD, alert fetch | 1000 hosts in <30s |
| **SSH Operations** | Config push, backup | 50 concurrent |
| **Discovery** | Network scanning | /24 in <60s |

### 4.2 Why Go for Network Operations?

| Advantage | CNIAP Benefit |
|-----------|---------------|
| **Goroutines** | 10,000+ concurrent connections, <10MB overhead |
| **Native UDP/TCP** | Direct RADIUS CoA packet construction |
| **gosnmp library** | Production-proven SNMP v2c/v3 |
| **Single binary** | 15MB container, no dependencies |
| **gRPC support** | Future Rust integration |

### 4.3 Module Structure

```
go_engine/
├── cmd/engine/
│   └── main.go                  # Entry point, lifecycle
├── internal/
│   ├── radius/                  # RADIUS CoA (RFC 5176)
│   │   ├── coa.go               # Disconnect-Request sender
│   │   ├── packet.go            # Packet builder (UDP)
│   │   ├── authenticator.go     # Message-Authenticator (HMAC-MD5)
│   │   └── mass_disconnect.go   # Batch operations
│   ├── snmp/                    # SNMP Operations
│   │   ├── client.go            # gosnmp wrapper
│   │   ├── poller.go            # Concurrent polling
│   │   ├── metrics.go           # Interface in/out/errors
│   │   └── wireless.go          # Client count
│   ├── zabbix/                  # Zabbix Integration
│   │   ├── client.go            # Zabbix API client
│   │   ├── host_sync.go         # NAS → Zabbix hosts
│   │   ├── alerts.go            # Problem fetching
│   │   └── templates.go         # Template assignment
│   ├── ssh/                     # SSH Operations (Phase 3)
│   │   ├── client.go            # SSH connection pool
│   │   ├── config_push.go       # Config deployment
│   │   └── backup.go            # Config backup
│   └── queue/                   # RabbitMQ Integration
│       ├── consumer.go          # Task consumer
│       ├── publisher.go         # Result publisher
│       └── handlers.go          # Route to handlers
├── pkg/models/                  # Shared structs
│   ├── coa.go
│   ├── snmp.go
│   └── zabbix.go
└── configs/
    └── config.yaml
```

### 4.4 Specific Features & Prioritization

### 4.4 Specific Features & Prioritization

| Feature | Priority | Status | Protocol | Target |
|---------|----------|--------|----------|--------|
| **CoA Disconnect** | 🔴 HIGH | ✅ COMPLETE | UDP :3799 | <100ms |
| **CoA Security** | 🔴 HIGH | ✅ COMPLETE | RFC 3579 | HMAC-MD5 |
| **Zabbix Host Sync** | 🔴 HIGH | ✅ COMPLETE | HTTP | <30s/1000 |
| **Zabbix Alert Fetch** | 🔴 HIGH | ✅ COMPLETE | HTTP | Every 1min |
| **SNMP Polling** | 🟡 MED | ✅ COMPLETE | UDP :161 | 100 dev/10s |
| **Mass Disconnect** | 🟡 MED | ✅ COMPLETE | UDP :3799 | <5s/100 |
| **SNMPv3 Security** | 🔴 HIGH | ✅ COMPLETE | USM (AuthPriv) | SHA/AES |
| **Device Discovery** | 🟢 LOW | 📋 Future | UDP :161 | /24 in 60s |
| **SSH Config Push** | 🟢 LOW | 📋 Future | TCP :22 | 50 concurrent |
| **SSH Config Backup** | 🟢 LOW | 📋 Future | TCP :22 | Daily schedule |

### 4.5 RabbitMQ Queue Design

```yaml
# Go Engine Queues (✅ Implemented 2025-12-14)
Incoming:
  - go.coa.requests      # CoA commands from FastAPI
  - go.snmp.requests     # SNMP poll requests
  - go.zabbix.sync       # Trigger Zabbix sync

Outgoing:
  - go.coa.results       # CoA results → FastAPI
  - go.snmp.results      # SNMP data → FastAPI
  - go.zabbix.alerts     # Zabbix alerts → FastAPI

Exchange: cniap.direct (Direct routing by queue name)
DLQ: cniap.dlq (Dead letter for retry)
Users: campus_nms_go (permissions: ^go\..*)
Status: ✅ Topology defined, client integrated
```

### 4.6 Zabbix Integration (Detailed)

```go
// internal/zabbix/host_sync.go

func (z *ZabbixClient) SyncHosts(ctx context.Context) error {
    // 1. Get NAS list from database
    nas, err := z.db.GetNASWithZabbixSync()
    if err != nil {
        return err
    }

    // 2. Get existing Zabbix hosts
    existingHosts, err := z.GetHostsByGroup("CNIAP-NAS")
    if err != nil {
        return err
    }

    // 3. Sync loop (create/update/disable)
    for _, n := range nas {
        host, exists := existingHosts[n.Name]
        if !exists {
            // Create new host
            err := z.CreateHost(HostCreateParams{
                Host:        n.Name,
                Name:        n.Description,
                Interfaces:  []Interface{{IP: n.IPAddress, Port: 161}},
                Groups:      []HostGroup{{GroupID: CNIAP_NAS_GROUP}},
                Templates:   []Template{{TemplateID: n.TemplateID}},
                Tags:        []Tag{{Tag: "site", Value: n.SiteName}},
            })
        } else if host.NeedsUpdate(n) {
            // Update existing
            err := z.UpdateHost(host.HostID, n)
        }
    }

    // 4. Disable removed NAS
    for name, host := range existingHosts {
        if !nasMap[name] {
            z.DisableHost(host.HostID)
        }
    }

    return nil
}
```

### 4.7 CoA Implementation (RFC 5176)

```go
// internal/radius/coa.go

func (c *CoAClient) Disconnect(req *DisconnectRequest) (*DisconnectResponse, error) {
    // Build RADIUS packet
    packet := radius.NewPacket(radius.CodeDisconnectRequest)
    packet.Add("User-Name", req.Username)
    packet.Add("Acct-Session-Id", req.AcctSessionID)
    packet.Add("NAS-IP-Address", req.NASIP)

    // Add Message-Authenticator (BlastRADIUS mitigation)
    packet.SetMessageAuthenticator(c.secret)

    // Send UDP to NAS:3799
    conn, err := net.DialUDP("udp", nil, &net.UDPAddr{
        IP:   net.ParseIP(req.NASIP),
        Port: 3799,
    })
    if err != nil {
        return nil, err
    }
    defer conn.Close()

    // Set timeout
    conn.SetDeadline(time.Now().Add(5 * time.Second))

    // Send and receive
    _, err = conn.Write(packet.Encode())
    if err != nil {
        return nil, err
    }

    buf := make([]byte, 4096)
    n, err := conn.Read(buf)
    if err != nil {
        return nil, err
    }

    // Parse response
    resp, err := radius.Parse(buf[:n], c.secret)
    return &DisconnectResponse{
        Success: resp.Code == radius.CodeDisconnectACK,
        Latency: time.Since(start),
    }, nil
}
```

---

## 5. Rust Engine - High-Performance Data Plane

### 5.1 Responsibilities

| Category | Features | Performance Target |
|----------|----------|-------------------|
| **Flow Collection** | NetFlow v5/v9, sFlow, IPFIX | 100K+ flows/sec |
| **Pre-aggregation** | 1-min, 5-min buckets | <10ms per batch |
| **Batch Writing** | TimescaleDB hypertables | 50K+ inserts/sec |
| **Top Talkers** | Real-time top N IPs | Every 5 seconds |
| **High-Perf Cache** | MAC lookup (future) | <1ms, 1M+ ops/s |

### 5.2 Why Rust for Data Plane?

| Advantage | CNIAP Benefit |
|-----------|---------------|
| **Zero-copy parsing** | Parse NetFlow without allocation |
| **No GC pauses** | Predictable <1ms latency |
| **SIMD/AVX** | Vectorized aggregation |
| **Memory safety** | No buffer overflows |
| **Tokio async** | 100K+ concurrent UDP sockets |

### 5.3 Module Structure

```
rust_engine/
├── src/
│   ├── main.rs                  # Tokio runtime entry
│   ├── lib.rs                   # Library exports
│   ├── config.rs                # Configuration (TOML)
│   ├── netflow/
│   │   ├── mod.rs
│   │   ├── v5.rs                # NetFlow v5 parser (zero-copy)
│   │   ├── v9.rs                # NetFlow v9 (template-based)
│   │   └── ipfix.rs             # IPFIX parser
│   ├── sflow/
│   │   └── mod.rs               # sFlow parser
│   ├── aggregator/
│   │   ├── mod.rs
│   │   ├── window.rs            # Time-window buckets
│   │   ├── top_talkers.rs       # Real-time top N (heap)
│   │   └── anomaly.rs           # Threshold detection
│   ├── db/
│   │   ├── mod.rs
│   │   └── writer.rs            # sqlx batch insert
│   ├── cache/                   # High-Perf Cache (Future)
│   │   ├── mod.rs
│   │   ├── mac_cache.rs         # MAC → User lookup
│   │   └── session_cache.rs     # Active sessions
│   ├── queue/
│   │   └── rabbit.rs            # lapin client
│   └── api/
│       └── health.rs            # Axum health endpoint
├── Cargo.toml
└── configs/
    └── config.toml
```

### 5.4 Feature Prioritization

| Feature | Priority | Status | Protocol | Target |
|---------|----------|--------|----------|--------|
| **NetFlow v5** | 🟡 MED | 🔴 TODO | UDP :2055 | 100K flows/s |
| **NetFlow v9** | 🟡 MED | 🔴 TODO | UDP :2055 | Template-based |
| **IPFIX** | 🟢 LOW | 📋 Future | UDP :4739 | Extended format |
| **sFlow** | 🟢 LOW | 📋 Future | UDP :6343 | Sampling |
| **1-min Aggregation** | 🟡 MED | 🔴 TODO | Internal | Bucketing |
| **5-min Aggregation** | 🟡 MED | 🔴 TODO | Internal | Summary |
| **Top Talkers** | 🟡 MED | 🔴 TODO | Internal | Top 100/5s |
| **MAC Cache** | 🟡 MED | 📋 Future | gRPC | <1ms lookup |
| **Anomaly Flagging** | 🟢 LOW | 📋 Future | Internal | Threshold |

### 5.5 NetFlow v5 Parser (Zero-Copy)

```rust
// src/netflow/v5.rs

use bytes::Buf;

pub struct NetFlowV5Header {
    pub version: u16,
    pub count: u16,
    pub sys_uptime: u32,
    pub unix_secs: u32,
    pub unix_nsecs: u32,
    pub flow_sequence: u32,
    pub engine_type: u8,
    pub engine_id: u8,
}

pub struct NetFlowV5Record {
    pub src_addr: Ipv4Addr,
    pub dst_addr: Ipv4Addr,
    pub next_hop: Ipv4Addr,
    pub input: u16,
    pub output: u16,
    pub d_pkts: u32,
    pub d_octets: u32,
    pub first: u32,
    pub last: u32,
    pub src_port: u16,
    pub dst_port: u16,
    pub tcp_flags: u8,
    pub prot: u8,
    pub tos: u8,
}

impl NetFlowV5Record {
    /// Zero-copy parsing from bytes
    pub fn parse(buf: &[u8]) -> Result<Self, ParseError> {
        if buf.len() < 48 {
            return Err(ParseError::TooShort);
        }

        Ok(Self {
            src_addr: Ipv4Addr::from(u32::from_be_bytes([buf[0], buf[1], buf[2], buf[3]])),
            dst_addr: Ipv4Addr::from(u32::from_be_bytes([buf[4], buf[5], buf[6], buf[7]])),
            // ... remaining fields
            d_pkts: u32::from_be_bytes([buf[16], buf[17], buf[18], buf[19]]),
            d_octets: u32::from_be_bytes([buf[20], buf[21], buf[22], buf[23]]),
        })
    }
}
```

### 5.6 RabbitMQ Queue Design

```yaml
# Rust Engine Queues (✅ Implemented 2025-12-14)
Incoming:
  - rust.flow.control    # Start/stop collection

Outgoing:
  - rust.flow.stats      # Collection statistics
  - rust.toptalkers      # Real-time top N

Exchange: cniap.direct
DLQ: cniap.dlq
Users: campus_nms_rust (permissions: ^rust\..*)
Status: ✅ Topology defined, client integrated
```

---

## 6. Inter-Engine Communication

### 6.1 Communication Patterns

```mermaid
sequenceDiagram
    participant API as FastAPI
    participant RMQ as RabbitMQ
    participant GO as Go Engine
    participant RUST as Rust Engine
    participant DB as TimescaleDB

    Note over API,RUST: Pattern 1: Request/Response (CoA)
    API->>RMQ: go.coa.requests {task_id, ...}
    RMQ->>GO: Consume
    GO->>NAS: UDP Disconnect
    GO->>RMQ: go.coa.results {task_id, success, latency}
    RMQ->>API: Consume result

    Note over API,RUST: Pattern 2: Stream (Top Talkers)
    RUST->>RUST: Aggregate every 5s
    RUST->>RMQ: rust.toptalkers [{ip, bytes, flows}]
    RMQ->>API: Consume
    API->>DB: INSERT analytics_toptalkers

    Note over API,RUST: Pattern 3: Scheduled (Zabbix)
    API->>RMQ: go.zabbix.sync (cron trigger)
    RMQ->>GO: Consume
    GO->>ZABBIX: API calls
    GO->>DB: Store hosts/alerts
```

### 6.2 Message Formats

```json
// CoA Request (FastAPI → Go)
{
    "task_id": "550e8400-e29b-41d4-a716-446655440000",
    "action": "disconnect",
    "session_id": 12345,
    "nas_ip": "192.168.1.1",
    "username": "student01",
    "acct_session_id": "abc123"
}

// CoA Response (Go → FastAPI)
{
    "task_id": "550e8400-e29b-41d4-a716-446655440000",
    "success": true,
    "latency_ms": 45,
    "error": null
}

// Top Talkers (Rust → FastAPI)
{
    "timestamp": "2025-12-13T16:00:00Z",
    "window_seconds": 300,
    "talkers": [
        {"ip": "192.168.10.5", "bytes": 1073741824, "flows": 1500},
        {"ip": "192.168.10.12", "bytes": 536870912, "flows": 800}
    ]
}

// Zabbix Alert (Go → FastAPI)
{
    "alert_id": "67890",
    "host": "AP-01-Gedung-A",
    "trigger": "ICMP unreachable",
    "severity": "high",
    "timestamp": "2025-12-13T16:05:00Z"
}
```

---

## 7. Deployment Architecture

### 7.1 Docker Compose Services

```yaml
version: "3.9"
services:
  # ═══════════════════════════════════════════════════════
  # CONTROL PLANE (Python)
  # ═══════════════════════════════════════════════════════
  backend:
    build: ./backend
    deploy:
      replicas: 2
      resources:
        limits:
          cpus: "2.0"
          memory: 1G
    environment:
      - DB_POOL_SIZE=50
      - WORKERS=4
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/health"]

  taskiq_worker:
    build: ./backend
    command: taskiq worker app.tasks.broker:broker
    deploy:
      replicas: 2
      resources:
        limits:
          cpus: "1.0"
          memory: 512M

  # ═══════════════════════════════════════════════════════
  # NETWORK PLANE (Go)
  # ═══════════════════════════════════════════════════════
  go_engine:
    build: ./go_engine
    deploy:
      replicas: 1
      resources:
        limits:
          cpus: "1.0"
          memory: 256M
    environment:
      - RABBITMQ_URL=amqp://guest:guest@rabbitmq:5672/
      - ZABBIX_URL=http://zabbix:8080/api_jsonrpc.php
    healthcheck:
      test: ["CMD", "/app/healthcheck"]

  # ═══════════════════════════════════════════════════════
  # DATA PLANE (Rust)
  # ═══════════════════════════════════════════════════════
  rust_engine:
    build: ./rust_engine
    deploy:
      replicas: 1
      resources:
        limits:
          cpus: "2.0"
          memory: 512M
    ports:
      - "2055:2055/udp"    # NetFlow
      - "6343:6343/udp"    # sFlow
      - "4739:4739/udp"    # IPFIX
    healthcheck:
      test: ["CMD", "/app/healthcheck"]
```

### 7.2 Scaling Strategy

| Component | Scaling Type | Trigger | Max Replicas |
|-----------|--------------|---------|--------------|
| **FastAPI** | Horizontal | Latency >300ms | 5 |
| **TaskIQ Worker** | Horizontal | Queue >100 | 5 |
| **Go Engine** | Vertical first | CPU >80% | 2 |
| **Rust Engine** | Vertical first | Flow drop >1% | 2 |

### 7.3 Resource Estimation

| Scale | Users | FastAPI | Go Engine | Rust Engine | Total RAM |
|-------|-------|---------|-----------|-------------|-----------|
| Small | 2,000 | 2×1GB | 1×256MB | 1×512MB | ~4GB |
| Medium | 10,000 | 3×1GB | 1×512MB | 1×1GB | ~6GB |
| Large | 20,000 | 5×1GB | 2×512MB | 2×1GB | ~10GB |

---

## 8. Implementation Priority

### Phase 1: Core Infrastructure (Month 1-2) ✅ COMPLETE
- [x] FastAPI base architecture
- [x] RabbitMQ + TaskIQ integration
- [x] Redis caching
- [x] **Go Engine: Queue client integration** ✅ 2025-12-14
- [x] **Rust Engine: Queue client integration** ✅ 2025-12-14
- [x] **Cross-engine message schemas** ✅ 2025-12-14
- [/] Go Engine: CoA disconnect (🔴 HIGH) - Handler ready, needs implementation
- [ ] Go Engine: Zabbix host sync (🔴 HIGH)

### Phase 2: Network Automation (Month 3-4)
- [ ] Go Engine: SNMP polling
- [ ] Go Engine: Mass disconnect
- [ ] Go Engine: Zabbix alert fetch
- [ ] Rust Engine: NetFlow v5 parser
- [ ] Rust Engine: 5-min aggregation

### Phase 3: Intelligence (Month 5-6)
- [ ] Rust Engine: Top talkers
- [ ] Rust Engine: NetFlow v9
- [ ] Go Engine: Device discovery
- [ ] Rust Engine: High-perf cache
- [ ] Integration testing

---

## 9. Decision Matrix: Which Engine?

| Task Type | Engine | Why | Performance |
|-----------|--------|-----|-------------|
| REST API | **Python** | FastAPI, Pydantic | 13K req/s |
| User CRUD | **Python** | ORM, migrations | <100ms |
| ML Training | **Python** | scikit-learn | Background |
| Report PDF | **Python** | pandas, templates | Background |
| CoA Disconnect | **Go** | UDP, goroutines | <100ms |
| Mass Disconnect | **Go** | 10K concurrent | <5s/100 |
| SNMP Polling | **Go** | gosnmp, parallel | 100 dev/10s |
| Zabbix API | **Go** | HTTP concurrency | 1000 hosts/30s |
| SSH Config | **Go** | Connection pool | 50 concurrent |
| NetFlow Parse | **Rust** | Zero-copy | 100K flows/s |
| Flow Aggregation | **Rust** | SIMD | <10ms batch |
| High-freq Cache | **Rust** | No GC | <1ms |

---

## 10. FreeRADIUS & Zabbix Integration Summary

### FreeRADIUS Integration

| Integration | Data Flow | Protocol |
|-------------|-----------|----------|
| User Auth | NAS → FreeRADIUS → PostgreSQL | RADIUS UDP :1812 |
| User Sync | FastAPI CRUD → radcheck/radreply | SQL |
| Session Control | FastAPI → Go → NAS | CoA UDP :3799 |
| MAC Cache | FastAPI → Redis ← FreeRADIUS | Redis protocol |
| Accounting | FreeRADIUS → radacct | SQL INSERT |

### Zabbix Integration

| Integration | Data Flow | Protocol |
|-------------|-----------|----------|
| Host Sync | FastAPI triggers → Go → Zabbix API | HTTP JSON-RPC |
| Alert Fetch | Go polls → Go → FastAPI → DB | HTTP JSON-RPC |
| Host Templates | Go assigns per device type | HTTP JSON-RPC |
| Metrics Proxy | FastAPI reads from Zabbix | HTTP JSON-RPC |

---

_See also: [03-COMPONENT-ROLES.md](./03-COMPONENT-ROLES.md) for role details_
_See also: [07-IMPLEMENTATION-ROADMAP.md](./07-IMPLEMENTATION-ROADMAP.md) for timeline_
_See also: [04-CAPACITY-PLANNING.md](./04-CAPACITY-PLANNING.md) for sizing_

---

## 11. Recent Implementation Updates

### ✅ Queue Integration Complete (2025-12-14)

**Implemented:**
- RabbitMQ topology: 9 queues (go.*, rust.*, definitions.json)
- Go Engine: amqp091-go client + go-redis (connection.go, consumer.go, publisher.go)
- Rust Engine: lapin client + redis-rs (queue.rs, cache.rs)
- Python Backend: messaging.py + messages.py (cross-engine utilities)
- Security: ACLs, loopback users, Prometheus metrics

### ✅ Go Engine Optimization (2025-12-15)

**Completed:**
- **CoA Security:** Implemented RFC 3579 `Message-Authenticator` (HMAC-MD5) to prevent BlastRADIUS attacks.
- **Zabbix Sync:** Full host synchronization (Create/Update) + Alert polling.
- **SNMP Polling:** Structured logging (`slog`) + Context-aware cancellation.
- **Graceful Shutdown:** Proper signal handling `SIGINT/SIGTERM`.
- **Zero Trust Config:** Centralized Zabbix config via Env + Token auth.

