# 📡 Hotspot Platform - Complete Specification

> **Principle**: RADIUS owns groups/profiles. Hotspot handles **policy routing, security, UX, and performance**.

---

## 1. System Context Diagram

```mermaid
flowchart TB
    subgraph "External Systems"
        GOOGLE[Google OAuth]
        NAS[Mikrotik/Ruijie NAS]
    end

    subgraph "CNIAP Hotspot Platform"
        PORTAL[Captive Portal<br/>Static HTML/JS]
        API[Hotspot API<br/>FastAPI Endpoints]
        CACHE[(Redis<br/>MAC Cache)]
    end

    subgraph "RADIUS Stack"
        FRD[FreeRADIUS]
        RADIUS_DB[(radusergroup<br/>radgroupreply)]
    end

    USER[👤 End User]

    USER -->|1. Connect WiFi| NAS
    NAS -->|2. Access-Request| FRD
    FRD -->|3. Check| CACHE
    CACHE -->|Miss| FRD
    FRD -->|4. Reject| NAS
    NAS -->|5. Redirect| PORTAL
    USER -->|6. OAuth| GOOGLE
    GOOGLE -->|7. Token| PORTAL
    PORTAL -->|8. Validate| API
    API -->|9. Cache MAC| CACHE
    API -->|10. Assign Group| RADIUS_DB
    NAS -->|11. Re-auth| FRD
    FRD -->|12. Accept| NAS

    style PORTAL fill:#4CAF50,color:#fff
    style API fill:#2196F3,color:#fff
    style CACHE fill:#FF9800,color:#fff
```

---

## 2. Component Responsibilities

### 2.1 What Each Component Does

```mermaid
flowchart LR
    subgraph "Hotspot Platform (CNIAP)"
        direction TB
        A1[Policy Engine<br/>email → group mapping]
        A2[OAuth Gateway<br/>Google token validation]
        A3[MAC Cache<br/>Redis auto-login]
        A4[Security Layer<br/>Risk scoring]
        A5[UX Layer<br/>Portal, self-service]
    end

    subgraph "FreeRADIUS (AAA)"
        direction TB
        B1[radgroupcheck<br/>Simultaneous-Use]
        B2[radgroupreply<br/>Rate-Limit, VLAN]
        B3[radacct<br/>Sessions]
        B4[Protocol<br/>Auth, Acct, CoA]
    end

    A1 -->|Writes to| RADIUS_DB[(radusergroup)]
    RADIUS_DB --> B2
```

### 2.2 Responsibility Matrix (No Overlap)

| Responsibility               | Owner            | Storage              | API                 |
| ---------------------------- | ---------------- | -------------------- | ------------------- |
| **Email → Group Policy**     | Hotspot          | Config file          | -                   |
| **OAuth Token Validation**   | Hotspot          | Memory (Google keys) | POST /hotspot/login |
| **MAC → Username Cache**     | Hotspot          | Redis                | -                   |
| **Risk Scoring**             | Hotspot          | In-memory calc       | -                   |
| **Username → Group Mapping** | Hotspot → RADIUS | radusergroup table   | -                   |
| **Group → Bandwidth**        | RADIUS           | radgroupreply        | -                   |
| **Group → VLAN**             | RADIUS           | radgroupreply        | -                   |
| **Group → Session Timeout**  | RADIUS           | radgroupreply        | -                   |
| **Session Accounting**       | RADIUS           | radacct              | -                   |

---

## 3. Use Cases

```mermaid
flowchart TB
    subgraph "End User"
        U[👤 User]
    end

    subgraph "User Use Cases"
        UC1((Login via Google))
        UC2((Auto-login via MAC))
        UC3((View Session Status))
        UC4((Manage My Devices))
        UC5((Disconnect Session))
        UC6((View Usage))
    end

    subgraph "Admin"
        A[👤 NOC Admin]
    end

    subgraph "Admin Use Cases"
        UC7((View All Sessions))
        UC8((Bulk Disconnect))
        UC9((Block Device))
        UC10((Configure Policies))
        UC11((View Security Events))
    end

    subgraph "System"
        S[⚙️ System]
    end

    subgraph "System Use Cases"
        UC12((Cleanup Expired Cache))
        UC13((Calculate Risk Score))
        UC14((Generate Reports))
    end

    U --> UC1
    U --> UC2
    U --> UC3
    U --> UC4
    U --> UC5
    U --> UC6

    A --> UC7
    A --> UC8
    A --> UC9
    A --> UC10
    A --> UC11

    S --> UC12
    S --> UC13
    S --> UC14
```

---

## 4. Authentication Flows

### 4.1 Flow Selection Logic

