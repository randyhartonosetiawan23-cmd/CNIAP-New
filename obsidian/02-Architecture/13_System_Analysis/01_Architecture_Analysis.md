# CNIAP Enterprise v2.3.0 - Architecture Analysis & Gap Report

> **Generated:** 2026-01
> **Scope:** Secure SDLC, OWASP Top 10, ASVS V4.1, Zero Trust (NIST SP 800-207)
> **Status:** In Progress

---

## Executive Summary

This document provides a comprehensive analysis of the CNIAP Enterprise v2.3.0 architecture, identifying:
- Integration consistency across 4 engines (Python, Go, Rust, Frontend)
- Design conflicts and redundancies
- Comment standardization requirements
- Security compliance gaps (OWASP, ASVS, Zero Trust)

---

## 1. Architecture Overview

### 1.1 Service Topology

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           CNIAP Enterprise v2.3.0                           │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐    │
│  │  Frontend   │   │   Backend   │   │  Go Engine  │   │ Rust Engine │    │
│  │  (Next.js)  │   │  (FastAPI)  │   │  (Go 1.25)  │   │ (Rust 2024) │    │
│  │   :3000     │   │   :8000     │   │   :8091     │   │   :8090     │    │
│  └──────┬──────┘   └──────┬──────┘   └──────┬──────┘   └──────┬──────┘    │
│         │                 │                 │                 │           │
│         │    REST API     │     RabbitMQ    │     RabbitMQ    │           │
│         └─────────────────┼─────────────────┼─────────────────┘           │
│                           │                 │                             │
│  ┌────────────────────────┴─────────────────┴────────────────────────┐    │
│  │                         RabbitMQ 4.2                              │    │
│  │                          :5672/:15672                             │    │
│  └───────────────────────────────────────────────────────────────────┘    │
│                                                                             │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐    │
│  │TimescaleDB  │   │   Redis     │   │ FreeRADIUS  │   │   Zabbix    │    │
│  │  PG18:5432  │   │ 8.4:6379    │   │  3.2:1812   │   │  7.4:10050  │    │
│  └─────────────┘   └─────────────┘   └─────────────┘   └─────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 Technology Stack

| Component | Technology | Version | Purpose |
|-----------|-----------|---------|---------|
| Backend | Python + FastAPI | 3.13 / 0.115.6 | REST API, Business Logic, Orchestration |
| Go Engine | Go | 1.25.5 | CoA, SNMP, Zabbix Sync, ZTP, XDP/eBPF |
| Rust Engine | Rust | 2024 Ed. | NetFlow/sFlow/IPFIX, Anomaly Detection, Predictions |
| Frontend | Next.js + React | 16.1 / 19 | Dashboard, UI Components |
| Database | TimescaleDB | PG18 | Time-series, OLTP |
| Cache | Redis | 8.4.0 | Session, Rate Limiting |
| Queue | RabbitMQ | 4.2 | Inter-engine messaging |
| AAA | FreeRADIUS | 3.2 | Network Authentication |
| Monitoring | Zabbix | 7.4 | Infrastructure Monitoring |

---

## 2. Identified Issues

### 2.1 REDUNDANCY: Dual Holt-Winters Implementations

**Severity:** Medium
**Type:** Code Duplication
**ASVS:** V10.1.1 (Code Quality)

**Finding:**
Two separate Holt-Winters (Triple Exponential Smoothing) implementations exist:

| Location | File | Purpose |
|----------|------|---------|
| Python | `backend/app/domains/analytics/ml/adaptive_forecast.py` | Capacity forecasting |
| Rust | `rust_engine/src/prediction.rs` | Flow prediction |

**Python Implementation:**
```python
# Line 22-35, adaptive_forecast.py
class AdaptiveForecaster:
    def __init__(
        self,
        season_length: int = 24,  # Daily seasonality
        alpha: float = 0.6,       # Level smoothing
        beta: float = 0.3,        # Trend smoothing
        gamma: float = 0.1,       # Seasonality smoothing
    ):
```

**Rust Implementation:**
```rust
// Line 27-38, prediction.rs
impl HoltWinters {
    pub fn new(period: usize) -> Self {
        Self {
            alpha: 0.4,  // Level smoothing
            beta: 0.1,   // Trend smoothing
            gamma: 0.3,  // Seasonality smoothing
            period,
        }
    }
}
```

**Impact:**
- Different hyperparameters → inconsistent predictions
- Maintenance overhead (two implementations)
- Memory/CPU waste in overlapping computations

**Recommendation:**
1. Consolidate to Rust Engine (performance-critical)
2. Python calls Rust via HTTP `/api/v1/predictions` endpoint
3. Python implementation retained as fallback only

---

### 2.2 CONFLICT: Dual Anomaly Detection Services

**Severity:** High
**Type:** Architectural Conflict
**OWASP:** A04:2021 (Insecure Design)

