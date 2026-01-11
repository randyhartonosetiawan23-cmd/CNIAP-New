# Fitur: Network Topology & Device Management

> **Versi Dokumen**: 1.0.0 | **Pembaruan Terakhir**: Januari 2026
> **Modul Backend**: `app/domains/topology/`
> **Status**: Production Ready

---

## 1. Overview

### 1.1 Tujuan Bisnis
Modul Network Topology menyediakan visibilitas lengkap terhadap infrastruktur jaringan kampus, memetakan seluruh perangkat, dan memvisualisasikan konektivitas antar-node.

### 1.2 Kapabilitas Utama
- ✅ Device discovery (SNMP, SSH, API)
- ✅ Device inventory management
- ✅ Network topology visualization (graph view)
- ✅ Device health monitoring
- ✅ Interface/port tracking
- ✅ Link connectivity mapping
- ✅ Campus building/floor mapping
- ✅ Device configuration backup

---

## 2. Arsitektur

### 2.1 Diagram Topology System
```
┌─────────────────────────────────────────────────────────────────┐
│                     TOPOLOGY DOMAIN                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────┐    ┌──────────────┐    ┌──────────────────┐   │
│  │Topology API │───▶│TopologyService│───▶│  Device Repo    │   │
│  │/api/topology│    │              │    │                  │   │
│  └─────────────┘    └──────┬───────┘    └──────────────────┘   │
│                            │                                    │
│                            ▼                                    │
│                    ┌───────────────┐                            │
│                    │DiscoveryEngine│                            │
│                    │ ┌───────────┐ │                            │
│                    │ │SNMP Probe │ │                            │
│                    │ │SSH Probe  │ │                            │
│                    │ │API Probe  │ │                            │
│                    │ └───────────┘ │                            │
│                    └───────┬───────┘                            │
│                            │                                    │
└────────────────────────────┼────────────────────────────────────┘
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼              ▼
      ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
      │   Switches  │ │   Routers   │ │   Access    │
      │             │ │             │ │   Points    │
      └─────────────┘ └─────────────┘ └─────────────┘
```

### 2.2 Komponen
| Komponen | Lokasi | Fungsi |
| :--- | :--- | :--- |
| **Device Model** | `topology/models/device.py` | Entity perangkat |
| **Interface Model** | `topology/models/interface.py` | Port/interface perangkat |
| **Link Model** | `topology/models/link.py` | Koneksi antar device |
| **Location Model** | `topology/models/location.py` | Gedung, lantai, ruangan |
| **TopologyService** | `topology/services/` | Business logic |
| **DiscoveryEngine** | `topology/discovery/` | Auto-discovery logic |

---

## 3. Model Data

### 3.1 Entity Relationship
```mermaid
erDiagram
    devices ||--o{ interfaces : "has"
    interfaces ||--o{ links : "connects"
    devices }o--|| locations : "located at"
    devices }o--|| device_types : "is type"
    devices ||--o{ device_credentials : "has"

    devices {
        int id PK
        string hostname UK
        inet ip_address
        string mac_address
        int device_type_id FK
        int location_id FK
        string status "online, offline, unknown"
        string vendor "Cisco, MikroTik, etc"
        string model
        string firmware_version
        datetime last_seen
        jsonb metadata
    }

    interfaces {
        int id PK
        int device_id FK
        string name "e.g., GigabitEthernet0/1"
        string mac_address
        string status "up, down, admin_down"
        int speed_mbps
        string duplex "full, half"
        int vlan_id
    }

    links {
        int id PK
        int source_interface_id FK
        int target_interface_id FK
        string link_type "ethernet, fiber, wireless"
        int bandwidth_mbps
        datetime discovered_at
    }

    locations {
        int id PK
        string name
        string building
        string floor
        string room
        float latitude
        float longitude
    }

    device_types {
        int id PK
        string name "switch, router, ap, firewall"
        string icon
        jsonb default_credentials
    }
```

### 3.2 Device Status States
| Status | Deskripsi | Trigger |
| :--- | :--- | :--- |
| `online` | Device aktif dan bisa diakses | SNMP/ping success |
| `offline` | Device tidak merespons | SNMP/ping timeout |
| `degraded` | Device aktif tapi ada masalah | High CPU/Memory |
| `maintenance` | Sedang dalam pemeliharaan | Manual set |
| `unknown` | Belum pernah di-poll | Initial state |

---

## 4. API Endpoints

