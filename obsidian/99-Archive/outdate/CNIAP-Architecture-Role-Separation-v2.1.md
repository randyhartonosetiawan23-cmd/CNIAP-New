# CNIAP Master Implementation Plan v2.1

> **Goal:** Transform CNIAP Enterprise into **Campus Network Intelligence & Access Platform** with clear role separation - the right tool for the right job.

---

## Architecture Role Separation

> [!IMPORTANT]
> **Principle:** Each component has ONE PRIMARY RESPONSIBILITY. No component does another's job.

### Component Responsibility Matrix

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         CNIAP ARCHITECTURE LAYERS                           │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                     PRESENTATION LAYER                               │   │
│  │  • Frontend (React/Vue) - UI rendering, user interaction            │   │
│  │  • Self-Service Portal - quota, devices, password                   │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                     CONTROL PLANE (FastAPI)                          │   │
│  │  ✅ Business logic, policy decisions, RBAC                          │   │
│  │  ✅ REST API gateway (all external/internal APIs)                   │   │
│  │  ✅ User/Device/Policy management (CRUD)                            │   │
│  │  ✅ OAuth2 integration (Google, etc.)                               │   │
│  │  ✅ Job orchestration (TaskIQ + RabbitMQ)                           │   │
│  │  ❌ Does NOT: Direct device polling, raw packet processing          │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                     AAA EXECUTION (FreeRADIUS)                       │   │
│  │  ✅ RADIUS protocol (Auth/Acct/CoA/EAP)                             │   │
│  │  ✅ Policy enforcement at network edge                               │   │
│  │  ✅ SQL module → PostgreSQL                                         │   │
│  │  ❌ Does NOT: User management (managed by FastAPI)                  │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                  HIGH-THROUGHPUT ENGINE (Rust)                       │   │
│  │  ✅ NetFlow/IPFIX/sFlow collector (UDP high-volume)                 │   │
│  │  ✅ RADIUS accounting stream processing                              │   │
│  │  ✅ Pre-aggregation before DB write                                  │   │
│  │  ✅ MAC cache lookup (microsecond latency)                          │   │
│  │  ❌ Does NOT: Business logic, user management                       │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                  AUTOMATION ENGINE (Go Services)                     │   │
│  │  ✅ SNMP/API polling (high-concurrency)                             │   │
│  │  ✅ Config deployment (SSH/Netconf/API)                             │   │
│  │  ✅ CoA mass operations                                              │   │
│  │  ❌ Does NOT: AAA decisions, policy logic                           │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    MONITORING (Zabbix Stack)                         │   │
│  │  ✅ ICMP/SNMP/API metrics collection                                │   │
│  │  ✅ Threshold alerting                                               │   │
│  │  ✅ Network discovery                                                │   │
│  │  ❌ Does NOT: AAA, user management                                  │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ═══════════════════════════════════════════════════════════════════════   │
│                                                                             │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐         │
│  │    PostgreSQL    │  │   TimescaleDB    │  │      Redis       │         │
│  │  Master Data:    │  │  Time-Series:    │  │  Session/Cache:  │         │
│  │  Users, Devices, │  │  RadAcct, Flow,  │  │  MAC cache,      │         │
│  │  Policy, IPAM    │  │  Metrics         │  │  Rate limit      │         │
│  └──────────────────┘  └──────────────────┘  └──────────────────┘         │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    MESSAGE BUS (RabbitMQ)                            │   │
│  │  • TaskIQ broker (job distribution)                                  │   │
│  │  • Event streaming between services                                  │   │
│  │  • Result backend: Redis (taskiq-redis)                              │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Data Flow Patterns

```mermaid
flowchart LR
    subgraph "User Access Flow"
        User[User Device] --> AP[AP/NAS]
        AP -->|RADIUS Auth| RADIUS[FreeRADIUS]
        RADIUS -->|SQL Query| PG[(PostgreSQL)]
        RADIUS -->|Accept/Reject| AP
    end

    subgraph "Hotspot Login Flow"
        Portal[Captive Portal] -->|OAuth| FastAPI[FastAPI]
        FastAPI -->|Verify| Google[Google OAuth]
        FastAPI -->|Create Session| PG
        FastAPI -->|MAC Cache| Redis[(Redis)]
| Package | From     | To     | Reason                  |
|---------|----------|--------|-------------------------|
| `redis` | `^7.1.0` | `7.0.1` | Stability, compatibility |
    subgraph "Telemetry Flow"
        Devices[Network Devices] -->|NetFlow UDP| Rust[Rust Engine]
| Package        | Version  | Purpose                  |
|----------------|----------|--------------------------|
| `taskiq-redis` | `^1.0.3` | Result backend for TaskIQ |

    subgraph "Automation Flow"
        TaskIQ[TaskIQ Worker] -->|Job| RMQ
        Go[Go Deployer] -->|Pull Job| RMQ
        Go -->|SSH/API| Devices
        Go -->|Result| Redis
    end
```

---

## Dependency Updates

### Changed

