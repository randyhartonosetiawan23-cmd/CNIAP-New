# CNIAP Master Implementation Plan

> **Goal:** Transform CNIAP Enterprise from monitoring tool into **Campus Network Intelligence & Access Platform** - equivalent to SolarWinds NPM + RadiusDesk++ + daloRADIUS + IPAM for campus environment.

---

## Implementation Status Summary

| Domain | Status | Completion |
|--------|--------|------------|
| **Foundation & Security** | ✅ Solid | 90% |
| **RADIUS & AAA** | ✅ Core done | 70% |
| **Billing & Voucher** | ✅ Working | 85% |
| **IPAM** | ✅ Models ready | 80% |
| **Policy Engine** | ✅ Models ready | 75% |
| **Topology & Assets** | ⚡ Basic | 70% |
| **Automation** | ⏳ Partial | 50% |
| **Zabbix Integration** | ⏳ Skeleton | 30% |
| **Rust Engine** | ⏳ Minimal | 10% |
| **Hotspot Platform** | 🔴 Not started | 5% |
| **Go Services** | 🔴 Not started | 0% |

---

## Architecture Diagram

```mermaid
flowchart TB
    subgraph "Control Plane - FastAPI"
        FastAPI[FastAPI Backend<br/>IAM, RBAC, Policy Engine<br/>IPAM, Inventory, API]
    end

    subgraph "AAA Core"
        FreeRADIUS[FreeRADIUS Container<br/>Auth/Acct/CoA<br/>EAP, Proxy]
    end

    subgraph "High-Performance"
        RustEngine[Rust Engine<br/>NetFlow/IPFIX Collector<br/>Session Correlator]
    end

    subgraph "Automation"
        GoServices[Go Services<br/>Config Deployer<br/>CoA Operations]
    end

    subgraph "Monitoring"
        Zabbix[Zabbix Stack<br/>Discovery, Alerts<br/>Metrics Collection]
    end

    subgraph "Storage"
        PostgreSQL[(PostgreSQL<br/>Master Data)]
        TimescaleDB[(TimescaleDB<br/>Telemetry)]
        Redis[(Redis<br/>Cache, Sessions)]
    end

    subgraph "Queue"
        RabbitMQ[RabbitMQ + TaskIQ<br/>Async Jobs]
    end

    FastAPI <--> FreeRADIUS
    FastAPI <--> PostgreSQL
    FastAPI <--> TimescaleDB
    FastAPI <--> Redis
    FastAPI <--> RabbitMQ
    RustEngine --> TimescaleDB
    RustEngine <--> RabbitMQ
    GoServices <--> RabbitMQ
    Zabbix --> PostgreSQL
```

---

## Better Comments Convention

All code comments **MUST** use these standardized tags:

```
!! BLOCKER       - Critical failure, blocks deployment
!  HIGH          - High priority issue/warning
WARN             - Non-blocking warning
INFO             - Informational note
?                - Question/clarification needed

TODO             - Work to be done
FIXME            - Bug that needs fixing
HACK             - Temporary workaround
NOTE             - Important note for readers
XXX              - Dangerous/risky code
DEBT             - Technical debt

*                - Highlight/important point
DOC              - Documentation reference

[SECURITY]       - Security-related note
[RISK]           - Risk/design concern
[ZERO-TRUST]     - Zero Trust principle
[AUDIT]          - Audit trail requirement
[PERF]           - Performance consideration
[PII]            - Personal data handling
[ASVS x.x.x]     - OWASP ASVS reference
[OWASP xxx]      - OWASP Top 10 reference
```

---

## Phase 0: Hardening & Foundation (2-3 weeks)

> [!IMPORTANT]
> **Focus:** Activate existing features, security hardening before production.

### 0.1. Security Enhancements

