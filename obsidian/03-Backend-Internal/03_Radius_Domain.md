# Domain RADIUS (RADIUS Domain)

Domain inti untuk Authentication, Authorization, dan Accounting (AAA).

## Ikhtisar (Overview)

RADIUS adalah protokol standar industri untuk autentikasi jaringan. CNIAP mengimplementasikan RADIUS melalui FreeRADIUS dengan backend PostgreSQL.

## Model (Models)

### RadCheck (Authentication)
```python
class RadCheck(Base):
    id: int
    username: str               # User identifier
    attribute: str              # Cleartext-Password, NT-Password
    op: str                     # :=, ==, +=
    value: str                  # Actual password/hash
```

### RadReply (Authorization)
```python
class RadReply(Base):
    id: int
    username: str
    attribute: str              # Mikrotik-Rate-Limit, Session-Timeout
    op: str
    value: str                  # 10M/10M, 3600
```

### RadAcct (Accounting)
```python
class RadAcct(Base):
    radacctid: int
    acctsessionid: str          # Unique session ID
    username: str
    nasipaddress: str           # Router/AP IP
    acctstarttime: datetime
    acctstoptime: datetime
    acctinputoctets: int        # Download bytes
    acctoutputoctets: int       # Upload bytes
    acctterminatecause: str     # User-Request, Admin-Reset
```

### NAS (Network Access Server)
```python
class NAS(Base):
    id: UUID
    nasname: str                # IP or hostname
    shortname: str              # Display name
    type: str                   # mikrotik, cisco
    secret: str                 # Encrypted shared secret
    coa_port: int               # Default 3799
```

## Alur RADIUS (RADIUS Flow)

```mermaid
sequenceDiagram
    participant User
    participant AP as Access Point
    participant Radius as FreeRADIUS
    participant DB as PostgreSQL
    
    User->>AP: Connect to WiFi
    AP->>Radius: Access-Request (EAP)
    Radius->>DB: SELECT FROM radcheck WHERE username=?
    DB-->>Radius: User credentials
    Radius->>Radius: Verify password
    alt Password Valid
        Radius->>DB: SELECT FROM radreply WHERE username=?
        DB-->>Radius: Attributes (rate-limit, session-timeout)
        Radius-->>AP: Access-Accept + Attributes
        AP-->>User: Connected
    else Password Invalid
        Radius-->>AP: Access-Reject
        AP-->>User: Connection Denied
    end
```

## Endpoint API (API Endpoints)

| Metode | Path | Deskripsi |
|--------|------|-------------|
| GET | `/api/v1/radius/users` | List RADIUS users |
| POST | `/api/v1/radius/users` | Create RADIUS user |
| GET | `/api/v1/radius/nas` | List NAS devices |
| POST | `/api/v1/radius/nas` | Register NAS |
| GET | `/api/v1/radius/sessions` | Active sessions |
| POST | `/api/v1/radius/disconnect` | Kick user (CoA) |

## Integrasi dengan Go Engine (Integration with Go Engine)

Untuk operasi CoA (Disconnect/Session Update), FastAPI memanggil Go Engine via RabbitMQ:

```mermaid
sequenceDiagram
    participant Admin
    participant FastAPI
    participant RabbitMQ
    participant GoEngine
    participant NAS
    
    Admin->>FastAPI: POST /radius/disconnect {session_id}
    FastAPI->>RabbitMQ: Publish(coa.disconnect, payload)
    RabbitMQ->>GoEngine: Consume message
    GoEngine->>NAS: UDP Disconnect-Request
    NAS-->>GoEngine: Disconnect-ACK
    GoEngine->>RabbitMQ: Publish(coa.result, success)
```