| Package | From | To | Reason |
|---------|------|----|----|
| `redis` | `^7.1.0` | `7.0.1` | Stability, compatibility |

### Added

| Package | Version | Purpose |
|---------|---------|---------|
| `taskiq-redis` | `^1.0.3` | Result backend for TaskIQ |

---

## Design Decisions (Confirmed)

### 1. Google OAuth Configuration

| Setting         | Value                                               |
|-----------------|-----------------------------------------------------|
| Project         | `politala-campus-nms-auth`                          |
| Client Type     | OAuth 2.0 Web Application                           |
| Callback (prod) | `https://nms.politala.ac.id/auth/google/callback`   |
| Callback (dev)  | `https://nms.dev.local/auth/google/callback`        |
| Secret Storage  | `.env` / Secret Manager                             |

### 2. Email Domain → Group Mapping

| Domain Pattern              | Group Key       | RADIUS Profile    |
|----------------------------|-----------------|-------------------|
| `*@student.politala.ac.id` | `GROUP_STUDENT` | 10Mbps, VLAN 20   |
| `*@staff.politala.ac.id`   | `GROUP_STAFF`   | 50Mbps, VLAN 10   |
| `*@politala.ac.id`         | `GROUP_STAFF`   | 50Mbps, VLAN 10   |
| `*@gmail.com`              | `GROUP_GUEST`   | 5Mbps, VLAN 30    |
| `*@*` (default)            | `GROUP_GUEST`   | 5Mbps, VLAN 30    |

**Implementation:** `EmailDomainPolicy` table with `domain_pattern` → `group_key` mapping.

### 3. MAC Cache Duration

| Group     | Cache TTL | Rationale                        |
|-----------|-----------|----------------------------------|
| `STUDENT` | 7 days    | Balance comfort vs security      |
| `STAFF`   | 30 days   | Stable devices (laptop/phone)    |
| `GUEST`   | 1 day     | Strict access, prevent abuse     |

**Redis Key Pattern:** `hotspot:mac:{mac_addr}` → `{user_id, device_id, group_key, expires_at}`

### 4. Phase Priority

```text
Phase 0: Hardening (IMMEDIATE)
    ↓
Phase 1: AAA Core (FOUNDATION)
    ↓
    ├── Google OAuth Integration
    ├── Email Domain Mapping
    └── FreeRADIUS + DB + User/Group Schema
    ↓
Phase 5: Hotspot Platform (BUILT ON AAA)
    ↓
    ├── Captive Portal
    ├── MAC Cache
    └── Self-Service Portal
    ↓
Phase 3: IPAM + Config (OPERATIONAL)
    ↓
Phase 2: Monitoring/NPM (ENHANCEMENT)
    ↓
Phase 4: NetFlow/Analytics (ADVANCED)
```

### 5. Lab Requirements

| Component  | Minimum Setup                                           |
|------------|---------------------------------------------------------|
| Router/NAS | 1x Mikrotik (physical or CHR)                           |
| AP         | 1-2x (bridge mode or standalone)                        |
| Server     | 1x Linux VM (Docker: FreeRADIUS, FastAPI, Redis, PostgreSQL) |
| NetFlow (later) | Same Mikrotik or lab router                         |

---

## Implementation Status (Updated)

| Domain         | Completion | Next Steps                       |
|----------------|------------|----------------------------------|
| Foundation     | 90%        | Enable scheduler, MFA            |
| RADIUS & AAA   | 70%        | AccessProfile, SessionPolicy     |
| Billing        | 85%        | Reports, payment gateway         |
| IPAM           | 80%        | Overlap detection, allocation    |
| Policy Engine  | 75%        | JSON Logic evaluator             |
| **Hotspot**    | **5%**     | **Models + OAuth (after AAA)**   |
| Rust Engine    | 10%        | NetFlow collector                |
| Go Services    | 0%         | Config deployer                  |

---

## Pre-Implementation Checklist

Before starting Phase 1 implementation:

- [ ] `poetry lock && poetry install` (verify new dependencies)
- [ ] `docker-compose up -d` (ensure no Docker errors)
- [ ] Verify FreeRADIUS connects to PostgreSQL
- [ ] Confirm Redis accessible from backend
- [ ] Run `ruff check && bandit -r app/`

---

## Quick Reference: Better Comments

```python
# !! BLOCKER - Critical, blocks deployment
# !  HIGH - Important warning
# WARN Non-blocking warning
# INFO Informational
# ? Question/clarification

# TODO Work to do
# FIXME Bug to fix
# HACK Temporary workaround
# NOTE Important note
# XXX Dangerous code
# DEBT Technical debt

# [SECURITY] Security note
# [RISK] Risk concern
# [ZERO-TRUST] Zero Trust principle
# [AUDIT] Audit requirement
# [PERF] Performance note
# [PII] Personal data
# [ASVS x.x.x] OWASP ASVS ref
# [OWASP xxx] OWASP Top 10 ref
```

---

*Version: 2.1*
*Updated: 2025-12-09 12:26 WIB*
*Status: Ready for Phase 0 execution*
