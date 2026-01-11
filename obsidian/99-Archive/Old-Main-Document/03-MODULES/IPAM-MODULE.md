# 📦 IPAM Module (IP Address Management)

## 1. Module Overview

| Aspect | Detail |
|--------|--------|
| **Purpose** | Manage VLANs, Subnets, and IP address allocation |
| **Owner** | Network Team |
| **Dependencies** | FastAPI, TimescaleDB |
| **Database Tables** | `vlans`, `subnets`, `ip_addresses`, `ip_allocations` |

---

## 2. Features

### 2.1 VLAN Management

| Feature | Status | Priority |
|---------|--------|----------|
| VLAN CRUD | ✅ Implemented | 🔴 HIGH |
| VLAN-Site mapping | ✅ Implemented | 🔴 HIGH |
| VLAN-RADIUS integration | ✅ Implemented | 🔴 HIGH |
| VLAN utilization stats | 🔴 TODO | 🟡 MEDIUM |

### 2.2 Subnet Management

| Feature | Status | Priority |
|---------|--------|----------|
| Subnet CRUD | ✅ Implemented | 🔴 HIGH |
| CIDR validation | ✅ Implemented | 🔴 HIGH |
| Subnet hierarchy (parent/child) | 🔴 TODO | 🟢 LOW |
| Subnet utilization | 🔴 TODO | 🟡 MEDIUM |

### 2.3 IP Address Management

| Feature | Status | Priority |
|---------|--------|----------|
| IP allocation tracking | 🔴 TODO | 🟡 MEDIUM |
| DHCP reservation sync | 📋 Future | 🟢 LOW |
| IP conflict detection | 📋 Future | 🟢 LOW |
| Static IP assignment | 🔴 TODO | 🟡 MEDIUM |

---

## 3. Database Schema

### 3.1 vlans

```sql
CREATE TABLE vlans (
    id SERIAL PRIMARY KEY,
    vlan_id INTEGER NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    site_id INTEGER REFERENCES sites(id),
    is_management BOOLEAN DEFAULT FALSE,
    is_native BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_vlans_site ON vlans(site_id);
CREATE INDEX idx_vlans_active ON vlans(is_active) WHERE is_active = TRUE;
```

### 3.2 subnets

```sql
CREATE TABLE subnets (
    id SERIAL PRIMARY KEY,
    cidr CIDR NOT NULL UNIQUE,
    vlan_id INTEGER REFERENCES vlans(id),
    gateway INET,
    dns_primary INET,
    dns_secondary INET,
    dhcp_enabled BOOLEAN DEFAULT TRUE,
    dhcp_start INET,
    dhcp_end INET,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_subnets_vlan ON subnets(vlan_id);
```

---

## 4. RADIUS Integration

### 4.1 Dynamic VLAN Assignment

RADIUS can assign VLANs dynamically via attributes:

```sql
-- In radgroupreply for group "staff"
INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES
('staff', 'Tunnel-Type', ':=', 'VLAN'),
('staff', 'Tunnel-Medium-Type', ':=', 'IEEE-802'),
('staff', 'Tunnel-Private-Group-ID', ':=', '10');  -- VLAN ID
```

### 4.2 VLAN Policy Flow

```mermaid
sequenceDiagram
    participant USER as User
    participant NAS as Access Point
    participant RADIUS as FreeRADIUS
    participant DB as Database

    USER->>NAS: Connect to WiFi
    NAS->>RADIUS: Access-Request
    RADIUS->>DB: Query user group
    DB-->>RADIUS: group = "staff"
    RADIUS->>DB: Query radgroupreply
    DB-->>RADIUS: VLAN-ID = 10
    RADIUS-->>NAS: Access-Accept + VLAN attrs
    NAS->>USER: Assigned to VLAN 10
```

---

## 5. API Endpoints

```http
# VLANs
GET    /api/v1/ipam/vlans
POST   /api/v1/ipam/vlans
GET    /api/v1/ipam/vlans/{id}
PUT    /api/v1/ipam/vlans/{id}
DELETE /api/v1/ipam/vlans/{id}
GET    /api/v1/ipam/vlans/{id}/utilization

# Subnets
GET    /api/v1/ipam/subnets
POST   /api/v1/ipam/subnets
GET    /api/v1/ipam/subnets/{id}
PUT    /api/v1/ipam/subnets/{id}
DELETE /api/v1/ipam/subnets/{id}
GET    /api/v1/ipam/subnets/{id}/available-ips
```

---

_See also: [RADIUS-MODULE.md](./RADIUS-MODULE.md) for VLAN-RADIUS integration_
