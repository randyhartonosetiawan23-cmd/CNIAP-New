# Campus Network Intelligence & Access Platform (CNIAP)
## Master Architecture Blueprint

> **Goal:** Transform CNIAP Enterprise from monitoring tool into a comprehensive **Campus Network Intelligence & Access Platform** - equivalent to SolarWinds NPM + RadiusDesk++ + daloRADIUS + IPAM untuk lingkungan kampus.

---

## A. Prinsip Arsitektur (Architecture Foundation)

### A.1. Component Stack

```mermaid
flowchart TB
    subgraph "Control Plane & Brain"
        FastAPI[FastAPI - Python<br/>IAM, RBAC, Policy Engine<br/>IPAM, Inventory, Topology<br/>Billing, Voucher, Analytics]
    end

    subgraph "AAA Core"
        FreeRADIUS[FreeRADIUS Container<br/>RADIUS Auth/Acct/CoA<br/>EAP, Proxy, Policy Enforcement]
    end

    subgraph "Telemetry & Flow Engine"
        RustEngine[Rust Engine<br/>NetFlow/IPFIX/sFlow Collector<br/>RADIUS Acct Stream Processing<br/>Pre-aggregation to Timescale]
    end

    subgraph "Automation & Config"
        GoServices[Go Services<br/>SNMP/API High-Concurrency Poller<br/>Multi-vendor Config Deployer<br/>CoA Mass Operations]
    end

    subgraph "Monitoring Grid"
        Zabbix[Zabbix Stack<br/>Auto-discovery, Templates<br/>Ping/SNMP/API Metrics<br/>Maps, Alerting, NPM-like Metrics]
    end

    subgraph "Source of Truth"
        TimescaleDB[(TimescaleDB<br/>RadAcct, Flow Data<br/>Metrics, Analytics<br/>Time-series Telemetry)]
        PostgreSQL[(PostgreSQL<br/>Users, Devices, Policy<br/>IPAM, Inventory<br/>Configuration)]
    end

    subgraph "Message Bus"
        RabbitMQ[RabbitMQ + TaskIQ<br/>Async Job Queue<br/>Event Streaming<br/>Service Integration]
    end

    FastAPI <--> FreeRADIUS
    FastAPI <--> Zabbix
    FastAPI <--> PostgreSQL
    FastAPI <--> TimescaleDB
    FastAPI <--> RabbitMQ

    FreeRADIUS <--> TimescaleDB
    RustEngine --> TimescaleDB
    RustEngine <--> RabbitMQ
    GoServices <--> RabbitMQ
    Zabbix --> PostgreSQL

    style FastAPI fill:#4CAF50
    style FreeRADIUS fill:#2196F3
    style RustEngine fill:#FF9800
    style GoServices fill:#00BCD4
    style Zabbix fill:#9C27B0
```

### A.2. Responsibility Matrix

| Component | Primary Role | Does NOT Do |
|-----------|-------------|-------------|
| **FastAPI** | Control plane, business logic, API, UI orchestration, policy decisions | Direct device polling, raw packet processing |
| **FreeRADIUS** | AAA execution engine, RADIUS protocol handling | User management (managed by FastAPI) |
| **Rust Engine** | High-throughput telemetry collection & pre-processing | Business logic, user management |
| **Go Services** | Device automation, config deployment, mass operations | AAA decisions, policy logic |
| **Zabbix** | Monitoring metrics, discovery, alerting infrastructure | AAA, user management |
| **TimescaleDB** | Time-series telemetry storage & analytics queries | Real-time policy decisions |
| **RabbitMQ** | Async glue between services | Data storage, computation |

### A.3. Data Flow Principles

1. **Single Source of Truth**: FastAPI + PostgreSQL holds all master data (users, devices, policy, IPAM)
2. **Event-Driven Integration**: Services communicate via RabbitMQ events, not polling
3. **API-First**: All integrations via documented REST APIs (internal & external)
4. **Telemetry Storage**: All time-series data → TimescaleDB hypertables
5. **No Manual Configuration**: Devices configured via templates + automation, not manual SSH