| Task | Priority | Status |
|------|----------|--------|
| Enable MFA frontend flow for admin roles | HIGH | [ ] |
| Configure `/metrics` Prometheus endpoint | MEDIUM | [ ] |
| Implement column encryption for NAS secrets | HIGH | [ ] |
| Create `docs/Security.md` (OWASP mapping) | MEDIUM | [ ] |
| Set up slow query logging | LOW | [ ] |
| Review rate limits on all public endpoints | HIGH | [x] |
| Auto-ban for rate limit violations | MEDIUM | [ ] |

### 0.2. Infrastructure Activation

| Task | Priority | Status |
|------|----------|--------|
| Enable `ENABLE_SCHEDULER=true` in production | HIGH | [ ] |
| Deploy scheduled jobs (Zabbix sync, voucher rotation) | MEDIUM | [ ] |
| Document Redis cache key patterns/TTL | LOW | [ ] |
| Verify TaskIQ worker health monitoring | MEDIUM | [ ] |

### 0.3. Verification Plan

1. **Security Audit**
   - Run Bandit: `bandit -r backend/app -f json`
   - Run Ruff: `ruff check backend/app`
   - Manual review of OWASP Top 10 checklist

2. **Infrastructure Test**
   - Verify TaskIQ processes jobs: send test task, confirm completion
   - Check Redis connectivity: `redis-cli ping`
   - Validate Prometheus metrics: `curl http://localhost:8000/metrics`

---

## Phase 1: AAA Platform (RadiusDesk++) (4-6 weeks)

> [!IMPORTANT]
> **Focus:** Complete AAA features to replace Mikrotik User Manager.

### 1.1. Profile & Package Management

| Task | Priority | Status |
|------|----------|--------|
| Create `AccessProfile` model (bandwidth, VLAN, ACL) | HIGH | [ ] |
| Create `SessionPolicy` model (concurrent sessions, timeout) | HIGH | [ ] |
| Create `BillingProfile` model (quota, validity, price) | HIGH | [ ] |
| Implement profile translation to radreply/radgroupreply | HIGH | [ ] |
| Build profile management API endpoints | MEDIUM | [ ] |

### 1.2. Self-Service Portal

| Task | Priority | Status |
|------|----------|--------|
| User dashboard endpoint (quota, history, devices) | HIGH | [ ] |
| Login history API (last 30 days) | MEDIUM | [ ] |
| Active sessions API | MEDIUM | [ ] |
| MAC device registration API | HIGH | [ ] |
| Password change endpoint | MEDIUM | [ ] |

### 1.3. RADIUS Enhancements

