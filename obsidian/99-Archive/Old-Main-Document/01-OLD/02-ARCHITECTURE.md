# 🏗️ System Architecture - Complete Documentation

## 1. Architecture Layers

```mermaid
flowchart TB
    subgraph "Layer 1: Presentation"
        FE[Next.js Frontend<br/>:3000]
        Portal[Captive Portal<br/>Static HTML]
    end

    subgraph "Layer 2: Control Plane"
        API[FastAPI Backend<br/>:8000<br/>─────────────<br/>• REST API Gateway<br/>• Business Logic<br/>• RBAC Authorization<br/>• Policy Engine<br/>• Job Orchestration]
    end

    subgraph "Layer 3: AAA Execution"
        RADIUS[FreeRADIUS<br/>:1812/1813 UDP<br/>─────────────<br/>• Auth Protocol<br/>• Accounting<br/>• CoA/EAP<br/>• Group Policies]
    end

    subgraph "Layer 4: High-Performance Engines"
        RUST[Rust Engine<br/>:8090<br/>─────────────<br/>• NetFlow/IPFIX<br/>• sFlow Collection<br/>• Pre-aggregation]

        GO[Go Engine<br/>:8091<br/>─────────────<br/>• Config Deploy<br/>• SNMP Polling<br/>• Mass CoA]
    end

    subgraph "Layer 5: Background Processing"
        WORKER[TaskIQ Worker<br/>─────────────<br/>• Async Jobs<br/>• Email/Alerts]

        SCHED[TaskIQ Scheduler<br/>─────────────<br/>• Cron Jobs<br/>• Reports]
    end

    subgraph "Layer 6: Monitoring"
        ZABBIX[Zabbix Stack<br/>:8081<br/>─────────────<br/>• Discovery<br/>• Alerting<br/>• Metrics]
    end

    subgraph "Layer 7: Data"
        DB[(TimescaleDB<br/>:5432<br/>─────────────<br/>Master Data +<br/>Time-series)]
        REDIS[(Redis<br/>:6379<br/>─────────────<br/>Cache +<br/>Sessions)]
        RMQ[RabbitMQ<br/>:5672<br/>─────────────<br/>Message Queue]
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

    style API fill:#4CAF50,color:#fff
    style RADIUS fill:#2196F3,color:#fff
    style RUST fill:#FF9800,color:#fff
    style GO fill:#00BCD4,color:#fff
    style ZABBIX fill:#9C27B0,color:#fff
```

---

## 2. Component Responsibility Matrix

### 2.1 Detailed Role Assignment

| Component            | Primary Role                    | Secondary Role            | Does NOT Do                       |
| -------------------- | ------------------------------- | ------------------------- | --------------------------------- |
| **FastAPI**          | API Gateway, Business Logic     | Policy Engine, RBAC       | Device polling, Packet processing |
| **FreeRADIUS**       | RADIUS Protocol, AAA Execution  | Group/Profile enforcement | User CRUD, Business logic         |
| **Rust Engine**      | Flow Collection (NetFlow/IPFIX) | Pre-aggregation           | AAA, User management              |
| **Go Engine**        | Device Automation, Config Push  | Mass CoA, SNMP Polling    | Policy decisions                  |
| **Analytics Engine** | Anomaly Detection, Profiling    | Capacity Forecasting      | Real-time processing, AAA         |
| **Zabbix**           | Metrics Collection, Alerting    | Device Discovery          | AAA, Billing                      |
| **TaskIQ Worker**    | Async Job Execution             | Email notifications       | Real-time requests                |
| **Redis**            | Session Cache, Rate Limiting    | MAC Auth Cache            | Persistent storage                |
| **RabbitMQ**         | Inter-service Messaging         | Job Queue                 | Data storage                      |
| **TimescaleDB**      | All Persistent Data             | Time-series Analytics     | Real-time cache                   |

### 2.2 Data Ownership Matrix

```mermaid
flowchart LR
    subgraph "FastAPI Owns"
        A1[users]
        A2[roles]
        A3[policy_rules]
        A4[subnets/vlans]
        A5[config_templates]
        A6[audit_logs]
    end

    subgraph "FreeRADIUS Owns"
        B1[radcheck]
        B2[radreply]
        B3[radusergroup]
        B4[radgroupcheck]
        B5[radgroupreply]
        B6[radacct]
    end

    subgraph "Shared (FastAPI writes, RADIUS reads)"
        C1[nas]
        C2[radius_profiles]
    end

    subgraph "Redis Owns"
        D1[mac_cache]
        D2[session_tokens]
        D3[rate_limits]
    end
```