```mermaid
flowchart TD
    START[User connects to WiFi] --> RADIUS_REQ[NAS sends Access-Request]
    RADIUS_REQ --> CACHE_CHECK{Redis Cache<br/>mac_cache exists?}

    CACHE_CHECK -->|HIT| LOAD_GROUP[Load cached username]
    LOAD_GROUP --> RADIUS_ACCEPT[Access-Accept with group attrs]
    RADIUS_ACCEPT --> INTERNET[✅ Internet Access]

    CACHE_CHECK -->|MISS| RADIUS_REJECT[Access-Reject]
    RADIUS_REJECT --> PORTAL_REDIRECT[Redirect to Portal]
    PORTAL_REDIRECT --> AUTH_METHOD{Select Auth Method}

    AUTH_METHOD -->|Google| OAUTH_FLOW[OAuth Flow]
    AUTH_METHOD -->|Voucher| VOUCHER_FLOW[Voucher Flow]
    AUTH_METHOD -->|Local| LOCAL_FLOW[Username/Password]

    OAUTH_FLOW --> VALIDATE[Validate Token]
    VOUCHER_FLOW --> VALIDATE
    LOCAL_FLOW --> VALIDATE

    VALIDATE -->|Valid| RESOLVE_POLICY[Resolve email → group]
    VALIDATE -->|Invalid| ERROR[Show Error]
    ERROR --> PORTAL_REDIRECT

    RESOLVE_POLICY --> CACHE_SET[Set Redis mac_cache]
    CACHE_SET --> ASSIGN_GROUP[Insert radusergroup]
    ASSIGN_GROUP --> TRIGGER_REAUTH[Trigger NAS re-auth]
    TRIGGER_REAUTH --> RADIUS_REQ

    style INTERNET fill:#4CAF50,color:#fff
    style ERROR fill:#f44336,color:#fff
```

### 4.2 Google OAuth Detailed Flow

```mermaid
sequenceDiagram
    autonumber
    participant U as User Browser
    participant P as Portal (Static)
    participant G as Google OAuth
    participant API as Hotspot API
    participant R as Redis
    participant DB as PostgreSQL

    rect rgb(240, 240, 240)
        Note over U,DB: Step 1: Portal Load (< 500ms)
        U->>P: GET /portal?mac=AA:BB&nas=192.168.1.1
        P-->>U: Static HTML + JS (CDN cached)
    end

    rect rgb(230, 255, 230)
        Note over U,DB: Step 2: OAuth Flow
        U->>G: Click "Login with Google"
        Note right of G: Redirect to accounts.google.com
        G-->>U: Google consent screen
        U->>G: Approve access
        G-->>P: Redirect with code
        P->>G: Exchange code for tokens
        G-->>P: {id_token, access_token}
    end

    rect rgb(230, 230, 255)
        Note over U,DB: Step 3: Token Validation (< 100ms)
        P->>API: POST /api/v1/hotspot/login
        Note right of API: Body: {id_token, mac, nas_ip, ssid}

        API->>API: Decode JWT (cached Google keys)
        API->>API: Verify exp, aud, iss
        API->>API: Extract email, hd
    end

    rect rgb(255, 245, 230)
        Note over U,DB: Step 4: Policy Resolution (in-memory)
        API->>API: resolve_policy(email, hd)
        Note right of API: "user@mhs.politala.ac.id" → "politala-mahasiswa"
    end

    rect rgb(230, 255, 230)
        Note over U,DB: Step 5: State Updates
        API->>R: SET mac_cache:AA:BB {username, group} EX 604800
        API->>DB: INSERT radusergroup ON CONFLICT DO NOTHING
        API->>DB: INSERT auth_event (security log)
    end

    API-->>P: {success: true, username, group}
    P->>U: Show success, trigger re-auth
```

### 4.3 MAC Auto-Login Flow (< 500ms)

```mermaid
sequenceDiagram
    autonumber
    participant U as User Device
    participant NAS as Mikrotik
    participant FRD as FreeRADIUS
    participant R as Redis
    participant DB as PostgreSQL

    Note over U,DB: Total time: < 500ms

    U->>NAS: Connect to WiFi (SSID: POLITALA)
    activate NAS
    NAS->>FRD: Access-Request {Calling-Station-Id: AA:BB:CC}
    activate FRD

    FRD->>R: GET mac_cache:AA:BB:CC
    activate R
    R-->>FRD: {"username":"u@mhs.politala.ac.id","group":"politala-mahasiswa"}
    deactivate R
    Note right of FRD: Cache HIT! (< 5ms)

    FRD->>DB: SELECT * FROM radgroupreply WHERE groupname='politala-mahasiswa'
    activate DB
    DB-->>FRD: Mikrotik-Rate-Limit=20M, VLAN=20, Session-Timeout=14400
    deactivate DB

    FRD-->>NAS: Access-Accept + Attributes
    deactivate FRD
    NAS-->>U: ✅ Internet Access
    deactivate NAS

    Note over U,DB: Accounting
    NAS->>FRD: Accounting-Request (Start)
    FRD->>DB: INSERT INTO radacct
```

