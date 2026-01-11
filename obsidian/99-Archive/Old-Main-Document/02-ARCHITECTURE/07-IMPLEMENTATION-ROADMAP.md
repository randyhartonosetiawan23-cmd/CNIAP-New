# 🔧 Implementation Roadmap - Enterprise Hybrid Architecture

## 1. Technology Assignment Matrix

> [!IMPORTANT]
> **Arsitektur Polyglot Enterprise** - Setiap teknologi dioptimalkan untuk domain spesifik untuk mencapai enterprise-grade performance.

| Technology | Domain | Performance | Primary Use Cases |
|------------|--------|-------------|-------------------|
| 🐍 **Python (FastAPI)** | Control Plane | 13K req/s | API, CRUD, ML, Orchestration |
| 🔵 **Go** | Network Plane | 60K+ conn | CoA, SNMP, Zabbix, SSH |
| 🦀 **Rust** | Data Plane | 100K+ flows/s | NetFlow, sFlow, Cache |
| 📡 **FreeRADIUS** | AAA Protocol | 1000+ TPS | Auth, Authz, Accounting |

### Quick Decision Guide

```mermaid
flowchart TD
    START[New Feature] --> Q1{Need REST API?}
    Q1 -->|Yes| PYTHON[🐍 Python/FastAPI]
    Q1 -->|No| Q2{Network Protocol?}
    Q2 -->|UDP/SNMP/SSH| GO[🔵 Go Engine]
    Q2 -->|NetFlow/sFlow| RUST[🦀 Rust Engine]
    Q2 -->|No| Q3{High Throughput?}
    Q3 -->|Yes| RUST
    Q3 -->|No| PYTHON

    style PYTHON fill:#4CAF50,color:#fff
    style GO fill:#00BCD4,color:#fff
    style RUST fill:#FF5722,color:#fff
```

---

## 2. Master Implementation Timeline

```mermaid
gantt
    title CNIAP Enterprise Implementation Roadmap
    dateFormat  YYYY-MM-DD

    section 🏗️ Phase 0: Foundation
    Docker & Security Hardening      :done, f0a, 2025-12-01, 14d
    Database & Redis Setup           :done, f0b, 2025-12-01, 7d
    RabbitMQ & TaskIQ Integration    :done, f0c, 2025-12-08, 7d

    section 🔐 Phase 1: AAA Core (FastAPI)
    FreeRADIUS Enhancement           :active, p1a, 2025-12-15, 14d
    RADIUS Profiles & Policies       :done, p1b, 2025-12-15, 7d
    Session Management               :p1c, 2025-12-22, 7d
    Voucher System (Batch)           :p1d, 2025-12-29, 14d

    section 🌐 Phase 2: Network Plane (Go Engine)
    Go Engine: CoA Disconnect        :crit, p2a, 2026-01-12, 14d
    Go Engine: Zabbix Host Sync      :crit, p2b, 2026-01-12, 14d
    Go Engine: Zabbix Alert Fetch    :p2c, 2026-01-26, 7d
    Go Engine: SNMP Polling          :p2d, 2026-02-02, 14d

    section 🎯 Phase 3: Hotspot Platform (FastAPI)
    Google OAuth Integration         :p3a, 2026-02-16, 7d
    MAC Cache (Redis)                :p3b, 2026-02-16, 7d
    Captive Portal                   :p3c, 2026-02-23, 14d
    Self-Service Portal              :p3d, 2026-03-09, 14d

    section 📊 Phase 4: Reporting & Analytics (TaskIQ)
    Dashboard API                    :p4a, 2026-03-23, 14d
    Usage Reports (PDF/CSV)          :p4b, 2026-03-23, 14d
    Scheduled Reports (Email)        :p4c, 2026-04-06, 7d

    section 🦀 Phase 5: Data Plane (Rust Engine)
    Rust: NetFlow v5 Parser          :p5a, 2026-04-13, 14d
    Rust: Pre-aggregation            :p5b, 2026-04-27, 14d
    Rust: Top Talkers                :p5c, 2026-05-11, 7d

    section 🧠 Phase 6: Network Intelligence (ML)
    User Traffic Anomaly             :p6a, 2026-05-18, 14d
    AP Health Scoring                :p6b, 2026-06-01, 14d
    Capacity Forecasting             :p6c, 2026-06-15, 14d
```

---

## 3. Phase Details

### Phase 0: Foundation ✅ (Complete)
**Duration:** 2 weeks | **Status:** Done

| Deliverable | Status | Owner |
|-------------|--------|-------|
| Docker security hardening | ✅ Done | DevOps |
| PostgreSQL/TimescaleDB setup | ✅ Done | DBA |
| Redis caching layer | ✅ Done | Backend |
| RabbitMQ + TaskIQ integration | ✅ Done | Backend |
| Security baseline (OWASP) | ✅ Done | Security |

