# 📊 CNIAP v2.3.0 - Laporan Audit Arsitektur End-to-End

> [!info] Metadata
> - **Project**: Campus Network Intelligent Access Platform (CNIAP) v2.3.0
> - **Tanggal Audit**: 11 Januari 2026
> - **Auditor**: AI Architecture Analysis
> - **Status**: ⚠️ CONDITIONALLY PRODUCTION-READY
> - **Score**: 78/100

---

## 📋 Executive Summary

### Ringkasan Temuan

| Kategori | Status | Temuan Kritis | Temuan Medium | Temuan Minor |
|----------|--------|---------------|---------------|--------------|
| **Arsitektur** | ✅ Solid | 0 | 2 | 3 |
| **Integrasi** | ⚠️ Partial | 2 | 4 | 5 |
| **Keamanan** | ✅ Strong | 1 | 3 | 2 |
| **Database** | ✅ Good | 0 | 2 | 4 |
| **Automation** | ⚠️ Gaps | 3 | 4 | 2 |
| **Performance** | ✅ Optimized | 0 | 2 | 3 |
| **Observability** | ⚠️ Partial | 1 | 3 | 2 |

> [!warning] Verdict
> Sistem siap production dengan **7 item CRITICAL** yang HARUS diperbaiki sebelum go-live.

---

## 1. Architecture Integration Map

### 1.1 Arsitektur High-Level