---

## 5. Policy Engine

### 5.1 Email Domain Policy Configuration

```python
# File: backend/app/core/hotspot_config.py

from pydantic import BaseSettings

class HotspotPolicyConfig(BaseSettings):
    """
    Policy configuration for email domain → RADIUS group mapping.

    NOTE: This is the ONLY place where domain→group mapping is defined.
          RADIUS owns the group definition (radgroupreply).
    """

    policies: dict = {
        # ========== Campus Domains ==========
        "politala.ac.id": {
            "radius_group": "politala-staff",
            "user_type": "staff",
            "mac_cache_ttl_days": 30,
            "trust_level": "high",
            "max_devices": 5,
        },
        "mhs.politala.ac.id": {
            "radius_group": "politala-mahasiswa",
            "user_type": "mahasiswa",
            "mac_cache_ttl_days": 7,
            "trust_level": "standard",
            "max_devices": 3,
        },

        # ========== Special Domains (if any) ==========
        "lab.politala.ac.id": {
            "radius_group": "politala-lab",
            "user_type": "lab",
            "mac_cache_ttl_days": 14,
            "trust_level": "standard",
            "max_devices": 10,
        },

        # ========== Fallback (External) ==========
        "*": {
            "radius_group": "external-guest",
            "user_type": "guest",
            "mac_cache_ttl_days": 1,
            "trust_level": "low",
            "max_devices": 2,
        },
    }

    def resolve(self, email: str, hd: str | None) -> dict:
        """
        Resolve email to policy.

        Priority:
        1. Hosted domain (hd) from Google OAuth
        2. Email domain extraction
        3. Fallback to "*"
        """
        # Try hosted domain first
        if hd and hd in self.policies:
            return self.policies[hd]

        # Try email domain
        domain = email.split("@")[-1] if "@" in email else "*"
        if domain in self.policies:
            return self.policies[domain]

        # Fallback
        return self.policies["*"]
```

### 5.2 Policy Resolution Flow

```mermaid
flowchart TD
    INPUT[Email: user@mhs.politala.ac.id<br/>HD: mhs.politala.ac.id] --> CHECK_HD{HD in policies?}

    CHECK_HD -->|Yes| USE_HD[Use HD policy]
    CHECK_HD -->|No| EXTRACT_DOMAIN[Extract domain from email]

    EXTRACT_DOMAIN --> CHECK_DOMAIN{Domain in policies?}
    CHECK_DOMAIN -->|Yes| USE_DOMAIN[Use domain policy]
    CHECK_DOMAIN -->|No| USE_FALLBACK[Use '*' fallback]

    USE_HD --> OUTPUT
    USE_DOMAIN --> OUTPUT
    USE_FALLBACK --> OUTPUT

    OUTPUT[Policy Result:<br/>group: politala-mahasiswa<br/>cache_ttl: 7 days<br/>max_devices: 3]
```

---

## 6. Database Schema (Minimal - No Redundancy)

### 6.1 Entity Relationship Diagram

```mermaid
erDiagram
    %% ====== HOTSPOT TABLES (Minimal) ======

    user_oauth_identities ||--o{ access_devices : "owns"
    user_oauth_identities ||--o{ auth_events : "triggers"

    user_oauth_identities {
        int id PK "Auto-increment"
        string provider "google, microsoft"
        string subject UK "OAuth sub claim"
        string email UK "User email"
        string username "Same as email for RADIUS"
        datetime last_login_at "Last successful login"
        int risk_score "0-100"
        bool is_active "Can login"
        datetime created_at
    }

    access_devices {
        int id PK
        string username FK "Links to OAuth identity"
        string mac_address UK "AA:BB:CC:DD:EE:FF"
        string device_name "User's nickname"
        string device_type "phone, laptop, tablet"
        bool is_trusted "High trust level"
        bool is_blocked "Banned device"
        datetime first_seen_at
        datetime last_seen_at
    }

    auth_events {
        int id PK
        string username "May be null for failed attempts"
        string event_type "login_success, login_failed, logout"
        string provider "google, mac, voucher"
        string ip_address "Client IP"
        string device_mac "Device MAC"
        int risk_score "Score at event time"
        json risk_factors "Breakdown"
        datetime timestamp
    }

    %% ====== RADIUS TABLES (Owned by FreeRADIUS) ======

    radusergroup {
        int id PK
        string username "From OAuth email"
        string groupname FK "Links to group"
        int priority "Lower = higher priority"
    }

    radgroupreply ||--o{ radusergroup : "defines attrs for"

    radgroupreply {
        int id PK
        string groupname UK "politala-staff etc"
        string attribute "Mikrotik-Rate-Limit etc"
        string op "= := etc"
        string value "50M/50M etc"
    }

    radgroupcheck {
        int id PK
        string groupname
        string attribute "Simultaneous-Use etc"
        string op
        string value
    }

    %% NOTE: No session table needed - use radacct
```