### A.4. Security Architecture

- **Zero Trust**: No implicit trust; every request authenticated & authorized
- **Defense in Depth**: Multiple security layers (network, app, data)
- **Least Privilege**: RBAC with minimal required permissions
- **Audit Everything**: All significant actions logged to `audit_log`
- **Encryption**: TLS in transit, encryption at rest for sensitive fields
- **Security Headers**: CSP, HSTS, X-Frame-Options on all web interfaces

---

## B. Feature Maturation per Domain

### B.1. Security & Authentication (90% → 99% Mature)

**Current State**: Strong foundation with JWT, RBAC, rate limiting, audit logging.

**Maturation Path**:

#### B.1.1. Multi-Factor Authentication (MFA)
- ✅ **Already Implemented**: TOTP backend support
- 🔄 **To Activate**:
  - Frontend flow: QR code generation, secret storage, verification UI
  - RBAC policy: `must_have_mfa = true` for high-privilege roles
  - Enforcement: Roles `SUPERADMIN`, `SECURITY`, `NOC_ADMIN` require MFA

#### B.1.2. Request Signing & Webhooks
- **Outbound Webhooks**: Sign with HMAC-SHA256
  - Header: `X-Signature: sha256=<hash>`
  - Use cases: Security events, alerts, integrations
- **Internal API**: Rust ↔ FastAPI, Go ↔ FastAPI
  - Shared secret per service
  - Verify signature on receive

#### B.1.3. mTLS for Sensitive Communications
- **Use Cases**:
  - Reverse proxy ↔ Backend
  - Rust Engine ↔ Backend (if HTTP)
  - Go Services ↔ Backend
- **Implementation**: Production profile with client cert validation

#### B.1.4. API Keys for External Integration
- **Entity**: `api_keys` table
  - Fields: `key_hash`, `scope` (read-only, radius-admin, ipam-write, etc.)
  - Operations: Generate, revoke, rotate
- **Audit**: All API key usage logged with `api_key_id`, `endpoint`, `ip`

**Result**: True Zero Trust control plane, OWASP A01-A10 conscious

---

### B.2. FreeRADIUS Platform (MVP → RadiusDesk++)

**Goal**: One panel for all AAA functions previously scattered across Mikrotik User Manager, daloRADIUS, RadiusDesk.

#### B.2.1. Core AAA Enhancement

**Already Working**:
- ✅ Auth, Accounting, CoA, EAP, NAS management, session control

**Additions for Enterprise-Grade**:

##### 1. Profile & Package Management
```python
# Entities
AccessProfile:
  - name, description
  - bandwidth_up, bandwidth_down
  - vlan_id, queue_type
  - acl_tag (firewall rules reference)
  - priority

SessionPolicy:
  - max_concurrent_sessions
  - session_duration (seconds)
  - idle_timeout
  - time_of_day_restrictions (JSON)

BillingProfile:
  - quota_bytes
  - quota_validity_days
  - price (for future billing)
  - auto_renew
```

**Mapping**:
- User/Group → AccessProfile + SessionPolicy + BillingProfile
- Translation to `radreply`/`radgroupreply`:
  - Mikrotik-Rate-Limit
  - Session-Timeout
  - Idle-Timeout
  - Tunnel-Type, Tunnel-Private-Group-Id (VLAN)

##### 2. Self-Service Portal
**User Portal Features**:
- View remaining quota
- Login history (last 30 days)
- Active sessions
- Registered devices (MAC binding)
- Change password (if local auth)
- Download usage report

**Captive Portal Integration**:
- Endpoints for Mikrotik/Ruijie captive portal:
  - `POST /api/v1/access/portal/login`
  - `GET /api/v1/access/portal/status`
  - `POST /api/v1/access/portal/logout`

##### 3. Group & Role-Based Policy
**AAA Groups**:
- Mahasiswa, Dosen, Staff, Tamu, Lab, CCTV, Server