---

## 3. Use Case Diagram

```mermaid
flowchart TB
    subgraph "Actors"
        Admin[👤 Admin/NOC]
        User[👤 End User]
        Device[📱 Device/NAS]
        System[⚙️ System]
    end

    subgraph "Authentication & Access"
        UC1((Login via Google OAuth))
        UC2((Login via Voucher))
        UC3((MAC Auto-login))
        UC4((802.1X Auth))
    end

    subgraph "User Self-Service"
        UC5((View Session Status))
        UC6((Manage Devices))
        UC7((Disconnect Session))
        UC8((View Usage History))
    end

    subgraph "Admin Management"
        UC9((Manage Users))
        UC10((Manage NAS))
        UC11((Manage Profiles))
        UC12((View Analytics))
        UC13((Monitor Sessions))
        UC14((Send CoA))
    end

    subgraph "System Operations"
        UC15((RADIUS Auth Request))
        UC16((Accounting Update))
        UC17((Sync Zabbix))
        UC18((Generate Reports))
    end

    User --> UC1
    User --> UC2
    User --> UC5
    User --> UC6
    User --> UC7
    User --> UC8

    Device --> UC3
    Device --> UC4
    Device --> UC15
    Device --> UC16

    Admin --> UC9
    Admin --> UC10
    Admin --> UC11
    Admin --> UC12
    Admin --> UC13
    Admin --> UC14

    System --> UC17
    System --> UC18
```

---

## 4. Sequence Diagrams

### 4.1 Google OAuth Login Flow

```mermaid
sequenceDiagram
    autonumber
    participant U as User Device
    participant NAS as Mikrotik NAS
    participant FRD as FreeRADIUS
    participant R as Redis
    participant P as Portal
    participant API as FastAPI
    participant G as Google OAuth
    participant DB as PostgreSQL

    rect rgb(240, 240, 240)
        Note over U,DB: Phase 1: Initial Connection (MAC Cache Miss)
        U->>NAS: Connect to WiFi SSID
        NAS->>FRD: Access-Request (MAC=AA:BB:CC)
        FRD->>R: GET mac_cache:AA:BB:CC
        R-->>FRD: NULL (miss)
        FRD-->>NAS: Access-Reject
        NAS->>U: HTTP Redirect → Portal
    end

    rect rgb(230, 255, 230)
        Note over U,DB: Phase 2: OAuth Authentication
        U->>P: Open portal page
        P-->>U: Login page (< 500ms)
        U->>G: Click "Login with Google"
        G-->>U: Google consent screen
        U->>G: Approve
        G-->>P: Authorization code
        P->>G: Exchange code for tokens
        G-->>P: ID Token + Access Token
    end

    rect rgb(230, 230, 255)
        Note over U,DB: Phase 3: Session Creation
        P->>API: POST /hotspot/login {token, mac, nas_ip}
        API->>API: Validate ID Token
        API->>API: Extract email, resolve policy
        API->>DB: INSERT radusergroup (username, group)
        API->>R: SET mac_cache:AA:BB:CC TTL=7d
        API->>DB: INSERT auth_event (success)
        API-->>P: {success: true, username}
    end

    rect rgb(255, 245, 230)
        Note over U,DB: Phase 4: Network Access Grant
        P->>NAS: Trigger re-authentication (callback)
        NAS->>FRD: Access-Request (MAC=AA:BB:CC)
        FRD->>R: GET mac_cache:AA:BB:CC
        R-->>FRD: {username, group}
        FRD->>DB: SELECT radgroupreply WHERE groupname=?
        DB-->>FRD: Mikrotik-Rate-Limit, VLAN, etc.
        FRD-->>NAS: Access-Accept + Attributes
        NAS-->>U: ✅ Internet Access Granted
    end

    rect rgb(240, 240, 240)
        Note over U,DB: Phase 5: Accounting
        NAS->>FRD: Accounting-Request (Start)
        FRD->>DB: INSERT radacct
    end
```

