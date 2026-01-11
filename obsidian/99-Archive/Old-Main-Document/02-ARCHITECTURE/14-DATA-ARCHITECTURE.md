# 🗄️ Data Architecture & Database Models

## 1. Model Categories Overview

CNIAP menggunakan **19 model files** dengan total **100+ tabel** yang diorganisir dalam domain berikut:

```mermaid
mindmap
    root((CNIAP<br/>Database))
        Analytics
            User Daily Usage
            AP Stats
            Anomaly Detection
            ML Model Registry
        Authentication
            OAuth Identity
            Access Devices
            Auth Events
            Permissions
        Automation
            Config Templates
            Config Backups
            Deployments
        Billing
            Plans
            Vouchers
            Invoices
        IPAM
            VLANs
            Subnets
            IP Addresses
        Location
            Current Location
            Location History
        Payment
            Transactions
            Payment Methods
        Policy
            Policy Rules
            Conditions
        RADIUS
            NAS
            RadCheck
            RadReply
            RadAcct
        Topology
            Sites
            Rooms
            Racks
            Links
        User
            Admin Users
            Sessions
```

---

## 2. Model Files Reference

| File | Domain | Tables | Description |
|------|--------|--------|-------------|
| `analytics.py` | Analytics | 2 | Session events, log severity |
| `analytics_models.py` | Analytics | 24 | ML models, predictions, scores |
| `audit.py` | Security | 4 | Audit logs, IP access control |
| `auth_types.py` | Auth | 1 | Permissions |
| `automation.py` | CMDB | 4 | Config templates, backups |
| `billing.py` | Billing | 6 | Plans, vouchers, invoices |
| `hotspot.py` | Hotspot | 4 | OAuth, devices, auth events |
| `ipam.py` | IPAM | 6 | VLANs, subnets, IPs |
| `location.py` | Location | 2 | User location tracking |
| `password.py` | Auth | 2 | Password history, reset tokens |
| `payment.py` | Payment | 2 | Transactions, methods |
| `policy.py` | Policy | 1 | Dynamic policy rules |
| `radius.py` | RADIUS | 14 | Core RADIUS tables |
| `radius_security.py` | Security | 1 | Attribute sensitivity |
| `role.py` | RBAC | 2 | Roles, permissions |
| `session.py` | Auth | 1 | Admin sessions |
| `topology.py` | Topology | 5 | Sites, rooms, racks, links |
| `user.py` | Identity | 2 | Admin users |

---

## 3. Detailed Domain Documentation

### 3.1 Topology & Asset Management

```mermaid
erDiagram
    Site ||--o{ Room : contains
    Site ||--o{ Vlan : has
    Site ||--o{ Subnet : has
    Room ||--o{ Rack : contains
    Room ||--o{ Nas : houses
    Rack ||--o{ Nas : mounts

    Site {
        int id PK
        string code UK
        string name
        string category
        string address
        float latitude
        float longitude
        string timezone
        string status
    }

    Room {
        int id PK
        int site_id FK
        string name UK
        string floor
        string function
        int power_capacity_kva
        bool has_ups
        bool has_ac
    }

    Rack {
        int id PK
        int room_id FK
        string name UK
        string type
        int total_units
        int used_units
        int power_capacity_w
        float current_power_draw
    }
```

**Features:**
| Feature | Status | Description |
|---------|--------|-------------|
| Site CRUD | ✅ | Campus locations |
| Room Management | ✅ | Rooms/floors per site |
| Rack Management | ✅ | Server racks with power tracking |
| Topology Links | ✅ | Device interconnections |
| Site Categories | ✅ | Faculty, Lab, Datacenter, etc. |
| GPS Coordinates | ✅ | lat/long for mapping |

---

### 3.2 Location Tracking (GDPR Compliant)

```mermaid
erDiagram
    UserCurrentLocation {
        bigint id PK
        string username
        int site_id FK
        int room_id FK
        int nas_id FK
        string privacy_level
        datetime last_seen
        string retention_policy
    }

    UserLocationHistory {
        bigint id PK
        string username
        int from_site_id FK
        int to_site_id FK
        datetime timestamp
        bool legal_hold
        datetime expires_at
    }
```