### 6.2 Table Details

#### Table: `user_oauth_identities`

```sql
CREATE TABLE user_oauth_identities (
    id SERIAL PRIMARY KEY,
    provider VARCHAR(32) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    username VARCHAR(64) NOT NULL,
    last_login_at TIMESTAMP WITH TIME ZONE,
    risk_score INTEGER DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    UNIQUE (provider, subject),
    UNIQUE (email)
);

CREATE INDEX idx_oauth_username ON user_oauth_identities(username);
CREATE INDEX idx_oauth_email ON user_oauth_identities(email);
```

#### Table: `access_devices`

```sql
CREATE TABLE access_devices (
    id SERIAL PRIMARY KEY,
    username VARCHAR(64) NOT NULL,
    mac_address VARCHAR(17) NOT NULL,
    device_name VARCHAR(64),
    device_type VARCHAR(32),
    is_trusted BOOLEAN DEFAULT FALSE,
    is_blocked BOOLEAN DEFAULT FALSE,
    first_seen_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_seen_at TIMESTAMP WITH TIME ZONE,

    UNIQUE (username, mac_address)
);

CREATE INDEX idx_device_mac ON access_devices(mac_address);
CREATE INDEX idx_device_username ON access_devices(username);
```

#### Table: `auth_events` (TimescaleDB Hypertable)

```sql
CREATE TABLE auth_events (
    id SERIAL,
    username VARCHAR(64),
    event_type VARCHAR(32) NOT NULL,
    provider VARCHAR(32),
    ip_address VARCHAR(45) NOT NULL,
    device_mac VARCHAR(17),
    risk_score INTEGER DEFAULT 0,
    risk_factors JSONB DEFAULT '{}',
    timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Convert to hypertable for time-series
SELECT create_hypertable('auth_events', 'timestamp');

-- Retention policy: 90 days
SELECT add_retention_policy('auth_events', INTERVAL '90 days');
```

---

## 7. Redis Cache Schema

### 7.1 MAC Cache Structure

```
Key Pattern: mac_cache:{canonical_mac}
Example: mac_cache:AA:BB:CC:DD:EE:FF

Value (JSON):
{
    "username": "user@mhs.politala.ac.id",
    "radius_group": "politala-mahasiswa",
    "trust_level": "standard",
    "created_at": "2025-12-11T10:00:00Z"
}

TTL: Based on policy (1-30 days)
```

### 7.2 Rate Limit Keys

```
Key Pattern: rate:{type}:{identifier}
Examples:
  rate:oauth:192.168.1.100       → Count of OAuth attempts from IP
  rate:portal:AA:BB:CC:DD:EE:FF  → Count of portal loads from MAC
  rate:api:user@politala.ac.id   → Count of API calls from user

Value: Integer (count)
TTL: 60 seconds (rolling window)
```

### 7.3 Session Token Keys

```
Key Pattern: session:{jwt_id}
Value: "valid" or "revoked"
TTL: JWT expiration time
```

---

## 8. API Endpoints

### 8.1 Endpoint Summary

| Method | Endpoint                       | Purpose                | Auth Required  |
| ------ | ------------------------------ | ---------------------- | -------------- |
| POST   | `/api/v1/hotspot/login`        | OAuth login callback   | No             |
| GET    | `/api/v1/hotspot/status`       | Get session status     | No (MAC based) |
| POST   | `/api/v1/hotspot/logout`       | Logout and clear cache | No (MAC based) |
| GET    | `/api/v1/hotspot/devices`      | List user's devices    | JWT            |
| POST   | `/api/v1/hotspot/devices`      | Register device        | JWT            |
| DELETE | `/api/v1/hotspot/devices/{id}` | Remove device          | JWT            |

### 8.2 POST /api/v1/hotspot/login