| Task | Priority | Status |
|------|----------|--------|
| RADIUS proxy model & FreeRADIUS config generation | MEDIUM | [ ] |
| Online session control UI with CoA | HIGH | [ ] |
| Bulk disconnect/profile change operations | MEDIUM | [ ] |
| Certificate lifecycle (ACME Let's Encrypt) | LOW | [ ] |

### 1.4. Existing (Verified Working)

- [x] RadCheck, RadReply, RadUserGroup models
- [x] NAS CRUD endpoints (`/api/v1/radius/nas`)
- [x] RADIUS user CRUD endpoints (`/api/v1/radius/users`)
- [x] Usage analytics (time-series)
- [x] FreeRADIUS SQL module configuration

### 1.5. Verification Plan

1. **API Testing**
   - Create test user with profile assignment
   - Verify radreply attributes generated correctly
   - Test user login via RADIUS (radtest)

2. **Integration Test**
   ```bash
   # Test RADIUS auth
   radtest testuser password 127.0.0.1:1812 0 testing123
   ```

3. **Manual Verification**
   - User portal displays correct quota
   - MAC registration appears in RadCheck

---

## Phase 2: Monitoring & NPM (3-4 weeks)

> **Focus:** Zabbix integration, Network Performance Monitoring.

### 2.1. Zabbix Integration

| Task | Priority | Status |
|------|----------|--------|
| Stabilize Zabbix API client | HIGH | [ ] |
| Implement host/trigger sync background job | HIGH | [ ] |
| Cache Zabbix data in Redis | MEDIUM | [ ] |
| Build Campus Health Dashboard endpoint | HIGH | [ ] |

### 2.2. NPM Features

| Task | Priority | Status |
|------|----------|--------|
| Per-building status aggregation | MEDIUM | [ ] |
| Top-N reports (busy links, errors) | MEDIUM | [ ] |
| Alert correlation (trigger → affected users) | LOW | [ ] |

### 2.3. Verification Plan

1. **Sync Test**
   - Trigger Zabbix sync job manually
   - Verify hosts appear in CNIAP database

2. **Dashboard Test**
   - Check `/api/v1/dashboard/health` returns valid data

---

## Phase 3: IPAM + Config Manager (5-6 weeks)

> **Focus:** IP management, multi-vendor automation.

### 3.1. IPAM Enhancement

| Task | Priority | Status |
|------|----------|--------|
| Implement subnet overlap detection | HIGH | [ ] |
| Build IP allocation service | HIGH | [ ] |
| Create IPAM API endpoints (tree, allocate, release) | HIGH | [ ] |
| Link RadAcct → IPAM (user IP tracking) | MEDIUM | [ ] |
| Detect rogue IPs (RadAcct not in IPAM) | LOW | [ ] |

### 3.2. Config Automation

| Task | Priority | Status |
|------|----------|--------|
| Design config templates (Mikrotik, Cisco, Ruijie) | HIGH | [ ] |
| Implement Go config deployer (SSH + API) | HIGH | [ ] |
| Build compliance checker (config drift) | MEDIUM | [ ] |
| Create deployment history tracking | MEDIUM | [ ] |

### 3.3. Existing (Models Ready)

- [x] Vlan, Subnet, IPAddress models
- [x] ConfigTemplate, ConfigDeployment models
- [x] Vendor integration structure

### 3.4. Verification Plan

1. **IPAM Test**
   - Create overlapping subnets → verify rejection
   - Allocate IP → verify assignment recorded

2. **Config Test**
   - Deploy test config to lab device
   - Verify rollback capability

---

## Phase 4: NetFlow & Analytics (4-5 weeks)

> **Focus:** Traffic analysis, anomaly detection.

### 4.1. Rust Collector

| Task | Priority | Status |
|------|----------|--------|
| Implement NetFlow v5/v9 parser | HIGH | [ ] |
| Implement IPFIX parser | HIGH | [ ] |
| Implement sFlow collector | MEDIUM | [ ] |
| Write to TimescaleDB hypertable | HIGH | [ ] |
| Publish events to RabbitMQ | MEDIUM | [ ] |

### 4.2. Analytics Backend

| Task | Priority | Status |
|------|----------|--------|
| Top Talkers endpoint | MEDIUM | [ ] |
| Traffic by protocol endpoint | MEDIUM | [ ] |
| Per-VLAN traffic analysis | LOW | [ ] |
| Anomaly detection job (Polars/scikit-learn) | LOW | [ ] |

### 4.3. Current State

- [x] Rust engine Actix-web skeleton
- [x] Health endpoint only
- [ ] No collector logic yet

### 4.4. Verification Plan

1. **Collector Test**
   - Send sample NetFlow packets to Rust engine
   - Verify records in TimescaleDB

2. **Analytics Test**
   - Query top talkers API with test data

---

## Phase 5: Hotspot Platform (6-8 weeks)

> [!CAUTION]
> **Major Feature:** Complete hotspot replacing Mikrotik User Manager.

### 5.1. Core Models (NEW)

| Model | Purpose | Status |
|-------|---------|--------|
| `AccessUser` | Hotspot user identity (email, google_sub, group) | [ ] |
| `AccessDevice` | User device registry (MAC, fingerprint) | [ ] |
| `AccessSession` | Network session tracking | [ ] |
| `AuthEvent` | Authentication event log | [ ] |

### 5.2. Authentication

| Task | Priority | Status |
|------|----------|--------|
| Google OAuth integration (OpenID Connect) | HIGH | [ ] |
| Email + OTP login flow | HIGH | [ ] |
| Auto-grouping by email domain | HIGH | [ ] |
| MAC cache in Redis | HIGH | [ ] |
| MAC cache hit → auto-accept | HIGH | [ ] |

### 5.3. Captive Portal API

| Task | Priority | Status |
|------|----------|--------|
| `POST /api/v1/access/portal/login` | HIGH | [ ] |
| `GET /api/v1/access/portal/status` | HIGH | [ ] |
| `POST /api/v1/access/portal/logout` | HIGH | [ ] |
| Mikrotik/Ruijie integration endpoints | MEDIUM | [ ] |

### 5.4. Features

| Task | Priority | Status |
|------|----------|--------|
| Self-service device management | MEDIUM | [ ] |
| Session roaming detection | LOW | [ ] |
| 802.1X secure SSID integration | MEDIUM | [ ] |
| Risk scoring for logins | LOW | [ ] |

### 5.5. Verification Plan

1. **OAuth Test**
   - Configure Google OAuth credentials
   - Test login flow in browser
   - Verify user created with correct group

2. **MAC Cache Test**
   - Login user, note MAC
   - Disconnect, reconnect
   - Verify no captive portal redirect

3. **Manual Testing**
   - User connects to SSID, gets portal
   - User logs in via Google
   - User sees dashboard with remaining quota

---

## Proposed Changes Summary

### New Files

```
backend/app/models/access.py           # AccessUser, AccessDevice, AccessSession, AuthEvent
backend/app/schemas/access.py          # Access-related schemas
backend/app/services/access_service.py # Hotspot business logic
backend/app/api/v1/endpoints/access.py # Portal API endpoints
backend/app/integrations/google_oauth.py # Google OAuth client
docs/Security.md                       # OWASP compliance documentation
```

### Modified Files

```
backend/app/core/config.py             # Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
backend/app/models/__init__.py         # Export new Access models
backend/app/schemas/__init__.py        # Export new Access schemas
backend/app/api/v1/router.py           # Include access router
rust_engine/src/main.rs                # Add NetFlow collector logic
```

---

## Verification Summary

| Phase | Verification Type | Command/Process |
|-------|------------------|-----------------|
| 0 | Linting | `ruff check backend/app && bandit -r backend/app` |
| 0 | Security | Manual OWASP checklist review |
| 1 | API | `python -m pytest tests/test_radius.py` (to create) |
| 1 | Integration | `radtest testuser password localhost 0 secret` |
| 2 | Sync | Trigger Zabbix job, verify DB records |
| 3 | IPAM | Create overlap → verify rejection |
| 4 | Collector | Send NetFlow packets, check TimescaleDB |
| 5 | OAuth | Browser test with Google login |
| 5 | MAC Cache | Disconnect/reconnect, no portal |

---

## Priority Order

1. **Phase 0** - Hardening (immediate, before production)
2. **Phase 1** - AAA Platform (highest business value)
3. **Phase 5** - Hotspot (major user-facing feature)
4. **Phase 3** - IPAM + Config (operational efficiency)
5. **Phase 2** - Monitoring (enhancement)
6. **Phase 4** - NetFlow (advanced analytics)

---

## User Review Required

> [!WARNING]
> The following decisions need your input before proceeding:

1. **Google OAuth Configuration**
   - Do you have Google Cloud project credentials ready?
   - What email domains should map to which groups?
     - `*@student.politala.ac.id` → `STUDENT`?
     - `*@staff.politala.ac.id` → `STAFF`?
     - `*@gmail.com` → `GUEST`?

2. **MAC Cache Duration**
   - STUDENT: 7 days?
   - GUEST: 1 day?
   - STAFF: 30 days?

3. **Priority Adjustment**
   - Should Phase 5 (Hotspot) be prioritized over Phase 1 (AAA)?
   - Any phases to defer or skip?

4. **Testing Infrastructure**
   - Do you have a lab NAS device for RADIUS testing?
   - Can we test NetFlow with a real Mikrotik router?

---

*Document Version: 2.0*
*Last Updated: 2025-12-09*
*Based on: CNIAP Master Blueprint + Current Implementation Analysis*