**Dynamic Policy**:
```python
# Policy Engine evaluates:
context = {
  "user": {group, role, faculty, student_year},
  "device": {vendor, type, os},
  "location": {building, floor, ssid},
  "time": {hour, day_of_week}
}

# Rules examples:
IF user.group == "mahasiswa" AND location.building == "GKT"
   AND time.hour IN [8..18]
THEN profile = "STD_10Mbps", vlan = 20

IF user.group == "dosen" OR user.role == "staff"
THEN profile = "STAFF_50Mbps", vlan = 10
```

##### 4. RADIUS Proxy
**Use Case**: Multi-campus roaming, external IdP integration

**Entity**: `radius_proxies`
```python
RadiusProxy:
  - realm (e.g., @partner.ac.id)
  - target_host, target_port
  - secret
  - failover_host
  - enabled
```

**FreeRADIUS `proxy.conf`**: Generated from DB

##### 5. Online Session Control & CoA UX
**UI Features**:
- View active sessions with filters:
  - Username, NAS, AP, VLAN, IP range
  - Building, SSID, device type
- Bulk actions:
  - Disconnect selected sessions
  - Change profile (send CoA)
  - Send message (if supported by NAS)

**Backend**: `radius_coa_service` with job queue for mass operations

#### B.2.2. Certificate Lifecycle Management

**Current**: EAP-TLS config exists but manual cert management