```python
# Request
{
    "id_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
    "mac_address": "AA:BB:CC:DD:EE:FF",
    "nas_ip": "192.168.1.1",
    "ssid": "POLITALA-WiFi"
}

# Response (Success)
{
    "success": true,
    "username": "user@mhs.politala.ac.id",
    "profile": "politala-mahasiswa",    # For display only
    "cache_expires": "2025-12-18T10:00:00Z",
    "device_count": 2,                   # Current registered devices
    "max_devices": 3                     # Policy limit
}

# Response (Error)
{
    "success": false,
    "error": "invalid_token",
    "message": "ID token has expired"
}
```

### 8.3 GET /api/v1/hotspot/status

```python
# Request
GET /api/v1/hotspot/status?mac=AA:BB:CC:DD:EE:FF

# Response (Authenticated)
{
    "authenticated": true,
    "username": "user@mhs.politala.ac.id",
    "profile": "politala-mahasiswa",
    "expires_at": "2025-12-18T10:00:00Z",
    "active_session": {
        "session_id": "abc123",
        "started_at": "2025-12-11T08:30:00Z",
        "duration_seconds": 3600,
        "bytes_in": 524288000,
        "bytes_out": 1073741824,
        "framed_ip": "10.20.1.50"
    }
}

# Response (Not Authenticated)
{
    "authenticated": false,
    "redirect_url": "/portal"
}
```

---

## 9. Security Layer

### 9.1 Risk Scoring Model

```mermaid
flowchart TD
    subgraph "Risk Factors"
        F1[New Country +40]
        F2[Many New Devices +20]
        F3[Failed Attempts +15]
        F4[Random MAC on Secure SSID +10]
        F5[Unusual Time +10]
        F6[Impossible Travel +50]
    end

    subgraph "Calculation"
        CALC[Sum all applicable factors]
        CALC --> CAP[Cap at 100]
    end

    subgraph "Actions"
        CAP --> CHECK{Score level?}
        CHECK -->|0-49| ALLOW[✅ Allow]
        CHECK -->|50-69| LOG[⚠️ Log Alert]
        CHECK -->|70-89| RESTRICT[🔶 Require Re-auth]
        CHECK -->|90-100| BLOCK[🔴 Block + Review]
    end

    F1 --> CALC
    F2 --> CALC
    F3 --> CALC
    F4 --> CALC
    F5 --> CALC
    F6 --> CALC
```

### 9.2 Rate Limiting

```python
RATE_LIMITS = {
    "oauth_login": {"limit": 10, "window": 60, "key": "mac"},
    "portal_page": {"limit": 30, "window": 60, "key": "ip"},
    "status_check": {"limit": 60, "window": 60, "key": "mac"},
    "device_api": {"limit": 30, "window": 60, "key": "user"},
}
```

### 9.3 Security Headers

```python
PORTAL_HEADERS = {
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "X-XSS-Protection": "1; mode=block",
    "Content-Security-Policy":
        "default-src 'self'; "
        "script-src 'self' https://accounts.google.com; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: https:; "
        "connect-src 'self' https://accounts.google.com",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Referrer-Policy": "strict-origin-when-cross-origin",
}
```

---

## 10. Performance Targets

```mermaid
flowchart LR
    subgraph "User Experience"
        A1[Portal Load<br/>< 500ms]
        A2[OAuth Redirect<br/>< 1s]
        A3[Total Login<br/>< 2s]
        A4[MAC Auto-login<br/>< 500ms]
    end

    subgraph "API Performance"
        B1[/hotspot/login<br/>< 100ms]
        B2[/hotspot/status<br/>< 50ms]
        B3[Redis GET<br/>< 5ms]
    end

    subgraph "System"
        C1[DB Queries<br/>Reduced to 1]
        C2[Cache Hit Rate<br/>> 90%]
        C3[Error Rate<br/>< 0.1%]
    end
```

---

## 11. Integration Summary

```mermaid
flowchart TB
    subgraph "Hotspot Platform Outputs"
        O1[MAC Cache Entry<br/>Redis]
        O2[User Group Mapping<br/>radusergroup table]
        O3[Auth Event Log<br/>auth_events table]
    end

    subgraph "RADIUS Reads"
        R1[MAC → Username<br/>from Redis]
        R2[Username → Group<br/>from radusergroup]
        R3[Group → Attrs<br/>from radgroupreply]
    end

    O1 --> R1
    O2 --> R2
    R2 --> R3

    subgraph "RADIUS Outputs"
        R4[Access-Accept<br/>with attributes]
        R5[Accounting<br/>radacct table]
    end

    R3 --> R4
    R4 --> R5
```

---

_This specification ensures complete clarity on roles, flows, and data ownership between Hotspot and RADIUS._