**Features:**
| Feature | Status | Description |
|---------|--------|-------------|
| Real-time Location | ✅ Model | Current user position |
| Location History | ✅ Model | Movement tracking |
| GDPR Anonymization | ✅ | anonymize() method |
| Data Retention | ✅ | 30/90/365 day policies |
| Privacy Levels | ✅ | Public/Internal/Confidential |
| Right to Erasure | ✅ | GDPR Article 17 |
| Data Portability | ✅ | GDPR Article 20 export |

---

### 3.3 Policy Engine (Zero Trust)

```mermaid
flowchart LR
    subgraph "Policy Evaluation"
        REQ[Request] --> COND{Conditions}
        COND -->|Match| ACTION[Actions]
        COND -->|No Match| NEXT[Next Policy]
        ACTION --> EFFECT{Effect}
        EFFECT --> PERMIT[PERMIT]
        EFFECT --> DENY[DENY]
    end
```

**PolicyRule Fields:**
```python
class PolicyRule(SQLModel):
    name: str                    # "Block_Lab_After_Hours"
    scope: PolicyScope           # authorization, accounting, post_auth, coa
    priority: int                # Lower = higher priority
    conditions: dict             # JSON conditions
    actions: dict                # JSON actions (RADIUS reply, webhook)
    effect: PolicyEffect         # permit, deny, drop
    logic_operator: LogicOperator  # AND, OR
    is_enabled: bool
    valid_from: datetime
    valid_until: datetime
    hit_count: int               # Policy statistics
```

**Features:**
| Feature | Status | Description |
|---------|--------|-------------|
| Dynamic Rules | ✅ Model | JSON-based conditions |
| Time-based Access | ✅ Model | valid_from/valid_until |
| Priority Ordering | ✅ Model | Evaluate in order |
| Hit Counting | ✅ Model | Policy analytics |
| Risk Assessment | ✅ Model | Auto risk calculation |
| CoA Actions | ✅ Model | Disconnect via policy |
| Webhook Actions | ✅ Model | External integrations |
| Rust Integration | 📋 Planned | High-speed evaluation |

---

### 3.4 Automation & CMDB

```mermaid
sequenceDiagram
    participant ADMIN as Admin
    participant API as FastAPI
    participant TMPL as ConfigTemplate
    participant DEPLOY as ConfigDeployment
    participant NAS as Device

    ADMIN->>API: Create template (Jinja2)
    API->>TMPL: Save (draft status)
    ADMIN->>API: Approve template
    TMPL->>TMPL: Status = approved

    ADMIN->>API: Deploy to device
    API->>DEPLOY: Create deployment job
    DEPLOY->>NAS: SSH/Netconf push
    NAS-->>DEPLOY: Result
    DEPLOY->>DEPLOY: Status = success/failed
    DEPLOY->>DEPLOY: Sanitize secrets
```

**Features:**
| Feature | Status | Description |
|---------|--------|-------------|
| Config Templates | ✅ Model | Jinja2 templates |
| Template Versioning | ✅ Model | History of changes |
| Template Approval | ✅ Model | ITIL change management |
| Config Deployment | ✅ Model | Push to devices |
| Secret Sanitization | ✅ | Redact passwords in logs |
| Config Backup | ✅ Model | Pull running configs |
| Vendor Support | ✅ | Mikrotik, Cisco, Ruijie, etc. |

---

### 3.5 Payment Gateway

```mermaid
flowchart LR
    subgraph "Payment Flow"
        USER[User] --> CHECKOUT[Checkout]
        CHECKOUT --> GATEWAY[Payment Gateway]
        GATEWAY --> MIDTRANS[Midtrans]
        GATEWAY --> XENDIT[Xendit]
        GATEWAY --> STRIPE[Stripe]
        MIDTRANS --> WEBHOOK[Webhook]
        WEBHOOK --> UPDATE[Update Status]
    end
```

**Features:**
| Feature | Status | Description |
|---------|--------|-------------|
| Payment Transaction | ✅ Model | Full ledger |
| Multiple Providers | ✅ Model | Midtrans, Xendit, Stripe |
| Payment Methods | ✅ Model | VA, E-wallet, card |
| Transaction UUID | ✅ | Secure external ID |
| Price Snapshot | ✅ | Immutable history |
| Refund Support | ✅ Model | Status tracking |
| Webhook Handler | 🔴 TODO | Gateway callbacks |

---

