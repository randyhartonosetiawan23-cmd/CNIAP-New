# Fitur: IPAM (IP Address Management)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Modul Backend**: `app/domains/ipam/`  
> **Modul Frontend**: `src/features/ipam/`

---

## 1. Overview

### 1.1 Tujuan Bisnis
IPAM (IP Address Management) menyediakan sistem terpusat untuk mengelola alamat IP dan subnet dalam infrastruktur jaringan kampus:
- **Subnet Planning**: Perencanaan dan alokasi subnet
- **IP Allocation**: Pelacakan penggunaan IP address
- **DHCP Integration**: Sinkronisasi dengan DHCP server
- **Audit Trail**: Riwayat perubahan IP

### 1.2 Kapabilitas Utama
- ✅ Hierarchical subnet management (supernet → subnet → IP)
- ✅ Automatic IP allocation dengan conflict detection
- ✅ VLAN to subnet mapping
- ✅ DNS integration (forward & reverse zones)
- ✅ DHCP scope management
- ✅ IP reservation & exclusion
- ✅ Utilization reporting & alerting
- ✅ IPv4 dan IPv6 support

---

## 2. Arsitektur

### 2.1 Diagram Komponen
```
┌─────────────────────────────────────────────────────────────┐
│                      IPAM DOMAIN                             │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────┐    ┌──────────────┐    ┌───────────────┐  │
│  │  Subnet API  │    │   IP API     │    │   DHCP API    │  │
│  │ /api/subnets │    │  /api/ips    │    │  /api/dhcp    │  │
│  └──────┬───────┘    └──────┬───────┘    └───────┬───────┘  │
│         │                   │                     │          │
│         ▼                   ▼                     ▼          │
│  ┌──────────────────────────────────────────────────────────┐│
│  │                   IPAM Service Layer                     ││
│  │  ┌───────────────┐  ┌───────────────┐  ┌──────────────┐  ││
│  │  │ SubnetService │  │  IPService    │  │ DHCPService  │  ││
│  │  └───────────────┘  └───────────────┘  └──────────────┘  ││
│  └──────────────────────────────────────────────────────────┘│
│                            │                                 │
│              ┌─────────────┼─────────────┐                   │
│              ▼             ▼             ▼                   │
│       ┌──────────┐  ┌──────────┐  ┌──────────────┐          │
│       │PostgreSQL│  │   DNS    │  │    DHCP      │          │
│       │  (data)  │  │ Server   │  │   Server     │          │
│       └──────────┘  └──────────┘  └──────────────┘          │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

### 2.2 IP Allocation Flow
```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│ Request  │    │ IPAM     │    │ Conflict │    │ Database │
│ Handler  │    │ Service  │    │ Checker  │    │          │
└────┬─────┘    └────┬─────┘    └────┬─────┘    └────┬─────┘
     │               │               │               │
     │ Allocate IP   │               │               │
     │──────────────>│               │               │
     │               │               │               │
     │               │ Find Subnet   │               │
     │               │───────────────────────────────>│
     │               │               │               │
     │               │ Check Conflict│               │
     │               │──────────────>│               │
     │               │               │ Verify IP     │
     │               │               │──────────────>│
     │               │               │               │
     │               │ Allocate      │               │
     │               │───────────────────────────────>│
     │               │               │               │
     │ IP Assigned   │               │               │
     │<──────────────│               │               │
