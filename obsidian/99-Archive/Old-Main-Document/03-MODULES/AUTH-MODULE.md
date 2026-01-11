# 🔐 Authentication Module

## 1. Module Overview

| Aspect | Detail |
|--------|--------|
| **Purpose** | Handle all user authentication methods |
| **Owner** | Backend Team + Network Team |
| **Dependencies** | FastAPI, FreeRADIUS, Redis, Google OAuth |
| **Database Tables** | `user_oauth_identities`, `access_devices`, `auth_events`, `radcheck`, `radusergroup` |

---

## 2. Authentication Methods

### 2.1 Supported Methods

| Method | Target Users | Flow |
|--------|-------------|------|
| **Google OAuth** | Students/Staff with @institution email | Portal → Google → FastAPI → RADIUS |
| **Voucher Code** | Guests, temporary access | Portal → FastAPI → RADIUS |
| **MAC Auto-login** | Returning users (cached) | NAS → RADIUS → Redis |
| **802.1X** | Enterprise devices | Device → NAS → RADIUS → LDAP |
| **Admin Login** | NOC/Admin staff | Frontend → FastAPI (JWT) |

### 2.2 Method Selection Flowchart

```mermaid
flowchart TD
    CONNECT[Device Connects] --> RADIUS_REQ[NAS sends RADIUS Request]
    RADIUS_REQ --> MAC_CHECK{MAC in Redis?}

    MAC_CHECK -->|YES| AUTO_LOGIN[MAC Auto-login]
    AUTO_LOGIN --> ACCEPT[Access-Accept]

    MAC_CHECK -->|NO| REJECT[Access-Reject]
    REJECT --> REDIRECT[Redirect to Portal]

    REDIRECT --> PORTAL[Captive Portal]
    PORTAL --> METHOD{User Choice?}

    METHOD -->|Google| OAUTH[Google OAuth Flow]
    METHOD -->|Voucher| VOUCHER[Voucher Validation]
    METHOD -->|802.1X| EAP[EAP-TLS/PEAP]

    OAUTH --> CREATE_SESSION[Create Session]
    VOUCHER --> CREATE_SESSION
    EAP --> CREATE_SESSION

    CREATE_SESSION --> CACHE_MAC[Cache MAC in Redis]
    CACHE_MAC --> REAUTH[Trigger Re-auth]
    REAUTH --> ACCEPT
```

---

## 3. Google OAuth Flow (Primary)

### 3.1 Sequence Diagram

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
        Note over U,DB: Phase 1: Initial Connection
        U->>NAS: Connect to WiFi
        NAS->>FRD: Access-Request (MAC)
        FRD->>R: GET mac_cache:{MAC}
        R-->>FRD: NULL (miss)
        FRD-->>NAS: Access-Reject
        NAS->>U: HTTP Redirect → Portal
    end

    rect rgb(230, 255, 230)
        Note over U,DB: Phase 2: OAuth Authentication
        U->>P: Open portal
        P-->>U: Login page
        U->>G: Click "Login with Google"
        G-->>U: Consent screen
        U->>G: Approve
        G-->>P: Authorization code
        P->>G: Exchange for tokens
        G-->>P: ID Token + Access Token
    end

    rect rgb(230, 230, 255)
        Note over U,DB: Phase 3: Session Creation
        P->>API: POST /hotspot/login
        API->>API: Validate ID Token
        API->>API: Extract email, resolve policy
        API->>DB: UPSERT user_oauth_identities
        API->>DB: INSERT radusergroup
        API->>R: SET mac_cache:{MAC} TTL=7d
        API->>DB: INSERT auth_events
        API-->>P: {success: true}
    end

    rect rgb(255, 245, 230)
        Note over U,DB: Phase 4: Network Access
        P->>NAS: Trigger re-auth
        NAS->>FRD: Access-Request (MAC)
        FRD->>R: GET mac_cache:{MAC}
        R-->>FRD: {username, group}
        FRD->>DB: SELECT radgroupreply
        FRD-->>NAS: Access-Accept + Attributes
        NAS-->>U: ✅ Internet Access
    end
```

### 3.2 API Endpoint

```http
POST /api/v1/hotspot/login
Content-Type: application/json

{
  "id_token": "eyJhbGciOiJSUzI1NiIs...",
  "mac_address": "AA:BB:CC:DD:EE:FF",
  "nas_ip": "192.168.1.1",
  "nas_port_id": "ether1"
}
```

**Response:**
```json
{
  "success": true,
  "username": "user@mhs.politala.ac.id",
  "assigned_group": "politala-mahasiswa",
  "session_ttl": 604800,
  "attributes": {
    "Mikrotik-Rate-Limit": "20M/20M",
    "VLAN-Id": 20
  }
}
```

---

## 4. MAC Auto-login (Returning Users)

### 4.1 Flow

```mermaid
sequenceDiagram
    participant U as User Device
    participant NAS as Mikrotik
    participant FRD as FreeRADIUS
    participant R as Redis

    U->>NAS: Connect to WiFi
    NAS->>FRD: Access-Request (MAC)
    FRD->>R: GET mac_cache:{MAC}
    R-->>FRD: {username, group, expires}

    Note over FRD: Cache HIT!

    FRD-->>NAS: Access-Accept + Attributes
    NAS-->>U: ✅ Internet (< 500ms)

    FRD->>R: EXPIRE mac_cache:{MAC} (refresh TTL)