### 4.2 MAC Auto-Login Flow (Returning User)

```mermaid
sequenceDiagram
    autonumber
    participant U as User Device
    participant NAS as Mikrotik NAS
    participant FRD as FreeRADIUS
    participant R as Redis
    participant DB as PostgreSQL

    Note over U,DB: Returning user with valid MAC cache

    U->>NAS: Connect to WiFi
    NAS->>FRD: Access-Request (MAC=AA:BB:CC)
    FRD->>R: GET mac_cache:AA:BB:CC
    R-->>FRD: {username: "user@mhs.politala.ac.id", group: "politala-mahasiswa"}

    Note over FRD: Cache HIT! Skip portal.

    FRD->>DB: SELECT radgroupreply WHERE groupname='politala-mahasiswa'
    DB-->>FRD: Mikrotik-Rate-Limit=20M/20M, VLAN=20
    FRD-->>NAS: Access-Accept + Attributes
    NAS-->>U: ✅ Internet (< 500ms total)

    FRD->>R: EXPIRE mac_cache:AA:BB:CC (refresh TTL)
    NAS->>FRD: Accounting-Start
    FRD->>DB: INSERT radacct
```

### 4.3 Admin Session Disconnect (CoA)

```mermaid
sequenceDiagram
    autonumber
    participant A as Admin
    participant API as FastAPI
    participant RMQ as RabbitMQ
    participant GO as Go Engine
    participant NAS as Mikrotik NAS
    participant R as Redis

    A->>API: POST /radius/sessions/{id}/disconnect
    API->>API: Validate admin permission
    API->>RMQ: Publish {action: "disconnect", session_id, nas_ip}
    API-->>A: {status: "pending"}

    GO->>RMQ: Consume message
    GO->>NAS: RADIUS CoA Disconnect-Request (port 3799)
    NAS-->>GO: CoA-ACK
    GO->>R: DELETE mac_cache:{mac}
    GO->>RMQ: Publish {result: "success"}

    API->>RMQ: Consume result
    API->>API: Update audit log
```

---

## 5. Database Entity Relationship Diagram

```mermaid
erDiagram
    %% ====== USER & AUTH ======
    admin_users ||--o{ admin_sessions : "has"
    admin_users ||--o{ audit_logs : "creates"
    admin_users }o--|| roles : "assigned"

    admin_users {
        int id PK
        string username UK
        string email UK
        string password_hash
        string full_name
        int role_id FK
        bool mfa_enabled
        bool is_active
        datetime last_login
    }

    roles {
        int id PK
        string name UK
        json permissions
    }

    %% ====== RADIUS (FreeRADIUS Owned) ======
    radcheck {
        int id PK
        string username
        string attribute
        string op
        string value
    }

    radreply {
        int id PK
        string username
        string attribute
        string op
        string value
    }

    radusergroup {
        int id PK
        string username
        string groupname
        int priority
    }

    radgroupcheck {
        int id PK
        string groupname
        string attribute
        string op
        string value
    }

    radgroupreply {
        int id PK
        string groupname
        string attribute
        string op
        string value
    }

    radacct {
        bigint radacctid PK
        string acctsessionid
        string username
        string nasipaddress
        datetime acctstarttime
        datetime acctstoptime
        bigint acctinputoctets
        bigint acctoutputoctets
        string framedipaddress
    }

    nas ||--o{ radacct : "logs"
    nas {
        int id PK
        string nasname UK
        string shortname
        string secret
        string type
        string description
        int site_id FK
    }

    %% ====== HOTSPOT (Minimal) ======
    user_oauth_identities ||--o{ access_devices : "owns"
    user_oauth_identities ||--o{ auth_events : "triggers"

    user_oauth_identities {
        int id PK
        string provider
        string subject UK
        string email UK
        string username
        datetime last_login_at
        int risk_score
    }

    access_devices {
        int id PK
        string username FK
        string mac_address
        string device_name
        bool is_trusted
        bool is_blocked
    }

    auth_events {
        int id PK
        string username
        string event_type
        string ip_address
        string device_mac
        int risk_score
        datetime timestamp
    }

    %% ====== TOPOLOGY ======
    sites ||--o{ rooms : "contains"
    sites ||--o{ nas : "hosts"
    rooms ||--o{ racks : "contains"

    sites {
        int id PK
        string name
        string code UK
        string category
        string address
    }

    rooms {
        int id PK
        string name
        int floor
        int site_id FK
        string function
    }

    racks {
        int id PK
        string name
        int room_id FK
        int height_u
    }

    %% ====== IPAM ======
    vlans ||--o{ subnets : "assigned"
    subnets ||--o{ ip_addresses : "contains"

    vlans {
        int id PK
        int vlan_id UK
        string name
        string category
    }

    subnets {
        int id PK
        string network
        string gateway
        int vlan_id FK
    }

    ip_addresses {
        int id PK
        string ip_address UK
        int subnet_id FK
        string status
        string mac_address
    }

    %% ====== BILLING ======
    internet_plans ||--o{ vouchers : "defines"
    voucher_batches ||--o{ vouchers : "generates"

    internet_plans {
        int id PK
        string name
        int speed_up
        int speed_down
        decimal price
        int validity_days
    }

    vouchers {
        int id PK
        string code UK
        int plan_id FK
        int batch_id FK
        string status
        datetime used_at
    }

    voucher_batches {
        int id PK
        string name
        int plan_id FK
        int quantity
    }
```