```

---

## 3. Model Data

### 3.1 Entity Relationship
```mermaid
erDiagram
    Subnet ||--o{ IPAddress : "contains"
    Subnet ||--o{ Subnet : "parent_of"
    Subnet ||--o{ DHCPScope : "has"
    IPAddress ||--o| Device : "assigned_to"
    IPAddress ||--o{ IPHistory : "logs"
    VLAN ||--o{ Subnet : "mapped_to"
    
    Subnet {
        uuid id PK
        uuid parent_id FK
        cidr network
        string name
        string description
        uuid vlan_id FK
        enum status
        int utilization_threshold
        json tags
    }
    
    IPAddress {
        uuid id PK
        uuid subnet_id FK
        inet address
        enum status
        uuid device_id FK
        string hostname
        string mac_address
        datetime last_seen
    }
    
    DHCPScope {
        uuid id PK
        uuid subnet_id FK
        inet range_start
        inet range_end
        int lease_time
        inet dns_servers
        inet gateway
        json options
    }
    
    VLAN {
        uuid id PK
        int vlan_id
        string name
        string description
        boolean is_active
    }
```

### 3.2 Tabel Database

#### `subnets`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `parent_id` | UUID | FK → subnets | Parent subnet (supernet) |
| `network` | CIDR | NOT NULL, UNIQUE | Network address (e.g., 10.0.0.0/24) |
| `name` | VARCHAR(100) | NOT NULL | Nama subnet |
| `description` | TEXT | | Deskripsi |
| `vlan_id` | UUID | FK → vlans | VLAN terkait |
| `status` | ENUM | DEFAULT 'active' | active/reserved/deprecated |
| `utilization_threshold` | INTEGER | DEFAULT 80 | Alert threshold (%) |
| `gateway` | INET | | Default gateway |
| `dns_servers` | INET[] | | DNS servers |

#### `ip_addresses`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `subnet_id` | UUID | FK → subnets | Subnet terkait |
| `address` | INET | NOT NULL, UNIQUE | IP address |
| `status` | ENUM | DEFAULT 'available' | available/allocated/reserved/excluded |
| `device_id` | UUID | FK → devices | Device terkait |
| `hostname` | VARCHAR(255) | | Hostname |
| `mac_address` | MACADDR | | MAC address |
| `description` | TEXT | | Catatan |
| `last_seen` | TIMESTAMPTZ | | Last activity |
| `allocated_at` | TIMESTAMPTZ | | Waktu alokasi |
| `allocated_by` | UUID | FK → users | User yang mengalokasi |

---

## 4. API Endpoints

### 4.1 Subnet Management
```
GET    /api/v1/ipam/subnets                    # List all subnets
POST   /api/v1/ipam/subnets                    # Create subnet
GET    /api/v1/ipam/subnets/{id}               # Get subnet detail
PUT    /api/v1/ipam/subnets/{id}               # Update subnet
DELETE /api/v1/ipam/subnets/{id}               # Delete subnet
GET    /api/v1/ipam/subnets/{id}/ips           # List IPs in subnet
GET    /api/v1/ipam/subnets/{id}/utilization   # Get utilization stats
POST   /api/v1/ipam/subnets/{id}/split         # Split subnet into smaller
POST   /api/v1/ipam/subnets/merge              # Merge subnets
```

### 4.2 IP Address Management
```
GET    /api/v1/ipam/ips                        # List all IPs (with filter)
POST   /api/v1/ipam/ips/allocate               # Allocate next available IP
POST   /api/v1/ipam/ips/reserve                # Reserve specific IP
GET    /api/v1/ipam/ips/{id}                   # Get IP detail
PUT    /api/v1/ipam/ips/{id}                   # Update IP info
DELETE /api/v1/ipam/ips/{id}/release           # Release IP back to pool
POST   /api/v1/ipam/ips/scan                   # Scan subnet for active IPs
GET    /api/v1/ipam/ips/search?q={query}       # Search by IP/hostname/MAC
```

### 4.3 DHCP Management
```
GET    /api/v1/ipam/dhcp/scopes                # List DHCP scopes
POST   /api/v1/ipam/dhcp/scopes                # Create scope
PUT    /api/v1/ipam/dhcp/scopes/{id}           # Update scope
DELETE /api/v1/ipam/dhcp/scopes/{id}           # Delete scope
GET    /api/v1/ipam/dhcp/leases                # List active leases
POST   /api/v1/ipam/dhcp/sync                  # Sync with DHCP server
```

### 4.4 Contoh Request/Response

#### Allocate Next Available IP
```http
POST /api/v1/ipam/ips/allocate
Content-Type: application/json

{
  "subnet_id": "550e8400-e29b-41d4-a716-446655440000",
  "hostname": "server-web-01",
  "mac_address": "AA:BB:CC:DD:EE:FF",
  "description": "Web server primary",
  "device_id": "660e8400-e29b-41d4-a716-446655440001"
}
```

**Response (200 OK):**
```json
{
  "id": "770e8400-e29b-41d4-a716-446655440002",
  "address": "10.0.1.15",
  "subnet": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "network": "10.0.1.0/24",
    "name": "Server VLAN"
  },
  "hostname": "server-web-01",
  "mac_address": "AA:BB:CC:DD:EE:FF",
  "status": "allocated",
  "allocated_at": "2026-01-08T10:30:00Z",
  "dns_record_created": true
}
```

#### Get Subnet Utilization
```http
GET /api/v1/ipam/subnets/550e8400-e29b-41d4-a716-446655440000/utilization
```

**Response:**
```json
{
  "subnet_id": "550e8400-e29b-41d4-a716-446655440000",
  "network": "10.0.1.0/24",
  "total_ips": 254,
  "allocated": 45,
  "reserved": 10,
  "excluded": 5,
  "available": 194,
  "utilization_percent": 23.6,
  "threshold": 80,
  "status": "healthy",
  "breakdown": {
    "servers": 20,
    "workstations": 15,
    "network_devices": 10
  }
}
```

---

## 5. Core Functions

### 5.1 IP Allocation Algorithm
```python
# backend/app/domains/ipam/services/ip_service.py

from ipaddress import ip_network, ip_address
from typing import Optional
from app.domains.ipam.models import Subnet, IPAddress

class IPService:
    async def allocate_next_available(
        self,
        subnet_id: UUID,
        hostname: Optional[str] = None,
        mac_address: Optional[str] = None,
        device_id: Optional[UUID] = None,
    ) -> IPAddress:
        """Allocate next available IP from subnet."""
        
        subnet = await self.subnet_repo.get(subnet_id)
        if not subnet:
            raise SubnetNotFoundError(subnet_id)
        
        # Get network object
        network = ip_network(subnet.network)
        
        # Get all allocated/reserved IPs in this subnet
        used_ips = await self.ip_repo.get_used_ips(subnet_id)
        used_set = {ip_address(ip.address) for ip in used_ips}
        
        # Find first available (skip network & broadcast)
        for ip in network.hosts():
            if ip not in used_set:
                # Double-check with conflict detection
                if await self._check_conflict(str(ip)):
                    continue
                
                # Create allocation
                ip_record = IPAddress(
                    subnet_id=subnet_id,
                    address=str(ip),
                    status="allocated",
                    hostname=hostname,
                    mac_address=mac_address,
                    device_id=device_id,
                )
                
                await self.ip_repo.create(ip_record)
                
                # Create DNS record if hostname provided
                if hostname:
                    await self.dns_service.create_record(
                        hostname, str(ip), "A"
                    )
                
                return ip_record
        
        raise SubnetExhaustedError(subnet_id)
    
    async def _check_conflict(self, ip: str) -> bool:
        """Check if IP is in conflict (ARP scan)."""
        # Perform ARP scan to detect conflicts
        result = await self.scanner.arp_probe(ip)
        return result.is_alive
```

### 5.2 Subnet Splitting
```python
async def split_subnet(
    self, 
    subnet_id: UUID, 
    new_prefix_length: int
) -> list[Subnet]:
    """Split subnet into smaller subnets."""
    
    subnet = await self.subnet_repo.get(subnet_id)
    network = ip_network(subnet.network)
    
    if new_prefix_length <= network.prefixlen:
        raise InvalidPrefixError(
            f"New prefix {new_prefix_length} must be larger than "
            f"current {network.prefixlen}"
        )
    
    # Generate new subnets
    new_subnets = list(network.subnets(new_prefix=new_prefix_length))
    
    created = []
    for i, net in enumerate(new_subnets):
        new_subnet = Subnet(
            parent_id=subnet.parent_id,
            network=str(net),
            name=f"{subnet.name}-{i+1}",
            vlan_id=subnet.vlan_id,
            status="active",
        )
        await self.subnet_repo.create(new_subnet)
        created.append(new_subnet)
    
    # Archive original subnet
    subnet.status = "deprecated"
    await self.subnet_repo.update(subnet)
    
    return created
```

---

## 6. VLAN Integration

### 6.1 VLAN to Subnet Mapping
```
┌─────────────────────────────────────────────────────────┐
│                   VLAN Architecture                      │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  VLAN 10 (Management)      → 10.0.10.0/24               │
│  VLAN 20 (Servers)         → 10.0.20.0/24               │
│  VLAN 30 (Staff)           → 10.0.30.0/22 (1024 hosts)  │
│  VLAN 40 (Students)        → 10.0.40.0/21 (2048 hosts)  │
│  VLAN 50 (Guest)           → 10.0.50.0/23 (512 hosts)   │
│  VLAN 100 (IoT)            → 10.0.100.0/24              │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

### 6.2 Automatic VLAN Assignment
Saat subnet dibuat dan di-assign ke VLAN, sistem otomatis:
1. Configure DHCP scope untuk subnet tersebut
2. Update DNS zone entries
3. Sync ke network devices (jika automation enabled)

---

## 7. DNS Integration

### 7.1 Forward Zone Management
- Automatic A/AAAA record creation saat IP dialokasikan dengan hostname
- PTR record untuk reverse lookup
- CNAME support untuk aliases

### 7.2 Reverse Zone
```
# Contoh PTR record untuk 10.0.1.15
15.1.0.10.in-addr.arpa.  IN  PTR  server-web-01.campus.local.
```

---

## 8. Utilization Monitoring

### 8.1 Metrics Tracked
| Metric | Deskripsi | Alert Threshold |
| :--- | :--- | :--- |
| `utilization_percent` | % IP yang digunakan | > 80% warning, > 95% critical |
| `fragmentation` | Gap dalam allocation | > 20% warning |
| `growth_rate` | IP baru per minggu | Trend analysis |
| `inactive_ips` | IP allocated tapi tidak aktif | > 30 hari |

### 8.2 Alert Rules
```yaml
alerts:
  - name: subnet_high_utilization
    condition: utilization_percent > 80
    severity: warning
    message: "Subnet {name} utilization at {percent}%"
    
  - name: subnet_critical_utilization
    condition: utilization_percent > 95
    severity: critical
    message: "CRITICAL: Subnet {name} nearly exhausted ({percent}%)"
    action: notify_network_team
```

---

## 9. Scanning & Discovery

### 9.1 Scan Methods
| Method | Protocol | Use Case |
| :--- | :--- | :--- |
| ARP Scan | ARP | Local subnet discovery |
| ICMP Ping | ICMP | Basic reachability |
| TCP SYN | TCP | Service discovery |
| SNMP Walk | SNMP | Device inventory |

### 9.2 Scheduled Scans
- **Daily**: Active IP verification
- **Weekly**: Full subnet scan
- **Monthly**: Stale IP cleanup recommendation

---

## 10. IPv6 Support

### 10.1 Addressing Scheme
```
Campus IPv6 Block: 2001:db8:1234::/48

  Management:  2001:db8:1234:10::/64
  Servers:     2001:db8:1234:20::/64
  Staff:       2001:db8:1234:30::/64
  Students:    2001:db8:1234:40::/64
```

### 10.2 Dual-Stack Operation
- Setiap subnet dapat memiliki IPv4 dan IPv6
- SLAAC atau DHCPv6 configurable per subnet
- Unified management interface

---

## 11. Security Considerations

### 11.1 Access Control
- ✅ RBAC per subnet/VLAN
- ✅ Approval workflow untuk allocation besar
- ✅ Audit trail lengkap
- ✅ IP reservation protection

### 11.2 Conflict Prevention
- Automatic ARP scan sebelum allocation
- MAC address uniqueness check
- DHCP lease synchronization

---

## 12. Referensi Terkait

- [[07_Network_Topology]] - Topologi jaringan
- [[09_Network_Automation]] - Network automation
- [[04_Policy_Engine]] - Access policies
- [[06_Hotspot_Portal]] - Hotspot IP management