```

### 4.2 Redis Cache Structure

```
Key: mac_cache:AA:BB:CC:DD:EE:FF
TTL: 7 days (configurable)
Value: {
  "username": "user@mhs.politala.ac.id",
  "group": "politala-mahasiswa",
  "created_at": "2025-01-01T00:00:00Z",
  "oauth_provider": "google",
  "last_seen": "2025-01-07T12:00:00Z"
}
```

---

## 5. Voucher Authentication

### 5.1 Flow

```mermaid
sequenceDiagram
    participant U as User
    participant P as Portal
    participant API as FastAPI
    participant DB as Database
    participant R as Redis

    U->>P: Enter voucher code
    P->>API: POST /hotspot/voucher
    API->>DB: SELECT * FROM vouchers WHERE code=?

    alt Voucher Valid
        DB-->>API: voucher (unused, not expired)
        API->>DB: UPDATE vouchers SET status='used'
        API->>DB: INSERT radusergroup
        API->>R: SET mac_cache:{MAC}
        API-->>P: {success: true}
    else Voucher Invalid
        API-->>P: {error: "Invalid or expired voucher"}
    end
```

### 5.2 API Endpoint

```http
POST /api/v1/hotspot/voucher
Content-Type: application/json

{
  "voucher_code": "ABC123XYZ",
  "mac_address": "AA:BB:CC:DD:EE:FF",
  "nas_ip": "192.168.1.1"
}
```

---

## 6. Database Schema

### 6.1 user_oauth_identities

```sql
CREATE TABLE user_oauth_identities (
    id SERIAL PRIMARY KEY,
    provider VARCHAR(50) NOT NULL,  -- 'google', 'microsoft'
    subject VARCHAR(255) NOT NULL,  -- Provider's user ID
    email VARCHAR(255) NOT NULL UNIQUE,
    username VARCHAR(100) GENERATED AS (split_part(email, '@', 1)),
    full_name VARCHAR(255),
    profile_picture_url TEXT,
    first_login_at TIMESTAMPTZ DEFAULT NOW(),
    last_login_at TIMESTAMPTZ DEFAULT NOW(),
    login_count INTEGER DEFAULT 1,
    risk_score INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,

    UNIQUE(provider, subject)
);
```

### 6.2 access_devices

```sql
CREATE TABLE access_devices (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES user_oauth_identities(id),
    mac_address VARCHAR(17) NOT NULL,
    device_name VARCHAR(100),
    device_type VARCHAR(50),  -- 'phone', 'laptop', 'tablet'
    first_seen_at TIMESTAMPTZ DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ DEFAULT NOW(),
    is_trusted BOOLEAN DEFAULT FALSE,
    is_blocked BOOLEAN DEFAULT FALSE,
    block_reason TEXT,

    UNIQUE(user_id, mac_address)
);
```

### 6.3 auth_events

```sql
CREATE TABLE auth_events (
    id BIGSERIAL PRIMARY KEY,
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    event_type VARCHAR(50) NOT NULL,  -- 'login', 'logout', 'failed', 'blocked'
    username VARCHAR(255),
    ip_address INET,
    device_mac VARCHAR(17),
    nas_ip INET,
    auth_method VARCHAR(50),  -- 'oauth', 'voucher', 'mac', '802.1x'
    result VARCHAR(20),  -- 'success', 'failed', 'blocked'
    failure_reason TEXT,
    risk_score INTEGER,
    user_agent TEXT
);

-- Hypertable for time-series (if using TimescaleDB)
SELECT create_hypertable('auth_events', 'timestamp');
```

---

## 7. Security Considerations

### 7.1 Token Validation

```python
# Always validate Google ID token server-side
async def validate_google_token(id_token: str) -> dict:
    """Validate Google ID token and extract claims."""
    try:
        idinfo = id_token.verify_oauth2_token(
            id_token,
            requests.Request(),
            GOOGLE_CLIENT_ID
        )

        # Verify issuer
        if idinfo['iss'] not in ['accounts.google.com', 'https://accounts.google.com']:
            raise ValueError('Invalid issuer')

        # Verify email domain for institutional users
        email = idinfo['email']
        if not email.endswith('@mhs.politala.ac.id') and not email.endswith('@politala.ac.id'):
            raise ValueError('Email domain not allowed')

        return idinfo
    except ValueError as e:
        raise AuthenticationError(str(e))
```

### 7.2 Rate Limiting

| Endpoint | Limit | Window |
|----------|-------|--------|
| `/hotspot/login` | 10 | per minute per IP |
| `/hotspot/voucher` | 5 | per minute per IP |
| Failed attempts | 3 | then 5-min lockout |

---

_See also: [RADIUS-MODULE.md](./RADIUS-MODULE.md) for RADIUS integration details_