---

## 6. Deployment Diagram

```mermaid
flowchart TB
    subgraph "Docker Host (Production)"
        subgraph "Data Layer"
            DB[(TimescaleDB<br/>Volume: nms_db_data)]
            REDIS[(Redis<br/>Volume: nms_redis_data)]
            RMQ[RabbitMQ<br/>Volume: nms_rabbitmq_data]
        end

        subgraph "Application Layer"
            BE[Backend Container<br/>FastAPI<br/>Replicas: 2]
            FE[Frontend Container<br/>Next.js<br/>Replicas: 2]
            W[Worker Container<br/>TaskIQ<br/>Replicas: 2]
            S[Scheduler Container<br/>TaskIQ<br/>Replicas: 1]
        end

        subgraph "AAA Layer"
            RAD[RADIUS Container<br/>FreeRADIUS<br/>Replicas: 2]
        end

        subgraph "Engine Layer"
            RUST[Rust Container<br/>NetFlow Collector]
            GO[Go Container<br/>Automation]
        end

        subgraph "Monitoring Layer"
            ZS[Zabbix Server]
            ZW[Zabbix Web]
            ZDB[(Zabbix DB)]
        end
    end

    subgraph "External"
        LB[Load Balancer<br/>Nginx/HAProxy]
        NAS1[NAS/AP 1]
        NAS2[NAS/AP 2]
        NASN[NAS/AP N]
    end

    LB --> BE
    LB --> FE
    NAS1 --> RAD
    NAS2 --> RAD
    NASN --> RAD

    BE --> DB
    BE --> REDIS
    BE --> RMQ
    RAD --> DB
    RAD --> REDIS
    W --> RMQ
    S --> RMQ
    RUST --> DB
    GO --> RMQ
```

---

## 7. Network Topology

```mermaid
flowchart TB
    subgraph "Internet"
        ISP[ISP Gateway]
    end

    subgraph "DMZ (VLAN 1)"
        FW[Firewall]
        LB[Load Balancer]
    end

    subgraph "Server Zone (VLAN 100)"
        SRV1[Docker Host 1<br/>CNIAP Stack]
        SRV2[Docker Host 2<br/>CNIAP Stack]
    end

    subgraph "Staff Zone (VLAN 10)"
        SW_STAFF[Core Switch]
        AP_STAFF1[AP Staff 1]
        AP_STAFF2[AP Staff 2]
    end

    subgraph "Student Zone (VLAN 20)"
        SW_STUDENT[Core Switch]
        AP_STU1[AP Student 1]
        AP_STU2[AP Student 2]
        AP_STU3[AP Student 3]
    end

    subgraph "Guest Zone (VLAN 30)"
        SW_GUEST[Core Switch]
        AP_GUEST[AP Guest]
    end

    ISP --> FW
    FW --> LB
    LB --> SRV1
    LB --> SRV2

    FW --> SW_STAFF
    FW --> SW_STUDENT
    FW --> SW_GUEST

    SW_STAFF --> AP_STAFF1
    SW_STAFF --> AP_STAFF2
    SW_STUDENT --> AP_STU1
    SW_STUDENT --> AP_STU2
    SW_STUDENT --> AP_STU3
    SW_GUEST --> AP_GUEST

    AP_STAFF1 -.->|RADIUS| SRV1
    AP_STU1 -.->|RADIUS| SRV1
    AP_GUEST -.->|RADIUS| SRV1
```