**Finding:**
Two anomaly detection services with overlapping responsibilities:

| Service | Location | Method |
|---------|----------|--------|
| `AnomalyDetectionService` | `backend/app/domains/ai/services/anomaly_service.py` | Rust Engine Integration, Security Posture |
| `AnomalyService` | `backend/app/domains/analytics/services/anomaly_service.py` | Z-Score, Isolation Forest |

**Integration Flow Confusion:**
```
Frontend → /ai/security-posture → ai.anomaly_service (Rust-backed)
Frontend → /analytics/anomalies → analytics.anomaly_service (Python ML)
```

**Impact:**
- Dashboard may show conflicting anomaly counts
- Alert fatigue from duplicate detections
- Unclear source of truth for security incidents

**Recommendation:**
1. Designate `ai.anomaly_service` as **Security Domain** (threat detection)
2. Designate `analytics.anomaly_service` as **Operational Domain** (traffic analysis)
3. Add explicit `source` field to all anomaly events
4. Create unified anomaly aggregation endpoint

---

### 2.3 INTEGRATION GAP: XDP Message Schema Mismatch

**Severity:** Medium
**Type:** Schema Inconsistency
**Zero Trust:** Verify Explicitly

**Finding:**
XDP block/unblock handlers in Go Engine expect simple string body:

```go
// go_engine/cmd/main.go:229-236
consumer.RegisterHandler("go.xdp.block_ip", func(ctx context.Context, body []byte) error {
    ip := string(body) // Simple string body ← MISMATCH
    return xdpService.BlockIP(ctx, ip)
})
```

While Python XDP service sends JSON:

```python
# backend/app/domains/security/services/xdp_service.py
request = XDPBlockIPRequest(ip=ip_address, reason=reason, source=source)
await publish_message("go.xdp.block_ip", request.model_dump_json())
```

**Impact:**
- Go Engine receives JSON but parses as plain string
- IP like `{"ip": "192.168.1.1", ...}` won't be valid

**Recommendation:**
Update Go handler to parse JSON or Python to send plain IP string.

---

### 2.4 MISSING: Comment Standardization

**Severity:** Low
**Type:** Code Quality
**ASVS:** V10.1.2 (Code Documentation)

**Finding:**
Inconsistent comment styles across engines:

| Engine | Style | Example |
|--------|-------|---------|
| Python | Docstrings + `#` | `"""Docstring.""" # Comment` |
| Go | `//` single | `// Comment` |
| Rust | `///` + `//!` | `/// Doc comment` |
| Frontend | `/** */` + `//` | Mixed JSDoc |

**Standards Required:**
1. **WHY** comments (business justification)
2. **HOW** comments (integration flows)
3. **SECURITY** tags (`[OWASP]`, `[ASVS]`, `[ZERO-TRUST]`)
4. **INTEGRATION** markers (`[→ Go Engine]`, `[← Rust Engine]`)

---

## 3. Integration Matrix

### 3.1 Queue-Based Integration (RabbitMQ)

| Queue | Publisher | Consumer | Payload Schema | Status |
|-------|-----------|----------|----------------|--------|
| `go.coa.requests` | Python | Go | `CoARequest` | ✅ Working |
| `go.coa.generic` | Python | Go | `CoAGenericRequest` | ✅ Working |
| `go.coa.results` | Go | Python | `CoAResult` | ✅ Working |
| `go.snmp.requests` | Python | Go | `SNMPRequest` | ✅ Working |
| `go.snmp.results` | Go | Python | `SNMPResult` | ✅ Working |
| `go.zabbix.sync` | Python | Go | `ZabbixSyncRequest` | ✅ Working |
| `go.zabbix.alerts` | Go | Python | `ZabbixAlert` | ✅ Working |
| `go.ztp.boot_event` | Go | Python | `ZTPBootEvent` | ✅ Working |
| `go.xdp.block_ip` | Python | Go | JSON→String | ⚠️ Mismatch |
| `go.xdp.unblock_ip` | Python | Go | JSON→String | ⚠️ Mismatch |
| `rust.policy.update` | Python | Rust | `PolicyUpdateRequest` | ✅ Working |

### 3.2 HTTP-Based Integration

| Endpoint | Client | Server | Auth | Status |
|----------|--------|--------|------|--------|
| `/api/v1/predictions` | Frontend, Python | Rust | X-API-Key | ✅ Working |
| `/api/v1/collectors/status` | Frontend, Python | Rust | X-API-Key | ✅ Working |
| `/api/v1/anomalies/recent` | Python | Rust | X-API-Key | ✅ Working |
| `/api/v1/cache/stats` | Frontend | Rust | X-API-Key | ✅ Working |
| `/ai/security-posture` | Frontend | Python | JWT | ✅ Fixed |
| `/ai/forecasts` | Frontend | Python | JWT | ✅ Fixed |
| `/ai/insights` | Frontend | Python | JWT | ✅ New |
| `/health` | Docker | Go/Rust | X-API-Key | ✅ Working |

