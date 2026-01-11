# 📡 RADIUS Module

## 1. Module Overview

| Aspect | Detail |
|--------|--------|
| **Purpose** | Handle RADIUS protocol for AAA (Authentication, Authorization, Accounting) |
| **Owner** | Network Team |
| **Technology** | FreeRADIUS 3.x |
| **Ports** | 1812 (Auth), 1813 (Acct), 3799 (CoA) |
| **Database Tables** | `radcheck`, `radreply`, `radusergroup`, `radgroupcheck`, `radgroupreply`, `radacct`, `nas` |

---

## 2. RADIUS Architecture

```mermaid
flowchart LR
    subgraph "Network Devices"
        NAS1[Mikrotik AP 1]
        NAS2[Mikrotik AP 2]
        SW[Enterprise Switch]
    end

    subgraph "RADIUS Server"
        FRD[FreeRADIUS<br/>:1812/:1813]
    end

    subgraph "Backend Integration"
        REDIS[(Redis<br/>MAC Cache)]
        DB[(PostgreSQL)]
    end

    NAS1 -->|Access-Request| FRD
    NAS2 -->|Access-Request| FRD
    SW -->|802.1X| FRD

    FRD --> REDIS
    FRD --> DB

    FRD -->|Access-Accept| NAS1
    FRD -->|Accounting-Response| NAS2
```

---

## 3. Data Flow

### 3.1 Authentication Flow

```mermaid
sequenceDiagram
    participant NAS
    participant FRD as FreeRADIUS
    participant Redis
    participant DB as PostgreSQL

    NAS->>FRD: Access-Request<br/>(User-Name, User-Password or MAC)

    alt MAC Authentication
        FRD->>Redis: GET mac_cache:{MAC}
        alt Cache HIT
            Redis-->>FRD: {username, group}
            FRD->>DB: SELECT radgroupreply WHERE groupname=?
            DB-->>FRD: Reply attributes
            FRD-->>NAS: Access-Accept + Attributes
        else Cache MISS
            Redis-->>FRD: NULL
            FRD-->>NAS: Access-Reject
            Note over NAS: Redirect to Portal
        end
    else Username/Password
        FRD->>DB: SELECT radcheck WHERE username=?
        DB-->>FRD: Password hash
        FRD->>FRD: Verify password
        alt Valid
            FRD->>DB: SELECT radusergroup, radgroupreply
            FRD-->>NAS: Access-Accept + Attributes
        else Invalid
            FRD-->>NAS: Access-Reject
        end
    end
```

### 3.2 Accounting Flow

```mermaid
sequenceDiagram
    participant NAS
    participant FRD as FreeRADIUS
    participant DB as PostgreSQL

    NAS->>FRD: Accounting-Request (Start)
    FRD->>DB: INSERT radacct (new session)
    FRD-->>NAS: Accounting-Response

    loop Every interim-interval
        NAS->>FRD: Accounting-Request (Interim-Update)
        FRD->>DB: UPDATE radacct SET bytes/packets
        FRD-->>NAS: Accounting-Response
    end

    NAS->>FRD: Accounting-Request (Stop)
    FRD->>DB: UPDATE radacct SET acctstoptime
    FRD-->>NAS: Accounting-Response
```

---

## 4. Database Schema

### 4.1 FreeRADIUS Standard Tables