---

### Phase 1: AAA Core 🔐 (Current)
**Duration:** 4 weeks | **Engine:** 🐍 FastAPI | **Status:** Active

| Feature | Status | Priority | Effort |
|---------|--------|----------|--------|
| FreeRADIUS enhancement | 🟡 Active | 🔴 HIGH | 2 weeks |
| RADIUS profiles & policies | ✅ Done | 🔴 HIGH | - |
| Session management API | 🔴 TODO | 🔴 HIGH | 1 week |
| Voucher batch generation | 🔴 TODO | 🔴 HIGH | 2 weeks |
| Session view/disconnect | 🔴 TODO | 🔴 HIGH | 1 week |

**Milestone:** Users can authenticate, get policies, manage sessions

---

### Phase 2: Network Plane 🔵 (Next Priority)
**Duration:** 5 weeks | **Engine:** 🔵 Go Engine | **Priority:** 🔴 CRITICAL

| Feature | Status | Protocol | Performance Target |
|---------|--------|----------|-------------------|
| CoA Disconnect | 🔴 TODO | UDP :3799 | <100ms |
| Mass Disconnect | 🔴 TODO | UDP :3799 | <5s/100 users |
| Zabbix Host Sync | 🔴 TODO | HTTP | 1000 hosts/30s |
| Zabbix Alert Fetch | 🔴 TODO | HTTP | Every 1 min |
| SNMP Polling | 🔴 TODO | UDP :161 | 100 devices/10s |

**Milestone:** Go Engine operational, Zabbix integrated, CoA working

---

### Phase 3: Hotspot Platform 🎯
**Duration:** 5 weeks | **Engine:** 🐍 FastAPI | **Priority:** 🔴 HIGH

| Feature | Status | Description |
|---------|--------|-------------|
| Google OAuth | 🔴 TODO | @mhs/@politala.ac.id |
| MAC Cache | 🔴 TODO | Redis-based auto-login |
| Captive Portal | 🔴 TODO | Login page + API |
| Self-Service Portal | 🔴 TODO | Device management |

**Milestone:** Complete hotspot user experience

---

### Phase 4: Reporting & Analytics 📊
**Duration:** 4 weeks | **Engine:** 🐍 FastAPI + TaskIQ | **Priority:** 🟡 MEDIUM

| Feature | Status | Format | Schedule |
|---------|--------|--------|----------|
| Dashboard API | 🔴 TODO | JSON | Real-time |
| Usage Reports | 🔴 TODO | PDF/CSV | On-demand |
| Daily Summary | 🔴 TODO | Email | 06:00 |
| Weekly Analytics | 🔴 TODO | Email | Monday |
| Monthly SLA | 🔴 TODO | PDF | 1st |

**Milestone:** Automated reporting, executive dashboard

---

### Phase 5: Data Plane 🦀
**Duration:** 4 weeks | **Engine:** 🦀 Rust Engine | **Priority:** 🟡 MEDIUM

| Feature | Status | Protocol | Performance |
|---------|--------|----------|-------------|
| NetFlow v5 Parser | 🔴 TODO | UDP :2055 | 100K flows/s |
| NetFlow v9 Parser | 🔴 TODO | UDP :2055 | Template-based |
| Pre-aggregation | 🔴 TODO | Internal | 5-min buckets |
| Top Talkers | 🔴 TODO | Internal | Real-time Top 100 |
| Flow Storage | 🔴 TODO | SQL | TimescaleDB |

**Milestone:** NetFlow collection operational, traffic visibility

---

### Phase 6: Network Intelligence 🧠
**Duration:** 6 weeks | **Engine:** 🐍 FastAPI + TaskIQ | **Priority:** 🟡 MEDIUM

| Feature | Status | Algorithm | Description |
|---------|--------|-----------|-------------|
| User Traffic Anomaly | 🔴 TODO | IsolationForest | Unusual patterns |
| AP Health Scoring | 🔴 TODO | Composite | 0-100 score |
| Brute-force Detection | 🔴 TODO | Rule-based | Failed logins |
| Capacity Forecasting | 🔴 TODO | LinearRegression | Predict growth |
| User Segmentation | 🔴 TODO | KMeans | User clusters |

**Milestone:** Proactive network intelligence

---

## 4. Python (FastAPI) Implementation Details

### 4.1 Current Status

| Module | Status | Priority |
|--------|--------|----------|
| Core API | ✅ Done | - |
| Authentication | ✅ Done | - |
| User Management | ✅ Done | - |
| NAS Management | ✅ Done | - |
| RADIUS Profiles | ✅ Done | - |
| Policy Engine | ✅ Done | - |
| Voucher System | 🟡 Partial | 🔴 HIGH |
| Session API | 🔴 TODO | 🔴 HIGH |
| Analytics API | 🔴 TODO | 🟡 MEDIUM |
| Zabbix API Bridge | 🔴 TODO | 🔴 HIGH |