```
┌───────────────────────────────────────────────────────────────────────────────────────┐
│                              CNIAP v2.3.0 ARCHITECTURE                                 │
├───────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                        │
│   ┌─────────────────────────────────────────────────────────────────────────────┐     │
│   │                         USER LAYER (L7)                                      │     │
│   │   ┌──────────────┐    ┌──────────────┐    ┌──────────────┐                  │     │
│   │   │   Next.js    │    │   Grafana    │    │   Zabbix UI  │                  │     │
│   │   │  Dashboard   │    │  Dashboards  │    │  Monitoring  │                  │     │
│   │   └──────┬───────┘    └──────┬───────┘    └──────┬───────┘                  │     │
│   └──────────┼───────────────────┼───────────────────┼──────────────────────────┘     │
│              │ REST/WS           │ API               │ API                            │
│   ┌──────────▼───────────────────▼───────────────────▼──────────────────────────┐     │
│   │                     ORCHESTRATION LAYER (L6)                                 │     │
│   │   ┌────────────────────────────────────────────────────────────────────┐    │     │
│   │   │                    FastAPI Backend (Python)                         │    │     │
│   │   │   ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐ │    │     │
│   │   │   │ Auth/   │  │ Policy  │  │ RADIUS  │  │Automation│  │Analytics│ │    │     │
│   │   │   │Identity │  │ Engine  │  │ Mgmt    │  │  Engine  │  │  & AI   │ │    │     │
│   │   │   └─────────┘  └─────────┘  └─────────┘  └─────────┘  └─────────┘ │    │     │
│   │   └────────────────────────────────────────────────────────────────────┘    │     │
│   └─────────────────────────────────┬───────────────────────────────────────────┘     │
│                                     │                                                  │
│   ┌─────────────────────────────────▼───────────────────────────────────────────┐     │
│   │                       MESSAGE LAYER (L5)                                     │     │
│   │   ┌────────────────────────────────────────────────────────────────────┐    │     │
│   │   │                    RabbitMQ (TaskIQ + Go/Rust)                      │    │     │
│   │   │   Exchanges: cniap.direct, campus.events                           │    │     │
│   │   │   Queues: go.coa.*, go.snmp.*, go.xdp.*, rust.policy.*             │    │     │
│   │   └────────────────────────────────────────────────────────────────────┘    │     │
│   └─────────────────────────────────┬───────────────────────────────────────────┘     │
│              ┌──────────────────────┼──────────────────────┐                          │
│              ▼                      ▼                      ▼                          │
│   ┌─────────────────────┐ ┌─────────────────────┐ ┌─────────────────────┐             │
│   │  EXECUTION (Go)     │ │  SENSING (Rust)     │ │   AAA (FreeRADIUS) │             │
│   │  ┌───────────────┐  │ │  ┌───────────────┐  │ │  ┌───────────────┐ │             │
│   │  │CoA (RFC 5176) │  │ │  │NetFlow/sFlow  │  │ │  │Authentication │ │             │
│   │  │SNMP Polling   │  │ │  │IPFIX Collector│  │ │  │Authorization  │ │             │
│   │  │XDP/eBPF Block │  │ │  │Anomaly EWMA   │  │ │  │Accounting     │ │             │
│   │  │ZTP (DHCP)     │  │ │  │Holt-Winters   │  │ │  │(SQL Backend)  │ │             │
│   │  │Zabbix Sync    │  │ │  │Policy Matcher │  │ │  └───────────────┘ │             │
│   │  └───────────────┘  │ │  └───────────────┘  │ └─────────────────────┘             │
│   └─────────────────────┘ └─────────────────────┘                                     │
│              │                      │                      │                          │
│   ┌──────────▼──────────────────────▼──────────────────────▼───────────────────┐     │
│   │                       DATA LAYER (L4)                                       │     │
│   │   ┌────────────────┐  ┌─────────────────┐  ┌─────────────────────────┐     │     │
│   │   │  TimescaleDB   │  │     Redis       │  │    GeoIP Database       │     │     │
│   │   │  (PostgreSQL)  │  │  (Cache/State)  │  │   (MaxMind/DB-IP)       │     │     │
│   │   └────────────────┘  └─────────────────┘  └─────────────────────────┘     │     │
│   └────────────────────────────────────────────────────────────────────────────┘     │
│                                                                                        │
│   ┌────────────────────────────────────────────────────────────────────────────┐     │
│   │                       NETWORK LAYER (L3-L2)                                 │     │
│   │   ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────┐          │     │
│   │   │  MikroTik  │  │   Cisco    │  │  Ubiquiti  │  │   Ruijie   │          │     │
│   │   │    NAS     │  │    NAS     │  │    AP/SW   │  │   Switch   │          │     │
│   │   └────────────┘  └────────────┘  └────────────┘  └────────────┘          │     │
│   └────────────────────────────────────────────────────────────────────────────┘     │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 Data Flow Summary

| Flow | Source | Path | Destination | Status |
|------|--------|------|-------------|--------|
| **Auth Request** | NAS → FreeRADIUS → PostgreSQL (radcheck) | ✅ Working |
| **Accounting** | NAS → FreeRADIUS → radacct → Python aggregator | ✅ Working |
| **NetFlow** | Switch → Rust Engine (UDP:2055) → TimescaleDB | ✅ Working |
| **sFlow** | Switch → Rust Engine (UDP:6343) → TimescaleDB | ✅ Working |
| **Anomaly** | Rust Engine → HTTP API → Python (poll) | ✅ Working |
| **CoA** | Python → RabbitMQ → Go Engine → NAS | ✅ Working |
| **XDP Block** | Python → RabbitMQ → Go Engine → Kernel | ✅ Working |
| **ZTP** | Device DHCP → Go Engine → Redis profile | ✅ Working |
| **Policy Sync** | Python → RabbitMQ → Rust Engine | ✅ Working |
| **Zabbix Alert** | Zabbix → Webhook → Python → Notification | ✅ Working |
| **SNMP Trap** | Device → Go Engine | ⚠️ **NOT STARTED** |

---

## 2. Feature-by-Feature Audit

### 2.1 Domain Summary (19 Domains)

| Domain | Services | Routers | Models | Integration Status |
|--------|----------|---------|--------|-------------------|
| **academic** | 6 | 1 | 5 | ✅ Full |
| **ai** | 3 | 1 | - | ✅ Full (Rust) |
| **analytics** | 14 | 3 | 4 | ✅ Full |
| **auth** | 1 | - | - | ✅ Full (SAML) |
| **automation** | 13 | 7 | 4 | ⚠️ Partial (AWX stub) |
| **billing** | 3 | 2 | 2 | ✅ Full |
| **config** | 3 | - | 1 | ⚠️ Partial (NotImplemented) |
| **hotspot** | 3 | 1 | 4 | ✅ Full |
| **identity** | 9 | 1 | 5 | ✅ Full |
| **ipam** | 2 | 1 | 4 | ✅ Full |
| **observability** | 7 | - | 3 | ✅ Full |
| **policy** | 13 | 1 | 3 | ✅ Full |
| **radius** | 14 | 1 | 4 | ✅ Full |
| **security** | 2 | 1 | 1 | ✅ Full |
| **system** | 2 | 1 | 2 | ✅ Full |
| **topology** | 6 | 1 | 3 | ✅ Full |
| **traffic** | 1 | 1 | 2 | ✅ Full |

### 2.2 Integration Matrix

| Feature | Backend | Go | Rust | Frontend | Database | Redis | Queue |
|---------|---------|-----|------|----------|----------|-------|-------|
| Authentication | ✅ | - | - | ✅ | ✅ | ✅ | - |
| Authorization | ✅ | - | - | ✅ | ✅ | - | - |
| RADIUS User Mgmt | ✅ | - | - | ✅ | ✅ | - | - |
| CoA/Disconnect | ✅ | ✅ | - | ✅ | - | ✅ | ✅ |
| NetFlow Collection | - | - | ✅ | ✅ | ✅ | ✅ | ✅ |
| Anomaly Detection | ✅ | - | ✅ | ✅ | ✅ | - | - |
| Policy Engine | ✅ | - | ✅ | ✅ | ✅ | - | ✅ |
| XDP Blocking | ✅ | ✅ | - | ✅ | - | - | ✅ |
| ZTP Provisioning | ✅ | ✅ | - | ✅ | - | ✅ | ✅ |
| Config Backup | ✅ | - | - | ✅ | ✅ | - | ✅ |
| Zabbix Integration | ✅ | ✅ | - | ✅ | - | ✅ | ✅ |
| Traffic Prediction | - | - | ✅ | ✅ | ✅ | - | - |
| Billing/Voucher | ✅ | - | - | ✅ | ✅ | - | - |
| SNMP Polling | ✅ | ✅ | - | ✅ | - | ✅ | ✅ |
| SNMP Trap | - | ❌ NO | - | - | - | - | - |
| Grafana Dashboard | ✅ | - | - | ✅ | - | - | - |
| Email Notification | ✅ | - | - | - | - | - | ✅ |
| Telegram Alert | ✅ | - | - | - | - | - | ✅ |

---

## 3. Bug & Issue List

### 3.1 🔴 CRITICAL (Must Fix Before Production)

> [!danger] 7 Critical Issues

| ID | Issue | Location | Impact | Remediation |
|----|-------|----------|--------|-------------|
| **C01** | SNMP Trap Receiver NOT STARTED | `go_engine/cmd/main.go` | Network events lost | Add `trapReceiver.Start(ctx)` |
| **C02** | No distributed lock on scheduled tasks | `backend/app/tasks/automation_tasks.py` | Duplicate execution in HA | Add Redis distributed lock |
| **C03** | APScheduler jobs are stubs | `backend/app/core/scheduler/service.py` | No token cleanup, no DB vacuum | Implement real logic |
| **C04** | Cleartext RADIUS passwords | radcheck table | Security risk if DB compromised | Migrate to NT-Password |
| **C05** | No retry logic on scheduled tasks | All TaskIQ scheduled tasks | Silent failures | Add `@broker.task(max_retries=3)` |
| **C06** | Config pull NotImplementedError | `backend/app/domains/config/services/config_service.py` | Feature unusable | Implement via Nornir/Netmiko |
| **C07** | Race condition in config deployment | `backend/app/domains/automation/services/deploy_service.py` | Config corruption | Add device-level lock |

### 3.2 🟡 HIGH (Should Fix Soon)

| ID | Issue | Location | Impact | Remediation |
|----|-------|----------|--------|-------------|
| **H01** | NAS secret stored plaintext | nas table | Security exposure | Encrypt with Fernet |
| **H02** | No EAP-TLS/PEAP config | radius-config/ | 802.1X broken | Configure EAP modules |
| **H03** | IPv6 not supported in XDP | `go_engine/internal/xdp/service.go` | IPv6 can't be blocked | Extend eBPF program |
| **H04** | No rate limiting on FreeRADIUS | mods-available/ | Brute force risk | Add sqlcounter |
| **H05** | Missing DLQ alerting | policy/dead_letter.py | Failed policies unnoticed | Add Prometheus metrics |
| **H06** | Vendor integrations are stubs | integrations/cisco, mikrotik, etc. | Direct device access broken | Implement or remove |
| **H07** | ZTP limited to MikroTik | `go_engine/internal/ztp/service.go` | Multi-vendor ZTP broken | Add vendor templates |

### 3.3 🟢 MEDIUM/LOW

| ID | Issue | Location | Priority |
|----|-------|----------|----------|
| M01 | Discovery subnet hardcoded | discovery/service.go | MEDIUM |
| M02 | No config snapshot retention policy | config_snapshots table | MEDIUM |
| M03 | Duplicate indexes in migration | clean_init.py | LOW |
| M04 | DNS raw logs 7-day retention manual | dns_aggregation.py | MEDIUM |
| M05 | NetFlow v9 options templates unsupported | rust netflow parser | LOW |
| L01 | Grafana dashboard duplicate check missing | grafana_service.py | LOW |
| L02 | No Prometheus metrics for TaskIQ | taskiq_broker.py | MEDIUM |

---

## 4. Redundancy & Overlap Analysis

### 4.1 Identified Redundancies

| Area | Component A | Component B | Recommendation |
|------|-------------|-------------|----------------|
| **Monitoring** | Zabbix | Internal `DeviceStatus` table | Keep both - Zabbix for SNMP, internal for RADIUS |
| **Scheduling** | APScheduler | TaskIQ Scheduler | **CONSOLIDATE** - Use TaskIQ only |
| **Caching** | Redis cache | In-memory cache (DashMap) | Keep both - different purposes |
| **Config Backup** | AWX Job | Nornir Task | Keep both - different use cases |
| **Bandwidth Profile** | `bandwidth_profiles` | `radius_bandwidth_profiles` | **MERGE** - Use one table |

### 4.2 Architectural Overlaps

| Feature | Python | Go | Rust | Recommendation |
|---------|--------|-----|------|----------------|
| Policy Evaluation | ✅ Full | - | ✅ High-perf | ✅ Correct separation |
| RADIUS Operations | ✅ CRUD | ✅ CoA | - | ✅ Correct separation |
| Flow Processing | ⚠️ Aggregation | - | ✅ Collection | Consider moving aggregation to Rust |
| Anomaly Detection | ✅ AI reasoning | - | ✅ Statistical | ✅ Correct - symbolic + sub-symbolic |

---

## 5. Technical Debt Register

| ID | Description | Estimated Effort | Risk if Ignored |
|----|-------------|------------------|-----------------|
| **TD01** | 2 bandwidth profile tables | 2 days | Data inconsistency |
| **TD02** | APScheduler vs TaskIQ dual system | 3 days | Maintenance burden |
| **TD03** | Vendor integration stubs | 5+ days | False feature advertising |
| **TD04** | SNMP trap disabled code | 1 day | Lost network events |
| **TD05** | No job cleanup in JobQueue | 0.5 day | Memory leak |
| **TD06** | Manual DNS log cleanup | 1 day | Disk space issues |
| **TD07** | Hardcoded discovery subnet | 0.5 day | Limited usability |

---

## 6. Performance & Scalability Assessment

### 6.1 Bottleneck Analysis

| Component | Current Limit | Concern | Mitigation |
|-----------|---------------|---------|------------|
| **Python Backend** | 1 CPU / 512MB | Low for heavy analytics | Scale horizontally |
| **Rust Engine** | 0.5 CPU / 256MB | Adequate for 10K flows/sec | Monitor memory |
| **Go Engine** | 0.3 CPU / 128MB | Low for mass CoA | Increase for HA |
| **PostgreSQL** | Not specified | Potential SPOF | Add read replicas |
| **Redis** | Sentinel supported | ✅ HA ready | - |

### 6.2 N+1 Query Risk

| Location | Query Pattern | Status |
|----------|---------------|--------|
| radacct aggregation | Batch | ✅ Safe |
| RADIUS user list | Paginated | ✅ Safe |
| Policy evaluation | Cached | ✅ Safe |
| Topology graph | Eager load | ✅ Safe |
| Flow stats query | Time-range filtered | ⚠️ Monitor |

### 6.3 Scalability Recommendations

| Workload | Current Approach | Recommended Change |
|----------|------------------|-------------------|
| Flow collection | Single Rust instance | Add horizontal scaling |
| Anomaly detection | Per-request calculation | Add background pre-computation |
| Report generation | Synchronous | Already async (TaskIQ) ✅ |
| Config backup | Sequential devices | Batch parallel via Nornir ✅ |

---

## 7. Security Assessment

### 7.1 OWASP ASVS Compliance

| Control | Status | Evidence |
|---------|--------|----------|
| **V2.2** Authentication | ✅ PASS | Rate limiting, MFA, audit logging |
| **V3.1** Session Management | ✅ PASS | JWT with refresh, idle timeout |
| **V4.1** Access Control | ✅ PASS | RBAC with permission checks |
| **V7.1** Error Handling | ✅ PASS | Structured logging, no stack trace leak |
| **V8.2** Data Classification | ✅ PASS | PII marked, GDPR cleanup task |
| **V9.1** Communication | ⚠️ PARTIAL | SSL_ENABLED toggle exists, not enforced |
| **V14.2** Build Security | ✅ PASS | CI/CD with security scans |

### 7.2 Zero Trust Compliance

| Principle | Implementation |
|-----------|----------------|
| **Verify Explicitly** | ✅ JWT validation on every request |
| **Least Privilege** | ✅ Permission-based access |
| **Assume Breach** | ✅ Audit logging, XDP blocking |
| **Encrypt In Transit** | ⚠️ Optional (SSL_ENABLED) |
| **Encrypt At Rest** | ❌ Not implemented for secrets |

---

## 8. Improvement Roadmap

### 8.1 Pre-Production (1-2 Weeks)

> [!todo] Must Complete Before Go-Live

| Priority | Task | Effort | Owner |
|----------|------|--------|-------|
| P0 | Fix SNMP Trap receiver | 1 day | Go Dev |
| P0 | Add distributed locks to scheduled tasks | 2 days | Python Dev |
| P0 | Implement APScheduler jobs | 2 days | Python Dev |
| P0 | Add retry logic to all TaskIQ tasks | 1 day | Python Dev |
| P1 | Encrypt NAS secrets | 1 day | Security |
| P1 | Configure EAP modules | 2 days | Network |
| P1 | Fix config deployment race condition | 1 day | Python Dev |

### 8.2 Post-Production (1-3 Months)

| Priority | Task | Effort |
|----------|------|--------|
| P2 | Consolidate bandwidth profile tables | 2 days |
| P2 | Add IPv6 XDP support | 3 days |
| P2 | Implement vendor integrations (Cisco, Ubiquiti) | 5 days |
| P2 | Add Prometheus metrics for TaskIQ | 2 days |
| P3 | Migrate APScheduler to TaskIQ | 3 days |
| P3 | Implement config pull via Nornir | 3 days |
| P3 | Add LDAP/AD integration | 5 days |

---

## 9. Risk & Mitigation Matrix

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Database SPOF | Medium | Critical | Add read replicas, PgBouncer |
| Duplicate scheduled tasks | High | Medium | Implement distributed lock |
| RADIUS brute force | Low | High | Enable sqlcounter, fail2ban |
| Config corruption | Medium | High | Add device-level locking |
| Secret exposure | Low | Critical | Encrypt at rest, Vault integration |
| Flow data loss | Low | Medium | Add persistent queue buffer |
| Memory leak in JobQueue | Medium | Low | Implement cleanup task |

---

## 10. Final Verdict

### Production Readiness Score: **78/100** ⚠️

| Category | Score | Weight | Weighted |
|----------|-------|--------|----------|
| Architecture | 90 | 20% | 18 |
| Security | 85 | 20% | 17 |
| Integration | 75 | 15% | 11.25 |
| Database | 85 | 10% | 8.5 |
| Automation | 60 | 15% | 9 |
| Performance | 80 | 10% | 8 |
| Observability | 70 | 10% | 7 |
| **TOTAL** | - | 100% | **78.75** |

### Decision Matrix

| Condition | Ready? |
|-----------|--------|
| Core AAA (RADIUS) works | ✅ YES |
| Policy engine functional | ✅ YES |
| Anomaly detection works | ✅ YES |
| CoA/Disconnect works | ✅ YES |
| Critical scheduled tasks reliable | ❌ NO (C02, C03, C05) |
| All features integrated | ❌ NO (C01, C06) |
| Security hardened | ⚠️ PARTIAL (C04, H01) |

### Recommendation

> [!important] CONDITIONAL GO-LIVE
>
> 1. ✅ **Fix 7 Critical Issues (C01-C07)** sebelum production
> 2. ✅ **Monitor High Issues (H01-H07)** dalam 2 minggu pertama
> 3. ✅ **Plan Technical Debt Resolution** untuk Q2 2026

---

## Appendix A: Component Inventory

### A.1 Backend Domains (19)

```
backend/app/domains/
├── academic/      # Academic calendar, time context
├── ai/            # AI reasoning, anomaly service
├── analytics/     # Dashboards, reports, ML
├── auth/          # SAML SSO
├── automation/    # ZTP, AWX, Nornir, config
├── billing/       # Plans, vouchers, payments
├── config/        # Config snapshots
├── hotspot/       # OAuth, device registration
├── identity/      # Users, roles, sessions, MFA
├── ipam/          # VLANs, subnets, IP allocation
├── observability/ # Zabbix, Grafana, alerts, audit
├── policy/        # Zero Trust policy engine
├── radius/        # FreeRADIUS integration, CoA
├── security/      # XDP, spoofing detection
├── system/        # Settings, feature flags
├── topology/      # Sites, rooms, racks, devices
└── traffic/       # DNS, NetFlow analytics
```

### A.2 Go Engine Modules

```
go_engine/internal/
├── cache/      # Redis client
├── coa/        # RADIUS CoA (RFC 5176)
├── config/     # Environment config
├── discovery/  # SNMP device discovery
├── queue/      # RabbitMQ publisher/consumer
├── snmp/       # SNMP GET/WALK/BULK
├── trap/       # SNMP Trap receiver (NOT STARTED)
├── xdp/        # eBPF/XDP IP blocking
├── zabbix/     # Zabbix API sync
└── ztp/        # Zero Touch Provisioning (DHCP)
```

### A.3 Rust Engine Modules

```
rust_engine/src/
├── aggregator/   # 1min/5min flow aggregation
├── anomaly.rs    # EWMA + Holt-Winters detection
├── cache.rs      # Redis + in-memory
├── config.rs     # Environment config
├── db/           # TimescaleDB writer/reader
├── ipfix/        # IPFIX collector (UDP:4739)
├── metrics.rs    # Prometheus counters
├── netflow/      # NetFlow v5/v9 (UDP:2055)
├── prediction.rs # Holt-Winters forecasting
├── queue.rs      # RabbitMQ client
├── security.rs   # API key, policy matcher
├── services/     # Background services
└── sflow/        # sFlow collector (UDP:6343)
```

---

## Appendix B: API Endpoint Summary

### B.1 Frontend Services → Backend

| Service | Endpoints | Direct Rust |
|---------|-----------|-------------|
| academicService | 6 | ❌ |
| aiApi | 4 | ✅ `/api/v1/predictions` |
| analyticsApi | 3 | ❌ |
| authService | 6 | ❌ |
| automationApi | 6 | ❌ |
| billingApi | 11 | ❌ |
| dashboardApi | 1 | ❌ |
| discoveryApi | 7 | ❌ |
| featureService | 5 | ❌ |
| grafanaApi | 6 | ❌ |
| hotspotApi | 10 | ❌ |
| ipamApi | 9 | ❌ |
| policyApi | 9 | ❌ |
| radiusApi | 8 | ❌ |
| topologyApi | 2 | ❌ |
| trafficApi | 7 | ✅ Collector status, flows |
| zabbixApi | 9 | ❌ |
| ztpApi | 5 | ❌ |

### B.2 Queue Integration

| Queue | Direction | Handler |
|-------|-----------|---------|
| `go.coa.requests` | IN | CoA disconnect |
| `go.coa.mass` | IN | Bulk disconnect |
| `go.coa.generic` | IN | Generic CoA |
| `go.snmp.requests` | IN | SNMP polling |
| `go.zabbix.sync` | IN | Host sync |
| `go.xdp.block_ip` | IN | IP blocking |
| `go.xdp.unblock_ip` | IN | IP unblocking |
| `go.ztp.boot_event` | OUT | Device boot |
| `rust.policy.update` | IN | Policy sync |

---

## Appendix C: Database Tables

### C.1 RADIUS Tables (FreeRADIUS)

- `radcheck` - User credentials
- `radreply` - Reply attributes (QoS)
- `radusergroup` - Group membership
- `radgroupcheck` - Group check attrs
- `radgroupreply` - Group reply attrs
- `radacct` - Accounting records
- `radpostauth` - Auth logs
- `nas` - Network Access Servers

### C.2 TimescaleDB Hypertables

- `flow_stats_1min` - 1-minute aggregated flows
- `flow_stats_5min` - 5-minute aggregated flows
- `traffic_dns_logs` - DNS query logs
- `traffic_netflow` - Raw NetFlow records

### C.3 Analytics Tables

- `analytics_user_daily_usage` - Daily user stats
- `analytics_device_behavior` - Device health scores
- `analytics_security_alerts` - Security events
- `analytics_ux_score` - User experience scores

---

*Document generated: 2026-01-11*
*Next review: 2026-02-11*

## Related Documents

- [[CNIAP-Architecture-Role-Separation-v2.3.0]]
- [[AI_MASTER_BLUEPRINT]]
- [[PRODUCTION_READINESS]]
- [[SECURITY_GUIDE]]