```sql
-- radcheck: Per-user check attributes (authentication)
CREATE TABLE radcheck (
    id SERIAL PRIMARY KEY,
    username VARCHAR(64) NOT NULL,
    attribute VARCHAR(64) NOT NULL,
    op CHAR(2) DEFAULT ':=',
    value VARCHAR(253) NOT NULL
);
-- Example: Cleartext-Password, Simultaneous-Use

-- radreply: Per-user reply attributes
CREATE TABLE radreply (
    id SERIAL PRIMARY KEY,
    username VARCHAR(64) NOT NULL,
    attribute VARCHAR(64) NOT NULL,
    op CHAR(2) DEFAULT '=',
    value VARCHAR(253) NOT NULL
);
-- Example: Framed-IP-Address, Session-Timeout

-- radusergroup: User-to-group mapping
CREATE TABLE radusergroup (
    id SERIAL PRIMARY KEY,
    username VARCHAR(64) NOT NULL,
    groupname VARCHAR(64) NOT NULL,
    priority INTEGER DEFAULT 1
);
-- Multiple groups allowed, priority controls order

-- radgroupcheck: Group check attributes
CREATE TABLE radgroupcheck (
    id SERIAL PRIMARY KEY,
    groupname VARCHAR(64) NOT NULL,
    attribute VARCHAR(64) NOT NULL,
    op CHAR(2) DEFAULT ':=',
    value VARCHAR(253) NOT NULL
);

-- radgroupreply: Group reply attributes (POLICIES)
CREATE TABLE radgroupreply (
    id SERIAL PRIMARY KEY,
    groupname VARCHAR(64) NOT NULL,
    attribute VARCHAR(64) NOT NULL,
    op CHAR(2) DEFAULT '=',
    value VARCHAR(253) NOT NULL
);
-- Example: Mikrotik-Rate-Limit, VLAN, Session-Timeout
```

### 4.2 radacct (Accounting)

```sql
CREATE TABLE radacct (
    radacctid BIGSERIAL PRIMARY KEY,
    acctsessionid VARCHAR(64) NOT NULL,
    acctuniqueid VARCHAR(32) UNIQUE,
    username VARCHAR(64),
    realm VARCHAR(64),
    nasipaddress INET NOT NULL,
    nasportid VARCHAR(32),
    nasporttype VARCHAR(32),
    acctstarttime TIMESTAMPTZ,
    acctupdatetime TIMESTAMPTZ,
    acctstoptime TIMESTAMPTZ,
    acctinterval INTEGER,
    acctsessiontime INTEGER,
    acctauthentic VARCHAR(32),
    connectinfo_start VARCHAR(128),
    connectinfo_stop VARCHAR(128),
    acctinputoctets BIGINT DEFAULT 0,
    acctoutputoctets BIGINT DEFAULT 0,
    calledstationid VARCHAR(64),
    callingstationid VARCHAR(64),  -- MAC address
    acctterminatecause VARCHAR(32),
    servicetype VARCHAR(32),
    framedprotocol VARCHAR(32),
    framedipaddress INET,
    framedipv6address INET,
    framedipv6prefix VARCHAR(64),
    framedinterfaceid VARCHAR(64),
    delegatedipv6prefix VARCHAR(64)
);

CREATE INDEX radacct_username ON radacct(username);
CREATE INDEX radacct_nasipaddress ON radacct(nasipaddress);
CREATE INDEX radacct_starttime ON radacct(acctstarttime);
CREATE INDEX radacct_callingstation ON radacct(callingstationid);
```

### 4.3 nas (Network Access Server)

```sql
CREATE TABLE nas (
    id SERIAL PRIMARY KEY,
    nasname VARCHAR(128) NOT NULL,  -- IP or hostname
    shortname VARCHAR(32),
    type VARCHAR(30) DEFAULT 'other',  -- mikrotik, cisco, etc.
    ports INTEGER,
    secret VARCHAR(60) NOT NULL,  -- RADIUS shared secret
    server VARCHAR(64),
    community VARCHAR(50),
    description VARCHAR(200),

    -- Extended fields
    site_id INTEGER REFERENCES sites(id),
    location VARCHAR(100),
    model VARCHAR(50),
    firmware_version VARCHAR(30),
    is_active BOOLEAN DEFAULT TRUE
);

CREATE UNIQUE INDEX nas_nasname_idx ON nas(nasname);
```

---

## 5. Policy Groups

### 5.1 Example Group Configuration