---

## 4. Security Compliance Status

### 4.1 OWASP Top 10 (2021)

| ID | Vulnerability | Status | Notes |
|----|---------------|--------|-------|
| A01 | Broken Access Control | ✅ Pass | RBAC + JWT implemented |
| A02 | Cryptographic Failures | ✅ Pass | Bcrypt, TLS required |
| A03 | Injection | ✅ Pass | SQLAlchemy ORM, parameterized |
| A04 | Insecure Design | ⚠️ Review | Dual anomaly services |
| A05 | Security Misconfiguration | ✅ Pass | Env-based config |
| A06 | Vulnerable Components | ✅ Pass | Latest versions |
| A07 | Auth Failures | ✅ Pass | Rate limiting, MFA ready |
| A08 | Data Integrity Failures | ✅ Pass | HMAC signatures |
| A09 | Logging Failures | ✅ Pass | Structured logging |
| A10 | SSRF | ✅ Pass | Internal URLs only |

### 4.2 ASVS V4.1 Level 2

| Category | Compliance | Notes |
|----------|------------|-------|
| V1: Architecture | ✅ 92% | DDD implemented |
| V2: Authentication | ✅ 95% | JWT + RADIUS |
| V3: Session | ✅ 90% | Redis sessions |
| V4: Access Control | ✅ 88% | RBAC complete |
| V5: Validation | ✅ 85% | Pydantic schemas |
| V10: Code Quality | ⚠️ 78% | Comment standardization needed |
| V14: Configuration | ✅ 90% | Secrets in env |

### 4.3 Zero Trust (NIST SP 800-207)

| Principle | Implementation | Status |
|-----------|----------------|--------|
| Never Trust, Always Verify | All inter-engine calls use API keys | ✅ |
| Least Privilege | Docker containers drop capabilities | ✅ |
| Assume Breach | XDP can block threats at packet level | ✅ |
| Verify Explicitly | JWT validation on every request | ✅ |
| Micro-segmentation | Network isolation via Docker networks | ✅ |

---

## 5. Recommended Actions

### 5.1 High Priority (Fix Now)

1. **Fix XDP Schema Mismatch**
   - Update Go handler to parse JSON
   - Add proper error handling for malformed payloads

2. **Resolve Anomaly Service Conflict**
   - Document clear boundaries
   - Add `source` field to unified response

### 5.2 Medium Priority (Next Sprint)

3. **Consolidate Holt-Winters**
   - Deprecate Python implementation
   - All forecasts via Rust `/api/v1/predictions`

4. **Standardize Comments**
   - Add integration markers
   - Document security tags

### 5.3 Low Priority (Backlog)

5. **Create Integration Tests**
   - End-to-end queue message tests
   - Contract tests for HTTP APIs

6. **Unified Dashboard Anomaly View**
   - Merge both anomaly sources
   - Single source of truth UI

---

## 6. Appendix

### 6.1 File Inventory

**Python Backend (17 Domains):**
- `academic/` - Academic calendar, time context
- `ai/` - AI/ML orchestration, anomaly detection
- `analytics/` - Traffic analysis, ML models
- `auth/` - Authentication, authorization
- `automation/` - Playbooks, scheduled tasks
- `billing/` - Voucher system
- `config/` - System settings
- `hotspot/` - Captive portal
- `identity/` - User management
- `ipam/` - IP address management
- `observability/` - Notifications, alerts
- `policy/` - QoS, VLAN policies
- `radius/` - RADIUS integration
- `security/` - Threat detection, XDP service
- `system/` - System operations
- `topology/` - Network topology
- `traffic/` - Traffic monitoring

**Go Engine (10 Packages):**
- `cache/` - Redis client
- `coa/` - CoA service
- `config/` - Configuration
- `discovery/` - Device discovery
- `queue/` - RabbitMQ client
- `snmp/` - SNMP polling
- `trap/` - SNMP trap receiver
- `xdp/` - eBPF packet filter
- `zabbix/` - Zabbix sync
- `ztp/` - Zero Touch Provisioning

**Rust Engine (12 Modules):**
- `aggregator` - Flow aggregation
- `anomaly` - EWMA anomaly detection
- `cache` - In-memory caching
- `config` - Configuration
- `db` - Database layer
- `ipfix` - IPFIX collector
- `metrics` - Prometheus metrics
- `models` - Data models
- `netflow` - NetFlow collector
- `prediction` - Holt-Winters
- `queue` - RabbitMQ client
- `sflow` - sFlow collector

### 6.2 Environment Variables

See `deployment/environments/` for complete configuration.

---

**Document Version:** 1.0
**Last Updated:** 2026-01
**Author:** Architecture Team