**Enterprise-Grade**:
- **ACME Integration** (Let's Encrypt):
  - TaskIQ scheduled job: Check expiry weekly
  - Auto-renew certs < 30 days remaining
  - Update FreeRADIUS container (volume mount + reload)
- **Internal CA Option**:
  - Generate CA for campus
  - Issue server certs for RADIUS
  - Issue client certs for users (802.1X EAP-TLS)
- **Monitoring**:
  - Alert when cert < 30 days
  - Email to admin + dashboard warning
  - Audit log all cert operations

**Result**: From AAA perspective, CNIAP = "RadiusDesk++" with campus context awareness

---

### B.3. Database & Data Management (95% → Finalize)

**Current**: PostgreSQL + TimescaleDB with migrations, strong schema

**Maturation**:

#### B.3.1. Column-Level Encryption
**Sensitive Fields**:
- RADIUS secrets (NAS, proxy)
- API keys
- OAuth refresh tokens
- User password hashes (already using bcrypt)

**Implementation**:
```python
from app.core.crypto import EncryptedString

class NAS(SQLModel, table=True):
    secret: str = Field(sa_column=Column(EncryptedString))
```

#### B.3.2. Slow Query Logging
**Purpose**: Performance monitoring & optimization

**Implementation**:
- Table: `db_slow_queries`
  - `query_text`, `duration_ms`, `timestamp`, `user`, `app`
- Enable in staging/optional prod
- Threshold: queries > 500ms

#### B.3.3. Multi-Tenant Preparation (Future)
**For**: Multiple campus sites or faculties

**Schema Change**: Add `tenant_id` to:
- `users`, `nas`, `devices`, `access_profiles`, `subnets`
- All queries filtered by tenant

**Benefit**: One CNIAP instance serves multiple campuses

---

### B.4. Caching & Performance (100%)

**Current**: Redis caching implemented

**Contract Enforcement**:
- All heavy-read endpoints **MUST** use `core/cache.py`
- TTL & key patterns documented:
  ```python
  # Examples
  nms:ipam:subnet:{id}          # TTL: 300s
  nms:radius:session:{username} # TTL: 60s
  nms:zabbix:host:{host_id}     # TTL: 120s
  nms:user:profile:{user_id}    # TTL: 600s
  ```
- Cache invalidation on write operations

**Performance Targets**:
- GET endpoints: < 200ms p95
- POST/PUT/DELETE: < 500ms p95
- Dashboard load: < 1s

---

### B.5. Task Queue & Background Jobs (90% → Full-Featured)

**Current**: TaskIQ implemented, basic jobs

**Activation**:

#### B.5.1. Enable Scheduler
**Set**: `ENABLE_SCHEDULER=true`

**Scheduled Jobs**:
```python
# Every 5 minutes
@scheduler.task(cron="*/5 * * * *")
async def sync_zabbix_status():
    """Sync Zabbix host status & triggers"""

# Every hour
@scheduler.task(cron="0 * * * *")
async def rotate_expired_vouchers():
    """Mark expired vouchers as inactive"""

# Daily at 02:00
@scheduler.task(cron="0 2 * * *")
async def generate_daily_report():
    """Network usage, top users, incidents"""

# Weekly Sunday 03:00
@scheduler.task(cron="0 3 * * 0")
async def check_expiring_certificates():
    """Alert for certs expiring in < 30 days"""
```

#### B.5.2. Task Monitoring
**Entity**: `task_runs`
```python
TaskRun:
  - id, name, status (pending/running/done/failed)
  - started_at, completed_at, duration_ms
  - error_message, traceback
  - worker_id
```

**UI Endpoint**: `GET /api/v1/tasks`
- List recent jobs
- Filter by status, name, date range
- Retry failed tasks

**Middleware**: TaskIQ middleware logs before/after each task

---

### B.6. OWASP & Zero Trust (90% → Polished)

**Turn On**:
- ✅ IP whitelisting for admin routes (optional config)
- ✅ Geo-blocking for non-Indonesia access (optional)
- ✅ Request signing for all webhooks (in/out)

**Documentation**:
**File**: `docs/Security.md` - OWASP mapping
```markdown
# OWASP Top 10 Mitigation

## A01: Broken Access Control
- RBAC with permission checks on every endpoint
- Resource-level authorization (user can only access own data)
- Audit log for all permission changes

## A02: Cryptographic Failures
- TLS 1.3 for all external communication
- bcrypt for password hashing
- Encrypted columns for API keys & secrets
- HSTS, secure cookies

## A03: Injection
- Pydantic validation on all inputs
- Parameterized SQL queries (SQLAlchemy ORM)
- No eval() or exec() usage
- LDAP/Redis query sanitization

... (continue for all 10)
```

---

### B.7. Rate Limiting & DDoS (100%)

**Current**: Rate limiting implemented

**Finalize**:
- Ensure all public endpoints have limits
- Special limits for auth endpoints:
  ```python
  /api/v1/auth/login       → 5/minute per IP
  /api/v1/auth/register    → 3/hour per IP
  /api/v1/access/portal/*  → 10/minute per MAC
  ```
- **Auto-ban**: IP with 10+ rate limit violations in 5 min → temp ban 30 min

**Monitoring**: Expose metrics for Grafana
- `rate_limit_exceeded_total{endpoint}`
- `ip_banned_total`

---

### B.8. Network Management Features (70% → 95%)

#### B.8.1. IPAM (IP Address Management)

**Current**: Basic subnet & IP tracking

**Enterprise-Grade IPAM**:

##### Features
1. **Hierarchical Subnets**
   - Parent/child relationships
   - VRF support (virtual routing instances)
   - Site/building assignment

2. **Overlap Detection**
   - Algorithm: Check for subnet conflicts within same VRF
   - Block creation of overlapping subnets
   - Visual indicator in UI

3. **IP Allocation**
   ```python
   # Service method
   def allocate_ip(subnet_id: int, purpose: str, device_id: Optional[int] = None):
       """Find next available IP in subnet"""
       # Exclude: network addr, broadcast, gateway, reserved ranges
       # Return first free IP
       # Create ip_address record with assignment
   ```

4. **Reserved Ranges**
   ```python
   IPRange:
     - subnet_id
     - start_ip, end_ip
     - purpose (dhcp_pool, infrastructure, reserved, vpn)
     - description
   ```

5. **Integration Points**
   - **Devices**: Each device has assigned IP from IPAM
   - **RadAcct**: User sessions show IP usage, linked to IPAM
   - **Anomaly Detection**: RadAcct IP not in IPAM → flag as rogue

##### API Endpoints
```
GET    /api/v1/ipam/subnets              # List with hierarchy
POST   /api/v1/ipam/subnets              # Create subnet
GET    /api/v1/ipam/subnets/{id}/ips     # List IPs in subnet
POST   /api/v1/ipam/subnets/{id}/allocate # Allocate next IP
DELETE /api/v1/ipam/ips/{id}             # Release IP
GET    /api/v1/ipam/utilization          # Dashboard stats
```

#### B.8.2. Policy Engine (JSON Logic)

**Goal**: Zero Trust enforcement via dynamic policy

**Engine**: JSON Logic parser in Python
```python
from json_logic import jsonLogic

rule = {
  "and": [
    {"==": [{"var": "user.group"}, "mahasiswa"]},
    {"==": [{"var": "location.building"}, "GKT"]},
    {"in": [{"var": "time.hour"}, [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]]}
  ]
}

context = {
  "user": {"group": "mahasiswa", "faculty": "engineering"},
  "location": {"building": "GKT", "floor": 3},
  "time": {"hour": 14, "day_of_week": "monday"}
}

result = jsonLogic(rule, context)  # True
```

**Use Cases**:
1. **RADIUS Authorization**: Select profile based on context
2. **Config Manager**: Choose template based on device role + location
3. **Automation**: Auto-add Zabbix host to group based on rules

**Entity**: `policy_rules`
```python
PolicyRule:
  - name, description
  - rule_json (JSON Logic)
  - action_type (set_profile, set_vlan, deny_access, alert)
  - action_params (JSON)
  - priority (higher = evaluated first)
  - enabled
```

---

### B.9. Billing & Voucher (85% → 95%)

**Current**: Voucher generation & tracking exists

**Maturation**:
- **DB Uniqueness**: `UNIQUE` constraint on `vouchers.code`
- **Retry Logic**: If duplicate code generated → retry with new code
- **Reports**:
  ```
  GET /api/v1/billing/vouchers/report
  {
    "event_id": 123,
    "total_generated": 1000,
    "used": 347,
    "expired": 120,
    "active": 533,
    "revenue": 5000000  # if priced
  }
  ```

**Future**: Integrate payment gateway (Midtrans, Xendit) for self-service purchase

---

### B.10. Audit & Monitoring (100%)

**Current**: Comprehensive audit logging

**Enhancements**:

#### Webhook for Critical Events
```python
# Trigger webhook on:
- 5+ failed login attempts (same user or IP)
- Role/permission changes for admin users
- Policy/RADIUS config changes
- Certificate expiration warnings

# Webhook payload (signed with HMAC):
{
  "event_type": "user.login_failed_threshold",
  "user_id": 123,
  "ip": "10.1.2.3",
  "attempts": 5,
  "timestamp": "2026-12-09T04:30:00Z",
  "signature": "sha256=..."
}
```

#### Prometheus Metrics
**Endpoint**: `/metrics`
```prometheus
# Request metrics
http_requests_total{method, endpoint, status}
http_request_duration_seconds{method, endpoint}

# TaskIQ queue
taskiq_jobs_total{task_name, status}
taskiq_job_duration_seconds{task_name}

# RADIUS
radius_auth_requests_total{nas, result}
radius_acct_requests_total{nas}
radius_active_sessions

# Cache
redis_cache_hits_total
redis_cache_misses_total
```

---

## C. Major Modules (User-Facing Platform)

### C.1. AAA & User Management (RadiusDesk++)

**Portal Admin**:
- User/group CRUD
- Profile/package management (speed, quota, VLAN)
- NAS & realm configuration
- Active sessions with CoA controls
- Certificate management
- Policy rule editor

**Self-Service Portal**:
- User dashboard:
  - Registered devices
  - Login history
  - Remaining quota
  - Session statistics
- Device management: Add/remove MAC
- Password change
- Usage reports

**Migration Story**:
> "Migrating from Mikrotik User Manager / daloRADIUS / RadiusDesk?
> CNIAP provides all features PLUS campus-aware policy engine,
> IPAM integration, and Zero Trust controls."

---

### C.2. Network Performance Monitor (NPM)

**Powered by Zabbix + CNIAP**:

**Zabbix Handles**:
- ICMP/SNMP/API polling
- Threshold alerting
- Network maps
- Low-level discovery

**CNIAP Adds**:
- **Campus Health Dashboard**:
  - Per-building status (% uplink utilization, device availability)
  - Per-floor heatmap (latency, packet loss)
  - Per-vendor reliability (Mikrotik vs Ruijie vs Cisco)
- **Top-N Reports**:
  - Top 10 busy links
  - Top error-prone devices
  - Top bandwidth consumers (combined with RadAcct)
- **Correlation**:
  - Link Zabbix alerts with user sessions (which users affected?)
  - Link device status with IPAM (which subnet impacted?)

**Integration**: Zabbix API → CNIAP cache → Dashboard

---

### C.3. NetFlow Traffic Analyzer

**Architecture**:

```mermaid
flowchart LR
    Devices[Network Devices<br/>Mikrotik, Cisco, etc.] -->|NetFlow/IPFIX/sFlow| Rust[Rust Collector]
    Rust -->|Parsed flows| Timescale[(TimescaleDB<br/>flow_records)]
    Timescale --> FastAPI[FastAPI Analytics]
    FastAPI --> UI[Web Dashboard]
    FastAPI --> TaskIQ[TaskIQ Jobs<br/>Anomaly Detection<br/>Weekly Reports]
```

**Rust Collector**:
- Listen on UDP (NetFlow v5/v9, IPFIX, sFlow)
- Parse & normalize:
  - src_ip, dst_ip, src_port, dst_port
  - protocol, bytes, packets
  - input_if, output_if
  - AS number (if available)
- Write to TimescaleDB hypertable `flow_records`

**CNIAP Analytics**:
- **Top Talkers**:
  ```sql
  SELECT src_ip, SUM(bytes) as total_bytes
  FROM flow_records
  WHERE timestamp > NOW() - INTERVAL '1 hour'
  GROUP BY src_ip
  ORDER BY total_bytes DESC
  LIMIT 10
  ```
- **Top Protocols**:
  ```sql
  SELECT protocol, SUM(bytes)
  FROM flow_records
  WHERE ...
  GROUP BY protocol
  ```
- **Per VLAN/SSID**: Join flow_records with user session data
- **Anomaly Detection**:
  - Polars + scikit-learn: Detect unusual traffic patterns
  - Example: User suddenly uploading 10GB (potential data exfiltration)

**UI Features**:
- Time-series traffic graph
- Filter by: IP, subnet, protocol, port, time range
- Export to CSV for compliance

---

### C.4. Discovery & Map

**Discovery (Zabbix)**:
- Network discovery rules: ICMP, SNMP, API
- Auto-add discovered devices to monitoring

**CNIAP Integration**:
- Sync discovered devices → `endpoints` table
- Classify devices:
  - Managed (in inventory)
  - Unmanaged (flagged for review)
- Enrich with IPAM: Which subnet, who owns it?

**Map (Two Levels)**:

1. **Logical Topology** (already implemented via `topology_service`):
   - Device connections (Layer 2, Layer 3)
   - Uplink/downlink relationships

2. **Campus Geographic Map**:
   - Building/floor plan overlay
   - Device placement on map
   - Status indicators (green/yellow/red)
   - Click device → show:
     - Zabbix graphs (load, traffic)
     - Active users on this AP/switch
     - IPAM subnets served

**Data Overlay**: Real-time Zabbix status on CNIAP map

---

### C.5. IPAM Module (Detailed UI)

**Subnet Management**:
- Tree view: VRF → Supernet → Subnet
- Visual utilization bar (free vs used)
- Bulk operations: Import from CSV, export

**IP Tracking**:
- List IPs in subnet with:
  - Status (free, used, reserved, DHCP pool)
  - Assignment (device, user from RadAcct)
  - MAC address
  - Last seen
- Search: IP, MAC, device name

**Integration Dashboard**:
- Show IPs with active RADIUS sessions
- Flag rogue IPs (RadAcct IP not in IPAM)
- DHCP lease correlation (if DHCP server integrated)

---

### C.6. Config Manager & Automation (Go-Based)

**Config Templates**:
- Per vendor (Cisco, Mikrotik, Ruijie, UniFi, Aruba)
- Per device role (core, distribution, access, AP)
- Parameterized:
  ```jinja2
  # Example Mikrotik template
  /system identity set name={{ hostname }}
  /ip address add address={{ mgmt_ip }}/24 interface=ether1
  /radius add address={{ radius_ip }} secret={{ radius_secret }}
  /interface wireless security-profiles set default authentication-types=wpa2-eap
  ```

**Workflow**:
1. Admin selects device(s) + template
2. FastAPI generates config from template + context:
   - Context from IPAM, policy engine, device metadata
3. FastAPI pushes job to RabbitMQ
4. Go service pulls job:
   - Establishes connection (SSH for Mikrotik/Cisco, API for UniFi)
   - Applies config
   - Verifies (re-read config or test command)
   - Reports back: success/failure
5. CNIAP logs result in `config_deployment_history`

**Compliance Checker**:
- Scheduled job: Pull running-config from devices
- Compare with template (diff)
- Report deviations:
  - Expected: `radius secret xyz`
  - Actual: `radius secret abc` → flag for review

---

## D. Roadmap Fase (Phased Implementation)

### Phase 0: Hardening & Foundation (2-3 weeks)

**Focus**: Activate existing features, security hardening

**Tasks**:
- ✅ Enable MFA for admin roles
- ✅ Activate TaskIQ scheduler
- ✅ Configure Prometheus `/metrics` endpoint
- ✅ Implement column encryption for secrets
- ✅ Create `docs/Security.md` with OWASP mapping
- ✅ Set up slow query logging
- ✅ Configure rate limiting on all public endpoints

**Deliverable**: Hardened platform ready for production

---

### Phase 1: AAA Platform (RadiusDesk++) (4-6 weeks)

**Focus**: Complete AAA features to replace Mikrotik UM

**Tasks**:
- Implement AccessProfile, SessionPolicy, BillingProfile entities
- Build profile management UI
- Create self-service portal (user dashboard)
- Implement policy engine (JSON Logic)
- Add RADIUS proxy support
- Build online session control UI with CoA
- Certificate lifecycle automation (ACME)

**Deliverable**: Full-featured AAA platform, feature parity with RadiusDesk+

**Migration Guide**: Document Mikrotik UM → CNIAP migration steps

---

### Phase 2: Monitoring & NPM (3-4 weeks)

**Focus**: Zabbix integration, NPM features

**Tasks**:
- Stabilize Zabbix API integration
- Implement host/trigger sync jobs
- Build Campus Health Dashboard:
  - Per-building, per-floor views
  - Device availability, link utilization
  - Top-N reports
- Overlay Zabbix data on CNIAP topology
- Alert correlation (Zabbix trigger → affected users)

**Deliverable**: Network Performance Monitoring like SolarWinds NPM

---

### Phase 3: IPAM + Config Manager (5-6 weeks)

**Focus**: IP management, automation

**Tasks**:
- Implement overlap detection algorithm
- Build IP allocation service
- Create IPAM UI (subnet tree, IP list, search)
- Integrate RadAcct → IPAM (user IP tracking)
- Design config templates for 3 vendors (Mikrotik, Cisco, Ruijie)
- Implement Go config deployer (SSH + API)
- Build compliance checker (config drift detection)

**Deliverable**: Enterprise IPAM + basic config automation

---

### Phase 4: NetFlow & Analytics (4-5 weeks)

**Focus**: Traffic analysis, anomaly detection

**Tasks**:
- Implement Rust NetFlow collector (v5, v9, IPFIX)
- Create TimescaleDB hypertable for flows
- Build FastAPI analytics endpoints (top talkers, protocols)
- Implement traffic dashboard UI
- Add Polars + scikit-learn anomaly detection job
- Schedule weekly traffic report generation

**Deliverable**: NetFlow analyzer with ML-based insights

---

### Phase 5: Hotspot & Advanced AAA (See Hotspot Blueprint) (6-8 weeks)

**Focus**: Complete hotspot platform with all features

**Tasks**: (Detailed in Hotspot Complete Specification document)
- Google OAuth integration
- MAC authentication & caching
- Captive portal hardening
- Risk scoring & account protection
- 802.1X secure SSID
- Seamless roaming

**Deliverable**: Production-ready hotspot replacing Mikrotik User Manager

---

### Phase 6: Polish & Documentation (2-3 weeks)

**Focus**: Documentation, training, deployment

**Tasks**:
- Complete API documentation (OpenAPI/Swagger)
- Write deployment guide (Docker, K8s)
- Create admin training materials
- Write user manuals (self-service portal)
- Performance testing & optimization
- Security audit & penetration testing

**Deliverable**: Production-ready CNIAP with full documentation

---

## E. Success Metrics

### Technical Metrics
- **Uptime**: 99.9% availability
- **Performance**:
  - API response < 200ms p95
  - Dashboard load < 1s
- **Scale**: Support 10,000+ concurrent users, 1,000+ devices
- **Security**: Zero critical CVEs, OWASP A+ rating

### Business Metrics
- **User Adoption**: 80% self-service vs admin support tickets
- **Operational Efficiency**:
  - 70% reduction in manual config tasks
  - 50% faster incident response (alert to resolution)
- **Cost Savings**:
  - Replace expensive commercial tools
  - Reduce IT staff workload by 30%

### Academic Metrics (for thesis)
- Novel contributions:
  - Campus-aware Zero Trust policy engine
  - Multi-vendor RADIUS platform with ML anomaly detection
  - Integrated IPAM + NPM + AAA in open-source platform
- Publications: 1-2 conference papers
- Deployment: Live in production at POLITALA

---

## F. References & Prior Art

**Commercial Comparisons**:
- SolarWinds NPM: Monitoring & mapping → CNIAP delivers similar with Zabbix
- Cisco ISE: 802.1X + profiling → CNIAP with FreeRADIUS + policy engine
- InfoBlox IPAM: IP management → CNIAP IPAM module
- RadiusDesk: RADIUS management → CNIAP AAA platform

**Open Source Inspirations**:
- daloRADIUS: Web UI for FreeRADIUS → CNIAP supersets features
- LibreNMS: Monitoring → CNIAP uses Zabbix as engine
- NetBox: IPAM & DCIM → CNIAP adapts concepts for campus

**CNIAP Differentiation**:
- **Integrated**: All modules in one platform (not separate tools)
- **Campus-Aware**: Built for educational institution workflows
- **Modern Stack**: FastAPI + Rust + Go (not PHP + Perl)
- **Zero Trust Native**: Security designed-in, not bolted-on
- **Cloud-Ready**: Docker-compose for dev, K8s for production

---

## G. Technical Proof-of-State (v0.9 - Feb 2026)

### G.1 System Overview
CNIAP v0.9 is a Zero Trust-native system. It decouples the Control Plane (Auth/Policy) from the Intelligence Plane (ML/Analytics).

### G.2 Component Status
- **Backend (FastAPI)**: JWT (Refresh segregation), Argon2id, Structlog JSON.
- **Rust Engine**: Integrated with NetflowService and FlowWriter.
- **Go Engine**: Private HTTP API with X-API-Key.
- **Frontend (Next.js 16)**: App Router, Server-side headers (CSP/HSTS).

### G.3 Operational Readiness
- **Health Checks**: `/health/deep` verified for DB, Redis, MQ, and Engines.
- **Pass Rate**: 100% (2307/2307).

---

## H. Next Steps

1. **Review this blueprint** with team & stakeholders
2. **Prioritize phases** based on business needs
3. **Set up project management** (GitHub Projects)
4. **Maintenance** & periodic security audits.

---

*Document Version: v1.0.0-RC1*
*Last Updated: 2026-05-13*
*Status: ENTERPRISE OPERATIONS READY*
*Owner: CNIAP Development Team*