### 3.6 Analytics (24 Tables)

| Table | Purpose | Key Metrics |
|-------|---------|-------------|
| `analytics_user_daily_usage` | User traffic | bytes, sessions, hours |
| `analytics_user_anomaly` | Anomaly scores | score, type, factors |
| `analytics_user_profile` | User clusters | Light/Normal/Heavy/Power |
| `analytics_ap_hourly_stats` | AP metrics | clients, bytes, sessions |
| `analytics_ap_health` | AP health | error_rate, retransmit |
| `analytics_ap_score` | AP grades | 0-100 composite |
| `analytics_ap_anomaly` | AP anomalies | detection events |
| `analytics_auth_failures` | Security | brute-force detection |
| `analytics_security_alerts` | Alerts | severity, acknowledged |
| `analytics_suspicious_traffic` | Traffic analysis | patterns, risk |
| `analytics_device_availability` | Uptime | MTBF, MTTR |
| `analytics_sla_metrics` | SLA | percentages, targets |
| `analytics_event_correlations` | Impact | correlated events |
| `analytics_capacity_forecast` | Predictions | future values |
| `analytics_location_growth` | Growth | rates, projections |
| `analytics_config_impact` | Changes | before/after metrics |
| `analytics_ux_score` | Experience | composite UX grade |
| `analytics_vlan_daily_stats` | VLAN | traffic, users |
| `analytics_peak_patterns` | Patterns | peak hours |
| `analytics_device_behavior` | Devices | behavior score |
| `analytics_model_registry` | ML | model versions |
| `analytics_training_job` | ML | training history |

---

## 4. Rust Engine - Current State

### 4.1 Implemented

```rust
// src/main.rs - Current endpoints
#[get("/health")]           // Health check
#[get("/")]                  // Service info
#[get("/api/v1/collectors/status")]  // Collector status
#[get("/api/v1/cache/stats")]        // Cache stats
```

### 4.2 Planned Features

| Feature | Status | Port | Description |
|---------|--------|------|-------------|
| NetFlow v5 | 🔴 TODO | UDP 2055 | Basic flow parser |
| NetFlow v9 | 🔴 TODO | UDP 2055 | Template-based |
| IPFIX | 📋 Future | UDP 4739 | Extended flows |
| sFlow | 📋 Future | UDP 6343 | Sampled traffic |
| Session Correlator | 📋 Future | - | Map RADIUS to flows |
| Policy Evaluator | 📋 Future | - | High-speed rules |
| MAC Cache | 📋 Future | - | Sub-ms lookups |

### 4.3 Rust Module Structure (Planned)

```
rust_engine/src/
├── main.rs              ✅ Health + API
├── models.rs            ✅ Data structures
├── netflow.rs           ✅ Partial parser
├── netflow/             🔴 TODO
│   ├── v5.rs            # NetFlow v5
│   ├── v9.rs            # NetFlow v9
│   └── ipfix.rs         # IPFIX
├── sflow/               📋 Future
├── aggregator/          📋 Future
│   ├── window.rs        # Time windows
│   └── top_talkers.rs   # Real-time top N
├── db/                  📋 Future
│   └── writer.rs        # TimescaleDB batch
├── cache/               📋 Future
│   └── mac.rs           # MAC lookup
└── policy/              📋 Future
    └── evaluator.rs     # Rule evaluation
```

---

## 5. Feature Gap Analysis (Updated)

### 5.1 Status Update

Berikut adalah status fitur yang sebelumnya ditandai sebagai "Missing", kini telah didokumentasikan di Module/Section terkait:

| Feature | Model Exists | Documented | Section / Module |
|---------|:------------:|:----------:|------------------|
| Topology (Sites) | ✅ | ✅ | 3.1 Topology & Asset Management |
| Topology (Rooms) | ✅ | ✅ | 3.1 Topology & Asset Management |
| Topology (Racks) | ✅ | ✅ | 3.1 Topology & Asset Management |
| Location Tracking | ✅ | ✅ | 3.2 Location Tracking |
| Payment Gateway | ✅ | ✅ | 3.5 Payment Gateway |
| Policy Engine | ✅ | ✅ | 3.3 Policy Engine |
| Config Automation | ✅ | ✅ | 3.4 Automation & CMDB |
| Rust Engine | ✅ | ✅ | 4. Rust Engine & [13-ENGINE-ARCHITECTURE](./13-ENGINE-ARCHITECTURE.md) |