---

## 8. State Diagram - User Session

```mermaid
stateDiagram-v2
    [*] --> Disconnected

    Disconnected --> AuthPending: Connect to WiFi

    AuthPending --> MACCacheCheck: RADIUS Request

    MACCacheCheck --> Authenticated: Cache HIT
    MACCacheCheck --> PortalRedirect: Cache MISS

    PortalRedirect --> OAuthFlow: Click Google Login
    PortalRedirect --> VoucherFlow: Enter Voucher

    OAuthFlow --> SessionCreated: OAuth Success
    VoucherFlow --> SessionCreated: Voucher Valid

    OAuthFlow --> PortalRedirect: OAuth Failed
    VoucherFlow --> PortalRedirect: Voucher Invalid

    SessionCreated --> Authenticated: MAC Cached

    Authenticated --> Active: Accounting Start

    Active --> Active: Accounting Update (interim)
    Active --> SessionTimeout: Session-Timeout reached
    Active --> IdleTimeout: Idle-Timeout reached
    Active --> AdminDisconnect: CoA Disconnect
    Active --> UserLogout: User clicks Logout

    SessionTimeout --> Disconnected: Accounting Stop
    IdleTimeout --> Disconnected: Accounting Stop
    AdminDisconnect --> Disconnected: Cache Cleared
    UserLogout --> Disconnected: Cache Cleared
```

---

## 9. Communication Protocol Matrix

| From      | To          | Protocol | Port | Security      | Purpose    |
| --------- | ----------- | -------- | ---- | ------------- | ---------- |
| Browser   | Frontend    | HTTPS    | 443  | TLS 1.3       | Web UI     |
| Frontend  | Backend     | HTTPS    | 8000 | TLS 1.3       | API calls  |
| Backend   | PostgreSQL  | TCP      | 5432 | TLS           | Queries    |
| Backend   | Redis       | TCP      | 6379 | Password      | Cache      |
| Backend   | RabbitMQ    | AMQP     | 5672 | TLS           | Messaging  |
| NAS/AP    | FreeRADIUS  | UDP      | 1812 | Shared Secret | Auth       |
| NAS/AP    | FreeRADIUS  | UDP      | 1813 | Shared Secret | Accounting |
| Go Engine | NAS/AP      | UDP      | 3799 | Shared Secret | CoA        |
| Go Engine | NAS/AP      | TCP      | 22   | SSH Key       | Config     |
| Router    | Rust Engine | UDP      | 2055 | None          | NetFlow    |
| Zabbix    | NAS/AP      | UDP      | 161  | Community     | SNMP       |

---

## 10. Security Zones

```mermaid
flowchart TB
    subgraph "Zone 0: Internet (Untrusted)"
        INT[Internet Users]
    end

    subgraph "Zone 1: DMZ (Semi-Trusted)"
        LB[Load Balancer]
        WAF[WAF]
    end

    subgraph "Zone 2: Application (Trusted)"
        FE[Frontend]
        BE[Backend API]
        RADIUS[FreeRADIUS]
    end

    subgraph "Zone 3: Data (Highly Trusted)"
        DB[(PostgreSQL)]
        REDIS[(Redis)]
    end

    subgraph "Zone 4: Management (Restricted)"
        ADMIN[Admin Portal]
        SSH[SSH Bastion]
        ZABBIX[Zabbix]
    end

    INT -->|HTTPS 443| WAF
    WAF --> LB
    LB --> FE
    LB --> BE

    INT -->|RADIUS 1812/1813| RADIUS

    BE --> DB
    BE --> REDIS
    RADIUS --> DB

    ADMIN -.->|VPN Only| SSH
    SSH -.-> BE
    SSH -.-> DB
```

---

_Next: [03-BACKEND-STRUCTURE.md](./03-BACKEND-STRUCTURE.md) for detailed backend documentation_
