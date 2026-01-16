# Fitur: RADIUS Integration (Integrasi RADIUS)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Modul Backend**: `app/domains/radius/`  
> **Komponen Eksternal**: FreeRADIUS 3.2.x, Go Engine (CoA)

---

## 1. Overview

### 1.1 Tujuan Bisnis
Integrasi RADIUS adalah jantung dari Network Access Control (NAC) CNIAP. Modul ini menghubungkan sistem dengan FreeRADIUS untuk mengelola siapa yang boleh terhubung ke jaringan kampus.

### 1.2 Kapabilitas Utama
- ✅ User provisioning ke FreeRADIUS (radcheck, radusergroup)
- ✅ RAD Accounting (radacct) untuk tracking usage
- ✅ Change of Authorization (CoA) - mengubah atribut user aktif
- ✅ Disconnect Message (DM) - memutus koneksi user
- ✅ NAS (Network Access Server) management
- ✅ Group/Profile management dengan atribut RADIUS
- ✅ Real-time session monitoring

---

## 2. Arsitektur

### 2.1 Diagram Sistem RADIUS
```
┌──────────────────────────────────────────────────────────────────┐
│                         CNIAP SYSTEM                              │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────────────┐ │
│  │ RADIUS API  │────▶│ RADService  │────▶│ PostgreSQL          │ │
│  │ /api/radius │     │             │     │ ┌─────────────────┐ │ │
│  └─────────────┘     └──────┬──────┘     │ │ radcheck        │ │ │
│                             │            │ │ radreply        │ │ │
│                             │            │ │ radusergroup    │ │ │
│                             ▼            │ │ radgroupcheck   │ │ │
│                      ┌─────────────┐     │ │ radgroupreply   │ │ │
│                      │  RabbitMQ   │     │ │ radacct         │ │ │
│                      │ (CoA Tasks) │     │ │ nas             │ │ │
│                      └──────┬──────┘     │ └─────────────────┘ │ │
│                             │            └─────────────────────┘ │
└─────────────────────────────┼────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                        GO ENGINE                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  RADIUS CoA/Disconnect Worker                              │  │
│  │  - Terima task dari RabbitMQ                               │  │
│  │  - Kirim CoA/DM ke NAS via layeh/radius                    │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                       NETWORK LAYER                              │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────────┐   │
│  │ FreeRADIUS  │◀───▶│ Switch/AP   │◀───▶│   End Users     │   │
│  │   Server    │     │    (NAS)    │     │ (Mahasiswa/     │   │
│  │             │     │             │     │  Dosen/Tamu)    │   │
│  └─────────────┘     └─────────────┘     └─────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Komponen
| Komponen | Lokasi | Fungsi |
| :--- | :--- | :--- |
| **RadCheck Model** | `radius/models/radcheck.py` | User attributes untuk auth |
| **RadAcct Model** | `radius/models/radacct.py` | Accounting records |
| **NAS Model** | `radius/models/nas.py` | Network Access Server |
| **RADService** | `radius/services/` | Business logic |
| **RADIUS API** | `api/v1/radius/` | REST endpoints |
| **Go CoA Worker** | `go_engine/internal/radius/` | CoA/Disconnect execution |

---

## 3. Model Data

### 3.1 Skema Database RADIUS
```mermaid
erDiagram
    radcheck ||--o{ radusergroup : "belongs to"
    radgroupcheck ||--o{ radgroupreply : "has"
    radusergroup }o--|| radgroupcheck : "uses"
    nas ||--o{ radacct : "receives from"

    radcheck {
        int id PK
        string username UK
        string attribute "e.g., Cleartext-Password"
        string op "e.g., :="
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
        string groupname PK
        string attribute
        string op
        string value
    }

    radgroupreply {
        int id PK
        string groupname PK
        string attribute "e.g., Framed-IP-Address"
        string op
        string value
    }

    radacct {
        bigint radacctid PK
        string acctsessionid
        string username
        inet nasipaddress
        bigint acctinputoctets
        bigint acctoutputoctets
        datetime acctstarttime
        datetime acctstoptime
        string acctterminatecause
    }

    nas {
        int id PK
        string nasname UK "IP Address"
        string shortname
        string secret "Shared secret"
        string description
    }
```

---

## 4. API Endpoints

### 4.1 User Provisioning
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/radius/users` | `radius:create` | Provision user ke RADIUS |
| `GET` | `/api/v1/radius/users/{username}` | `radius:read` | Get RADIUS attributes |
| `PUT` | `/api/v1/radius/users/{username}` | `radius:update` | Update attributes |
| `DELETE` | `/api/v1/radius/users/{username}` | `radius:delete` | Remove from RADIUS |

### 4.2 Session Management
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/radius/sessions` | `radius:read` | List active sessions |
| `GET` | `/api/v1/radius/sessions/{session_id}` | `radius:read` | Session detail |
| `POST` | `/api/v1/radius/sessions/{session_id}/disconnect` | `radius:coa` | Force disconnect |
| `POST` | `/api/v1/radius/sessions/{session_id}/coa` | `radius:coa` | Change attributes |

### 4.3 Request Examples

**Provision User**
```http
POST /api/v1/radius/users
Content-Type: application/json

{
  "username": "student001@campus.edu",
  "password": "temporaryPass123",
  "group": "students",
  "attributes": {
    "Session-Timeout": 3600,
    "Idle-Timeout": 600
  }
}
```

**Send Disconnect**
```http
POST /api/v1/radius/sessions/abc123/disconnect
Content-Type: application/json

{
  "reason": "Admin forced disconnect"
}
```

---

## 5. Alur Kerja (Workflow)

### 5.1 User Authentication Flow (802.1X/PPPoE)
```mermaid
sequenceDiagram
    actor User
    participant NAS as Switch/AP
    participant RAD as FreeRADIUS
    participant DB as PostgreSQL

    User->>NAS: Connect (EAP/PAP)
    NAS->>RAD: Access-Request (username, password)
    RAD->>DB: SELECT * FROM radcheck WHERE username=?
    DB-->>RAD: User attributes
    RAD->>DB: SELECT * FROM radgroupreply WHERE groupname=?
    DB-->>RAD: Group reply attributes
    
    alt Auth Success
        RAD-->>NAS: Access-Accept + Attributes
        NAS-->>User: Connected ✓
        NAS->>RAD: Accounting-Start
        RAD->>DB: INSERT INTO radacct
    else Auth Fail
        RAD-->>NAS: Access-Reject
        NAS-->>User: Connection Denied ✗
    end
```

### 5.2 Change of Authorization (CoA) Flow
```mermaid
sequenceDiagram
    actor Admin
    participant API as Backend API
    participant MQ as RabbitMQ
    participant Go as Go Engine
    participant NAS as Switch/AP

    Admin->>API: POST /sessions/{id}/coa
    API->>API: Lookup session (get NAS IP, session ID)
    API->>MQ: Publish CoA task
    API-->>Admin: 202 Accepted
    
    MQ->>Go: Consume task
    Go->>Go: Build RADIUS CoA packet
    Go->>NAS: Send CoA Request (UDP 3799)
    
    alt CoA Success
        NAS-->>Go: CoA-ACK
        Go->>MQ: Publish result (success)
    else CoA Failed
        NAS-->>Go: CoA-NAK
        Go->>MQ: Publish result (failed)
    end
```

---

## 6. Integrasi dengan Modul Lain

| Modul | Tipe Integrasi | Deskripsi |
| :--- | :--- | :--- |
| **Identity** | User Sync | User CNIAP bisa di-provision ke RADIUS |
| **Billing** | Voucher Activation | Voucher aktif = user di-create di radcheck |
| **Policy** | Attribute Assignment | Policy menentukan RADIUS reply attributes |
| **Analytics** | Usage Data | radacct digunakan untuk traffic reporting |
| **Go Engine** | CoA Executor | Go Engine menjalankan CoA/Disconnect via RabbitMQ |
| **Hotspot** | Guest Auth | Guest user menggunakan RADIUS untuk autentikasi |

---

## 7. Konfigurasi

### 7.1 FreeRADIUS SQL Configuration
```sql
-- /etc/freeradius/3.0/mods-available/sql
sql {
    driver = "rlm_sql_postgresql"
    dialect = "postgresql"
    
    server = "localhost"
    port = 5432
    login = "radius"
    password = "radius_secret"
    
    radius_db = "cniap_db"
    
    # Tables
    authcheck_table = "radcheck"
    authreply_table = "radreply"
    groupcheck_table = "radgroupcheck"
    groupreply_table = "radgroupreply"
    usergroup_table = "radusergroup"
    acct_table1 = "radacct"
    acct_table2 = "radacct"
}
```

### 7.2 Environment Variables
```env
# RADIUS Configuration
RADIUS_SECRET=shared-secret-with-nas
RADIUS_COA_PORT=3799
RADIUS_ACCOUNTING_PORT=1813
RADIUS_AUTH_PORT=1812

# NAS Configuration
DEFAULT_NAS_TYPE=other
```

---

## 8. Troubleshooting

| Masalah | Penyebab | Solusi |
| :--- | :--- | :--- |
| User tidak bisa login meski credentials benar | Group tidak ter-assign | Pastikan ada entry di radusergroup |
| CoA tidak berpengaruh | NAS tidak support CoA | Verifikasi model NAS dan konfigurasi |
| Session tidak tercatat di radacct | Accounting tidak dikonfigurasi di NAS | Enable RADIUS accounting di NAS |
| "Invalid shared secret" | Secret tidak cocok antara NAS dan FreeRADIUS | Sync secret di tabel `nas` dan config NAS |