### 4.2 Module Structure

```
backend/app/
├── api/v1/
│   ├── auth.py           # ✅ OAuth, JWT
│   ├── users.py          # ✅ User CRUD
│   ├── nas.py            # ✅ NAS management
│   ├── policies.py       # ✅ Policy engine
│   ├── vouchers.py       # 🟡 Batch generation TODO
│   ├── sessions.py       # 🔴 View/disconnect TODO
│   ├── analytics.py      # 🔴 Reports TODO
│   ├── monitoring.py     # 🔴 Zabbix proxy TODO
│   └── webhooks.py       # 🔴 Zabbix webhook TODO
├── services/
│   ├── auth_enhanced_service.py  # ✅ Security
│   ├── radius_service.py         # ✅ RADIUS sync
│   ├── voucher_service.py        # 🟡 Batch TODO
│   ├── session_service.py        # 🔴 CoA dispatch TODO
│   └── zabbix_service.py         # 🔴 Go dispatch TODO
└── tasks/
    ├── ml_training.py    # 🔴 Model training
    ├── reports.py        # 🔴 Scheduled reports
    └── cleanup.py        # 🔴 Session cleanup
```

---

## 5. Go Engine Implementation Details

### 5.1 Current Status

| Module | Status | Priority |
|--------|--------|----------|
| Basic structure | ✅ Done | - |
| RabbitMQ consumer | 🟡 Partial | 🔴 HIGH |
| CoA sender | 🔴 TODO | 🔴 HIGH |
| Zabbix sync | 🔴 TODO | 🔴 HIGH |
| SNMP poller | 🔴 TODO | 🟡 MEDIUM |
| SSH executor | 📋 Future | 🟢 LOW |

### 5.2 Module Structure

```
go_engine/
├── cmd/engine/
│   └── main.go              # ✅ Entry point
├── internal/
│   ├── radius/
│   │   ├── coa.go           # 🔴 CoA sender
│   │   ├── packet.go        # 🔴 Packet builder
│   │   └── authenticator.go # 🔴 Message-Auth
│   ├── zabbix/
│   │   ├── client.go        # 🔴 API client
│   │   ├── host_sync.go     # 🔴 NAS → Zabbix
│   │   ├── alerts.go        # 🔴 Problem fetch
│   │   └── metrics.go       # 🔴 Metric fetch
│   ├── snmp/
│   │   ├── client.go        # 🔴 gosnmp wrapper
│   │   ├── poller.go        # 🔴 Concurrent polls
│   │   └── metrics.go       # 🔴 Interface data
│   └── queue/
│       ├── consumer.go      # 🟡 RabbitMQ consumer
│       └── publisher.go     # 🟡 Result publisher
└── configs/
    └── config.yaml          # ✅ Configuration
```

### 5.3 RabbitMQ Queue Design

| Queue | Direction | Producer | Consumer | Purpose |
|-------|-----------|----------|----------|---------|
| `go.coa.requests` | In | FastAPI | Go | CoA commands |
| `go.coa.results` | Out | Go | FastAPI | CoA results |
| `go.zabbix.sync` | In | Scheduler | Go | Trigger sync |
| `go.zabbix.alerts` | Out | Go | FastAPI | New alerts |
| `go.snmp.requests` | In | FastAPI | Go | SNMP polls |
| `go.snmp.results` | Out | Go | FastAPI | SNMP data |

---

## 6. Rust Engine Implementation Details

### 6.1 Current Status

| Module | Status | Priority |
|--------|--------|----------|
| Basic structure | ✅ Done | - |
| Health API | ✅ Done | - |
| NetFlow v5 | 🔴 TODO | 🟡 MEDIUM |
| NetFlow v9 | 🔴 TODO | 🟡 MEDIUM |
| Aggregation | 🔴 TODO | 🟡 MEDIUM |
| Top Talkers | 🔴 TODO | 🟡 MEDIUM |
| High-perf Cache | 📋 Future | 🟡 MEDIUM |

### 6.2 Module Structure

```
rust_engine/
├── src/
│   ├── main.rs              # ✅ Tokio entry
│   ├── lib.rs               # ✅ Library exports
│   ├── config.rs            # ✅ Configuration
│   ├── netflow/
│   │   ├── mod.rs           # 🔴 Module entry
│   │   ├── v5.rs            # 🔴 NetFlow v5 parser
│   │   ├── v9.rs            # 🔴 NetFlow v9 parser
│   │   └── ipfix.rs         # 📋 IPFIX parser
│   ├── aggregator/
│   │   ├── mod.rs           # 🔴 Aggregation
│   │   ├── window.rs        # 🔴 Time windows
│   │   └── top_talkers.rs   # 🔴 Top N heap
│   ├── db/
│   │   └── writer.rs        # 🔴 Batch insert
│   ├── cache/
│   │   └── mac_cache.rs     # 📋 High-perf cache
│   └── api/
│       └── health.rs        # ✅ Health endpoint
├── Cargo.toml               # ✅ Dependencies
└── configs/
    └── config.toml          # ✅ Configuration
```