```sql
-- Group: politala-mahasiswa (Students)
INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES
('politala-mahasiswa', 'Mikrotik-Rate-Limit', ':=', '20M/20M'),
('politala-mahasiswa', 'Session-Timeout', ':=', '28800'),  -- 8 hours
('politala-mahasiswa', 'Idle-Timeout', ':=', '1800'),      -- 30 min
('politala-mahasiswa', 'Tunnel-Type', ':=', 'VLAN'),
('politala-mahasiswa', 'Tunnel-Medium-Type', ':=', 'IEEE-802'),
('politala-mahasiswa', 'Tunnel-Private-Group-ID', ':=', '20');

-- Group: politala-dosen (Staff)
INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES
('politala-dosen', 'Mikrotik-Rate-Limit', ':=', '50M/50M'),
('politala-dosen', 'Session-Timeout', ':=', '43200'),      -- 12 hours
('politala-dosen', 'Tunnel-Private-Group-ID', ':=', '10');

-- Group: guest (Limited access)
INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES
('guest', 'Mikrotik-Rate-Limit', ':=', '5M/5M'),
('guest', 'Session-Timeout', ':=', '3600'),                -- 1 hour
('guest', 'Tunnel-Private-Group-ID', ':=', '30');
```

### 5.2 Mikrotik-Specific Attributes

| Attribute | Format | Example |
|-----------|--------|---------|
| `Mikrotik-Rate-Limit` | `rx/tx` or `rx/tx rx-burst/tx-burst` | `20M/20M 30M/30M` |
| `Mikrotik-Group` | Group name in Mikrotik | `student` |
| `Mikrotik-Address-List` | Firewall address list | `authenticated` |
| `Mikrotik-Recv-Limit` | Bytes limit (download) | `1073741824` (1GB) |
| `Mikrotik-Xmit-Limit` | Bytes limit (upload) | `1073741824` |

---

## 6. CoA (Change of Authorization)

### 6.1 CoA Flow

```mermaid
sequenceDiagram
    participant Admin
    participant API as FastAPI
    participant RMQ as RabbitMQ
    participant GO as Go Engine
    participant NAS

    Admin->>API: POST /radius/sessions/{id}/disconnect
    API->>RMQ: Publish CoA job
    API-->>Admin: {status: "pending"}

    GO->>RMQ: Consume job
    GO->>NAS: CoA Disconnect-Request (:3799)
    NAS-->>GO: CoA-ACK
    GO->>RMQ: Publish result

    API->>API: Update audit log
```

### 6.2 CoA Packet Types

| Type | Code | Purpose |
|------|------|---------|
| Disconnect-Request | 40 | Terminate session immediately |
| CoA-Request | 43 | Modify session attributes |
| Disconnect-ACK | 41 | Success response |
| Disconnect-NAK | 42 | Failure response |
| CoA-ACK | 44 | Success response |
| CoA-NAK | 45 | Failure response |

---

## 7. Monitoring & Troubleshooting

### 7.1 Useful Queries

```sql
-- Active sessions
SELECT username, nasipaddress, framedipaddress,
       acctstarttime, acctinputoctets + acctoutputoctets as total_bytes
FROM radacct
WHERE acctstoptime IS NULL
ORDER BY acctstarttime DESC;

-- Sessions by NAS
SELECT nasipaddress, COUNT(*) as sessions
FROM radacct
WHERE acctstoptime IS NULL
GROUP BY nasipaddress;

-- Top bandwidth users today
SELECT username,
       SUM(acctinputoctets + acctoutputoctets) as total_bytes
FROM radacct
WHERE acctstarttime >= CURRENT_DATE
GROUP BY username
ORDER BY total_bytes DESC
LIMIT 10;

-- Failed authentications (check syslog or auth logs)
```

### 7.2 Debug Commands

```bash
# Test RADIUS auth locally
radtest user password localhost 0 testing123

# Check FreeRADIUS debug mode
docker exec -it campus_nms_radius_dev radiusd -X

# View RADIUS logs
docker logs campus_nms_radius_dev --tail 100
```

---

_See also: [AUTH-MODULE.md](./AUTH-MODULE.md) for authentication integration_