*(Note: Section 5.2 "Undocumented Features" kini telah tertangani dalam dokumentasi detail di Section 3)*

---

## 6. Updated Feature Count

### From Model Analysis:

| Category | Documented | Discovered | New Total |
|----------|:----------:|:----------:|:---------:|
| Topology | 0 | 25 | 25 |
| Location | 0 | 15 | 15 |
| Payment | 0 | 12 | 12 |
| Policy Engine | 0 | 18 | 18 |
| Automation | 0 | 20 | 20 |
| Rust Engine | 5 | 15 | 20 |
| **TOTAL NEW** | **5** | **105** | **110** |

**Updated Grand Total: 234 + 110 = 344 Features**

---

## 7. API Schemas & Data Transfer Objects (DTO)

Selain Database Models (`app/models`), arsitektur ini menggunakan **Pydantic Schemas** (`app/schemas`) secara ekstensif untuk layer API. Ini menerapkan prinsip **Secure SDLC** dan separation of concerns.

### 7.1 Architecture Pattern

Setiap entitas utama memiliki hierarki schema standar:

1.  **Base Schema** (`*Base`): Field umum yang dishare.
2.  **Create Schema** (`*Create`): Field yang wajib saat pembuatan (termasuk validasi ketat).
3.  **Update Schema** (`*Update`): Field opsional untuk partial update (PATCH).
4.  **Read/Public Schema** (`*Read` / `*Public`): Representasi aman untuk output API.
    *   **CRITICAL**: `hashed_password` dan field sensitif lainnya **DIBUANG** di layer ini.
    *   Menggunakan `UUID` (public_id) alih-alih `Integer ID` database internal untuk mencegah enumeration attack.

### 7.2 Key Schema Modules

| Module | Schema Prefix | Examples |
|--------|---------------|----------|
| `auth_flow` | `Login*` | LoginRequest, TokenPayload |
| `user` | `User*` | UserCreate, UserPublic (Clean from secrets) |
| `policy` | `Policy*` | PolicyRuleCreate, PolicyConditionGroup (Dynamic JSON) |
| `billing` | `InternetPlan*` | InternetPlanPublic, PaymentTransactionPublic |
| `hotspot` | `AccessDevice*` | AccessDeviceCreate, AuthEventRead |
| `topology` | `Site*`, `Rack*` | SiteRead, RackUpdate |

---

_See also: [12-COMPLETE-FEATURES.md](./12-COMPLETE-FEATURES.md) for full feature list_
_See also: [11-MACHINE-LEARNING.md](./11-MACHINE-LEARNING.md) for ML details_

---

## 8. Database Optimization Strategy (v2.1)

### 8.1 JSONB Indexing (GIN)
Untuk menangani data semi-structured (seperti `extra_data`, `config_parameters`), sistem menggunakan **GIN (Generalized Inverted Index)**.
*   **Performance**: Mempercepat query `jsonb_path_query` hingga 10x-50x.
*   **Compliance**: Memungkinkan pencarian cepat dalam audit log yang besar.
*   **Implementation**: `Index("idx_name", "column", postgresql_using="gin")` di `__table_args__`.

### 8.2 Identity Security (UUIDv7)
Menggantikan UUIDv4 standar untuk Primary Key yang terekspos publik dan audit trails.
*   **Time-Sortable**: UUIDv7 menyisipkan timestamp di 48-bit pertama, memungkinkan indexing B-Tree yang lebih efisien (kurang fragmentasi dibanding UUIDv4).
*   **High Entropy**: Tetap aman dari tebakan (128-bit).
*   **Usage**: `User.public_id`, `AuditLog.id`, high-volume events.

### 8.3 Asynchronous Loading Pattern
Karena backend menggunakan **FastAPI (Async/Await)**, pattern loading relasi SQLAlchemy diubah.
*   **Problem**: `lazy="joined"` atau default lazy loading sering memicu I/O blocking atau N+1 query issue di async context.
*   **Solution**: `lazy="selectin"`.
    *   Mengambil relasi dalam query terpisah (SELECT IN) yang efisien untuk AsyncPG.
    *   Mencegah error `MissingGreenlet` yang umum terjadi saat mengakses relasi di luar session scope.