---

## 7. FreeRADIUS Customization

### 7.1 Configuration Status

| File | Change | Status | Priority |
|------|--------|--------|----------|
| `radiusd.conf` | Thread pool increase | 🔴 TODO | 🔴 HIGH |
| `mods-available/sql` | Query optimization | ✅ Done | - |
| `mods-available/redis` | Enable MAC cache | ✅ Done | - |
| `sites-available/default` | Policy integration | 🟡 Partial | 🔴 HIGH |
| `policy.d/` | Time-based policies | 🔴 TODO | 🟡 MEDIUM |
| `mods-available/counter` | Data/time quotas | 🔴 TODO | 🟡 MEDIUM |

### 7.2 Integration Points

| Integration | FastAPI | Go Engine | FreeRADIUS |
|-------------|---------|-----------|------------|
| User CRUD | ✅ Write | - | Read |
| Policy sync | ✅ Write | - | Read |
| Session control | Dispatch | ✅ Execute | Receive CoA |
| MAC cache | ✅ Populate | - | Read |

---

## 8. Resource Estimation

### 8.1 By Phase

| Phase | Duration | Team | Focus |
|-------|----------|------|-------|
| Phase 0 | 2 weeks ✅ | DevOps | Infrastructure |
| Phase 1 | 4 weeks | Backend | AAA Core |
| Phase 2 | 5 weeks | Go Dev | Network Plane |
| Phase 3 | 5 weeks | Backend + Frontend | Hotspot |
| Phase 4 | 4 weeks | Backend | Reporting |
| Phase 5 | 4 weeks | Rust Dev | Data Plane |
| Phase 6 | 6 weeks | Data/ML | Intelligence |
| **Total** | **30 weeks** | Mixed | Full Platform |

### 8.2 Infrastructure Resources

| Component | Small (2K users) | Medium (10K) | Large (20K) |
|-----------|------------------|--------------|-------------|
| FastAPI | 2×1GB | 3×1GB | 5×1GB |
| Go Engine | 1×256MB | 1×512MB | 2×512MB |
| Rust Engine | 1×512MB | 1×1GB | 2×1GB |
| TaskIQ | 2×512MB | 3×512MB | 4×512MB |
| **Total RAM** | ~5GB | ~8GB | ~12GB |

---

## 9. Decision Matrix

| Scenario | Engine | Why |
|----------|--------|-----|
| New REST endpoint | 🐍 Python | FastAPI ecosystem |
| Database CRUD | 🐍 Python | SQLModel, migrations |
| Background job | 🐍 Python (TaskIQ) | Already integrated |
| ML training | 🐍 Python | scikit-learn |
| Report generation | 🐍 Python (TaskIQ) | pandas, templates |
| CoA disconnect | 🔵 Go | UDP, goroutines |
| SNMP polling | 🔵 Go | gosnmp, concurrent |
| Zabbix API | 🔵 Go | HTTP concurrency |
| SSH config | 🔵 Go | Connection pooling |
| NetFlow parsing | 🦀 Rust | Zero-copy, speed |
| Flow aggregation | 🦀 Rust | SIMD, batching |
| High-freq cache | 🦀 Rust | <1ms latency |

---

## 10. Risk Mitigation

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Go learning curve | Medium | Medium | Start with CoA (simple UDP) |
| Rust complexity | High | Low | Focus on NetFlow v5 first |
| Zabbix API changes | Low | Medium | Abstract behind service |
| Performance bottleneck | Medium | High | Profiling, cache optimization |
| Timeline slip | Medium | Medium | MVP-first approach |

---

## 11. Success Metrics

| Phase | KPI | Target |
|-------|-----|--------|
| Phase 1 | RADIUS auth latency | <50ms |
| Phase 2 | CoA success rate | >99% |
| Phase 3 | OAuth success rate | >99% |
| Phase 4 | Report generation | <30s |
| Phase 5 | Flow throughput | 100K/s |
| Phase 6 | Anomaly detection | <5 min |

---

_See also: [04-CAPACITY-PLANNING.md](./04-CAPACITY-PLANNING.md) for detailed sizing_
_See also: [12-COMPLETE-FEATURES.md](./12-COMPLETE-FEATURES.md) for feature list_
_See also: [13-ENGINE-ARCHITECTURE.md](./13-ENGINE-ARCHITECTURE.md) for engine details_