### 4.1 Device Management
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/devices` | `device:read` | List all devices |
| `POST` | `/api/v1/devices` | `device:create` | Add device manually |
| `GET` | `/api/v1/devices/{id}` | `device:read` | Device detail |
| `PUT` | `/api/v1/devices/{id}` | `device:update` | Update device |
| `DELETE` | `/api/v1/devices/{id}` | `device:delete` | Remove device |
| `GET` | `/api/v1/devices/{id}/interfaces` | `device:read` | List interfaces |
| `GET` | `/api/v1/devices/{id}/neighbors` | `device:read` | Get connected devices |

### 4.2 Discovery & Topology
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/topology/discover` | `topology:manage` | Trigger discovery |
| `GET` | `/api/v1/topology/graph` | `topology:read` | Get topology graph data |
| `GET` | `/api/v1/topology/links` | `topology:read` | List all links |

### 4.3 Request Examples

**Add Device Manually**
```json
{
  "hostname": "core-switch-01",
  "ip_address": "10.0.0.1",
  "device_type_id": 1,
  "location_id": 5,
  "vendor": "Cisco",
  "model": "Catalyst 9300",
  "credentials": {
    "snmp_community": "public",
    "ssh_username": "admin",
    "ssh_password": "encrypted:xxx"
  }
}
```

**Get Topology Graph (for ReactFlow)**
```json
{
  "nodes": [
    { "id": "1", "type": "switch", "label": "core-sw-01", "x": 100, "y": 100 },
    { "id": "2", "type": "switch", "label": "dist-sw-01", "x": 300, "y": 200 }
  ],
  "edges": [
    { "id": "e1-2", "source": "1", "target": "2", "label": "10Gbps" }
  ]
}
```

---

## 5. Alur Kerja (Workflow)

### 5.1 Auto-Discovery Flow
```mermaid
sequenceDiagram
    actor Admin
    participant API as Backend API
    participant Disc as DiscoveryEngine
    participant SNMP as SNMP Prober
    participant DB as PostgreSQL

    Admin->>API: POST /topology/discover
    API->>Disc: Start discovery (subnet: 10.0.0.0/24)
    
    loop For each IP in subnet
        Disc->>SNMP: Probe IP (SNMP GET sysDescr)
        alt Device responds
            SNMP-->>Disc: Device info
            Disc->>DB: UPSERT device
            Disc->>SNMP: Get interfaces (IF-MIB)
            SNMP-->>Disc: Interface list
            Disc->>DB: UPSERT interfaces
            Disc->>SNMP: Get neighbors (LLDP/CDP)
            SNMP-->>Disc: Neighbor list
            Disc->>DB: UPSERT links
        else No response
            SNMP-->>Disc: Timeout
        end
    end
    
    Disc-->>API: Discovery complete
    API-->>Admin: Summary report
```

### 5.2 Topology Visualization Flow
```mermaid
sequenceDiagram
    actor User
    participant FE as Frontend
    participant API as Backend
    participant DB as PostgreSQL

    User->>FE: Open Topology page
    FE->>API: GET /topology/graph
    API->>DB: SELECT devices, interfaces, links
    DB-->>API: Raw data
    API->>API: Transform to graph format
    API-->>FE: { nodes: [...], edges: [...] }
    FE->>FE: Render with ReactFlow
    FE-->>User: Interactive topology map
```

---

## 6. Integrasi dengan Modul Lain

| Modul | Tipe Integrasi | Deskripsi |
| :--- | :--- | :--- |
| **RADIUS** | NAS Registration | Device sebagai NAS di FreeRADIUS |
| **Observability** | Metrics Source | Device metrics via SNMP |
| **Automation** | Config Target | Push config ke device |
| **IPAM** | Subnet Mapping | Device dalam konteks subnet |
| **Policy** | Location-based Policy | Policy berdasarkan lokasi device |
| **Go Engine** | SNMP Polling | Go Engine melakukan periodic polling |

---

## 7. Konfigurasi

### 7.1 Environment Variables
```env
# Discovery Settings
DISCOVERY_SNMP_COMMUNITY=public
DISCOVERY_SNMP_TIMEOUT_SECONDS=5
DISCOVERY_SNMP_RETRIES=2
DISCOVERY_CONCURRENT_WORKERS=50

# Polling Settings
DEVICE_POLL_INTERVAL_SECONDS=300
DEVICE_OFFLINE_THRESHOLD_MINUTES=15
```

---

## 8. Troubleshooting

| Masalah | Penyebab | Solusi |
| :--- | :--- | :--- |
| Device tidak ter-discover | SNMP community salah | Verifikasi community string |
| Link tidak terdeteksi | LLDP/CDP tidak aktif di switch | Enable LLDP di perangkat |
| Topology graph kosong | Tidak ada device yang ditemukan | Check connectivity ke subnet |
| Device selalu offline | Firewall blocking SNMP | Allow UDP 161 |
