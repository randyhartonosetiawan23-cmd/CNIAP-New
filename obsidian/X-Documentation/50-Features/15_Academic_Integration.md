# Fitur: Academic Integration (Integrasi Akademik)

> **Versi Dokumen**: 1.0.0 | **Pembaruan Terakhir**: Januari 2026
> **Modul Backend**: `app/domains/academic/`
> **Status**: Production Ready

---

## 1. Overview

### 1.1 Tujuan Bisnis
Academic Integration menyediakan koneksi antara CNIAP dengan sistem informasi akademik kampus:
- **Student/Staff Sync**: Sinkronisasi data mahasiswa dan staf
- **Academic Calendar**: Integrasi kalender akademik
- **Course Integration**: Koneksi dengan sistem kuliah
- **Department Hierarchy**: Struktur organisasi kampus
- **Auto-Provisioning**: Otomatis pembuatan akun berdasarkan status akademik

### 1.2 Kapabilitas Utama
- ✅ LDAP/Active Directory integration
- ✅ REST API connector untuk SIA (Sistem Informasi Akademik)
- ✅ Scheduled sync dengan delta detection
- ✅ Student lifecycle management (enroll, active, graduate, alumni)
- ✅ Course-based access policies
- ✅ Department-based network segmentation
- ✅ Academic calendar-aware policies
- ✅ Bulk import/export support

---

## 2. Arsitektur

### 2.1 Integration Architecture
```
┌─────────────────────────────────────────────────────────────────┐
│                    ACADEMIC INTEGRATION                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   External Systems                    CNIAP                      │
│  ┌─────────────────┐              ┌─────────────────────────┐   │
│  │   LDAP/AD       │──────────────│                         │   │
│  │   Server        │   Sync       │    Sync Service         │   │
│  └─────────────────┘              │    ┌─────────────────┐  │   │
│  ┌─────────────────┐              │    │ LDAP Connector  │  │   │
│  │   SIA           │──────────────│    └─────────────────┘  │   │
│  │   (Academic)    │   REST API   │    ┌─────────────────┐  │   │
│  └─────────────────┘              │    │ SIA Connector   │  │   │
│  ┌─────────────────┐              │    └─────────────────┘  │   │
│  │   HR System     │──────────────│    ┌─────────────────┐  │   │
│  │   (Staff)       │   REST API   │    │ HR Connector    │  │   │
│  └─────────────────┘              │    └─────────────────┘  │   │
│                                   │                         │   │
│                                   │           │             │   │
│                                   │           ▼             │   │
│                                   │    ┌─────────────────┐  │   │
│                                   │    │ Identity Domain │  │   │
│                                   │    │   (Users)       │  │   │
│                                   │    └─────────────────┘  │   │
│                                   │                         │   │
│                                   └─────────────────────────┘   │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 2.2 Sync Flow
```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│ External │    │   Sync   │    │  CNIAP   │    │  Network │
│ System   │    │ Service  │    │ Identity │    │ Services │
└────┬─────┘    └────┬─────┘    └────┬─────┘    └────┬─────┘
     │               │               │               │
     │ Fetch Data    │               │               │
     │<──────────────│               │               │
     │               │               │               │
     │ Return Users  │               │               │
     │──────────────>│               │               │
     │               │               │               │
     │               │ Compare/Merge │               │
     │               │──────────────>│               │
     │               │               │               │
     │               │               │ Provision     │
     │               │               │──────────────>│
     │               │               │ (RADIUS, VLAN)│
```

---

## 3. Model Data

### 3.1 Entity Relationship
```mermaid
erDiagram
    AcademicPerson ||--o| User : "creates"
    AcademicPerson ||--o{ Enrollment : "has"
    Department ||--o{ AcademicPerson : "belongs_to"
    Department ||--o{ Department : "parent_of"
    Course ||--o{ Enrollment : "has"
    AcademicCalendar ||--o{ CalendarEvent : "has"
    SyncJob ||--o{ SyncLog : "generates"
    
    AcademicPerson {
        uuid id PK
        string external_id UK
        string nim_nip
        string full_name
        string email
        enum person_type
        uuid department_id FK
        enum status
        date enrolled_at
        date graduated_at
        jsonb attributes
    }
    
    Department {
        uuid id PK
        string code UK
        string name
        uuid parent_id FK
        enum type
        uuid vlan_id FK
        int level
    }
    
    Enrollment {
        uuid id PK
        uuid person_id FK
        uuid course_id FK
        string semester
        enum status
        date start_date
        date end_date
    }
    
    SyncJob {
        uuid id PK
        enum source
        datetime started_at
        datetime completed_at
        int records_total
        int records_created
        int records_updated
        int records_failed
        enum status
    }
```

### 3.2 Tabel Database

#### `academic_persons`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `external_id` | VARCHAR(50) | UNIQUE, NOT NULL | ID dari sistem eksternal |
| `nim_nip` | VARCHAR(20) | UNIQUE | NIM (mahasiswa) atau NIP (pegawai) |
| `full_name` | VARCHAR(200) | NOT NULL | Nama lengkap |
| `email` | VARCHAR(255) | UNIQUE | Email kampus |
| `person_type` | ENUM | NOT NULL | student/staff/lecturer/admin |
| `department_id` | UUID | FK → departments | Departemen/Prodi |
| `status` | ENUM | DEFAULT 'active' | active/inactive/graduated/terminated |
| `enrolled_at` | DATE | | Tanggal masuk |
| `graduated_at` | DATE | | Tanggal lulus/keluar |
| `attributes` | JSONB | | Data tambahan dari SIA |
| `user_id` | UUID | FK → users | Link ke user CNIAP |
| `last_synced_at` | TIMESTAMPTZ | | Waktu sync terakhir |

#### `departments`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `code` | VARCHAR(20) | UNIQUE, NOT NULL | Kode departemen |
| `name` | VARCHAR(200) | NOT NULL | Nama departemen |
| `parent_id` | UUID | FK → departments | Parent (fakultas/universitas) |
| `type` | ENUM | NOT NULL | university/faculty/department/program |
| `vlan_id` | UUID | FK → vlans | VLAN assignment |
| `network_policy_id` | UUID | FK → policies | Network policy |
| `level` | INTEGER | | Hierarchy level |

---

## 4. API Endpoints

### 4.1 Sync Management
```
GET    /api/v1/academic/sync/status              # Current sync status
POST   /api/v1/academic/sync/trigger             # Trigger manual sync
GET    /api/v1/academic/sync/jobs                # List sync jobs
GET    /api/v1/academic/sync/jobs/{id}           # Get job detail
GET    /api/v1/academic/sync/jobs/{id}/logs      # Get job logs
POST   /api/v1/academic/sync/preview             # Preview sync changes
```

### 4.2 Person Management
```
GET    /api/v1/academic/persons                  # List academic persons
GET    /api/v1/academic/persons/{id}             # Get person detail
GET    /api/v1/academic/persons/search           # Search by NIM/NIP/name
POST   /api/v1/academic/persons/{id}/provision   # Manual provisioning
PUT    /api/v1/academic/persons/{id}/status      # Update status
GET    /api/v1/academic/persons/{id}/enrollments # Get enrollments
```

### 4.3 Department Management
```
GET    /api/v1/academic/departments              # List departments
GET    /api/v1/academic/departments/tree         # Hierarchical tree
GET    /api/v1/academic/departments/{id}         # Get department
PUT    /api/v1/academic/departments/{id}         # Update department
GET    /api/v1/academic/departments/{id}/members # List members
PUT    /api/v1/academic/departments/{id}/policy  # Set network policy
```

### 4.4 Calendar Integration
```
GET    /api/v1/academic/calendar                 # Get academic calendar
GET    /api/v1/academic/calendar/events          # List events
GET    /api/v1/academic/calendar/semester        # Current semester info
```

### 4.5 Contoh Request/Response

#### Trigger Sync
```http
POST /api/v1/academic/sync/trigger
Content-Type: application/json

{
  "source": "ldap",
  "full_sync": false,
  "options": {
    "include_inactive": false,
    "auto_provision": true
  }
}
```

**Response (202 Accepted):**
```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "source": "ldap",
  "status": "running",
  "started_at": "2026-01-08T10:30:00Z",
  "estimated_duration": "5-10 minutes",
  "track_url": "/api/v1/academic/sync/jobs/550e8400"
}
```

#### Search Person
```http
GET /api/v1/academic/persons/search?q=john&type=student
```

**Response:**
```json
{
  "results": [
    {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "nim_nip": "2024123456",
      "full_name": "John Doe",
      "email": "john.doe@student.campus.edu",
      "person_type": "student",
      "department": {
        "id": "dept-001",
        "code": "TI",
        "name": "Teknik Informatika"
      },
      "status": "active",
      "enrolled_at": "2024-08-01",
      "user_account": {
        "id": "user-001",
        "username": "john.doe",
        "is_active": true
      }
    }
  ],
  "total": 1
}
```

---

## 5. LDAP Integration

### 5.1 LDAP Configuration
```json
{
  "ldap": {
    "enabled": true,
    "server_url": "ldaps://ldap.campus.edu:636",
    "bind_dn": "cn=cniap,ou=services,dc=campus,dc=edu",
    "bind_password": "${LDAP_BIND_PASSWORD}",
    "base_dn": "dc=campus,dc=edu",
    "user_search_base": "ou=people",
    "user_filter": "(objectClass=person)",
    "group_search_base": "ou=groups",
    "attributes_map": {
      "external_id": "employeeNumber",
      "username": "uid",
      "email": "mail",
      "full_name": "cn",
      "department": "departmentNumber",
      "person_type": "employeeType"
    },
    "sync_schedule": "0 */4 * * *"
  }
}
```

### 5.2 LDAP Connector
```python
# backend/app/domains/academic/connectors/ldap_connector.py

from ldap3 import Server, Connection, ALL

class LDAPConnector:
    def __init__(self, config: LDAPConfig):
        self.config = config
        self.server = Server(config.server_url, get_info=ALL)
    
    async def fetch_users(
        self, 
        changed_since: Optional[datetime] = None
    ) -> list[dict]:
        """Fetch users from LDAP."""
        conn = Connection(
            self.server,
            self.config.bind_dn,
            self.config.bind_password,
            auto_bind=True
        )
        
        filter_str = self.config.user_filter
        if changed_since:
            # LDAP generalized time format
            ts = changed_since.strftime("%Y%m%d%H%M%SZ")
            filter_str = f"(&{filter_str}(modifyTimestamp>={ts}))"
        
        conn.search(
            self.config.user_search_base,
            filter_str,
            attributes=list(self.config.attributes_map.values())
        )
        
        return [self._map_attributes(entry) for entry in conn.entries]
    
    def _map_attributes(self, entry) -> dict:
        """Map LDAP attributes to our schema."""
        result = {}
        for our_attr, ldap_attr in self.config.attributes_map.items():
            value = getattr(entry, ldap_attr, None)
            if value:
                result[our_attr] = str(value.value)
        return result
```

---

## 6. SIA Integration

### 6.1 SIA API Configuration
```json
{
  "sia": {
    "enabled": true,
    "base_url": "https://sia.campus.edu/api/v1",
    "api_key": "${SIA_API_KEY}",
    "endpoints": {
      "students": "/students",
      "staff": "/employees",
      "departments": "/departments",
      "courses": "/courses",
      "enrollments": "/enrollments",
      "calendar": "/academic-calendar"
    },
    "sync_schedule": "0 2 * * *",
    "page_size": 1000
  }
}
```

### 6.2 SIA Connector
```python
# backend/app/domains/academic/connectors/sia_connector.py

import httpx

class SIAConnector:
    def __init__(self, config: SIAConfig):
        self.config = config
        self.client = httpx.AsyncClient(
            base_url=config.base_url,
            headers={"Authorization": f"Bearer {config.api_key}"},
            timeout=30.0
        )
    
    async def fetch_students(
        self,
        status: str = "active",
        modified_since: Optional[datetime] = None
    ) -> AsyncGenerator[dict, None]:
        """Fetch students with pagination."""
        page = 1
        while True:
            params = {
                "status": status,
                "page": page,
                "per_page": self.config.page_size
            }
            if modified_since:
                params["modified_since"] = modified_since.isoformat()
            
            response = await self.client.get(
                self.config.endpoints["students"],
                params=params
            )
            response.raise_for_status()
            data = response.json()
            
            for student in data["data"]:
                yield self._transform_student(student)
            
            if not data.get("has_more"):
                break
            page += 1
    
    def _transform_student(self, raw: dict) -> dict:
        """Transform SIA student to our schema."""
        return {
            "external_id": raw["student_id"],
            "nim_nip": raw["nim"],
            "full_name": raw["nama_lengkap"],
            "email": raw["email"],
            "person_type": "student",
            "department_code": raw["prodi_kode"],
            "status": self._map_status(raw["status"]),
            "enrolled_at": raw["tanggal_masuk"],
            "attributes": {
                "angkatan": raw["angkatan"],
                "semester": raw["semester_aktif"],
                "ipk": raw.get("ipk"),
            }
        }
```

---

## 7. Auto-Provisioning

### 7.1 Provisioning Rules
```yaml
provisioning_rules:
  - match:
      person_type: student
      status: active
    actions:
      - create_user:
          username_template: "{nim}@student"
          email: "{email}"
          roles: ["student"]
      - assign_vlan:
          vlan_name: "STUDENT"
      - create_radius_account:
          profile: "student-basic"
          
  - match:
      person_type: lecturer
      status: active
    actions:
      - create_user:
          username_template: "{nip}@staff"
          email: "{email}"
          roles: ["staff", "lecturer"]
      - assign_vlan:
          vlan_name: "STAFF"
      - create_radius_account:
          profile: "staff-unlimited"
```

### 7.2 Provisioning Flow
```
┌───────────────────────────────────────────────────────────────┐
│                    AUTO-PROVISIONING FLOW                      │
├───────────────────────────────────────────────────────────────┤
│                                                                │
│   1. Sync detects new academic person                          │
│      └─ external_id not found in database                      │
│                                                                │
│   2. Match provisioning rules                                  │
│      └─ Based on person_type, department, status               │
│                                                                │
│   3. Create CNIAP user account                                 │
│      ├─ Generate username from template                        │
│      ├─ Set temporary password (or passwordless)               │
│      └─ Assign roles based on rules                            │
│                                                                │
│   4. Configure network access                                  │
│      ├─ Assign VLAN based on department/type                   │
│      ├─ Create RADIUS account                                  │
│      └─ Apply network policies                                 │
│                                                                │
│   5. Send welcome notification                                 │
│      └─ Email with activation instructions                     │
│                                                                │
└───────────────────────────────────────────────────────────────┘
```

---

## 8. Academic Calendar

### 8.1 Calendar Events
| Event Type | Example | Network Impact |
| :--- | :--- | :--- |
| `semester_start` | 2026-02-01 | Enable all student accounts |
| `semester_end` | 2026-07-31 | Reduce bandwidth limits |
| `exam_period` | 2026-06-15 - 2026-06-30 | Block entertainment sites |
| `holiday` | 2026-01-01 | Reduced capacity |
| `graduation` | 2026-10-15 | Deactivate graduating students |

### 8.2 Calendar-Based Policies
```python
# Automatic policy adjustment based on calendar
class CalendarPolicyService:
    async def apply_calendar_policies(self):
        """Apply network policies based on academic calendar."""
        events = await self.calendar_service.get_active_events()
        
        for event in events:
            match event.event_type:
                case "exam_period":
                    await self.policy_service.enable_policy(
                        "exam-mode",  # Block social media, gaming
                        until=event.end_date
                    )
                    
                case "semester_end":
                    await self.batch_update_bandwidth(
                        person_type="student",
                        profile="student-reduced"
                    )
                    
                case "graduation":
                    await self.deactivate_graduates(
                        graduation_date=event.date
                    )
```

---

## 9. Department Hierarchy

### 9.1 Example Structure
```
Universitas XYZ
├── Fakultas Teknik
│   ├── Teknik Informatika (TI)
│   │   └── VLAN: STUDENT-TI (10.10.10.0/24)
│   ├── Teknik Elektro (TE)
│   │   └── VLAN: STUDENT-TE (10.10.20.0/24)
│   └── Teknik Mesin (TM)
│       └── VLAN: STUDENT-TM (10.10.30.0/24)
├── Fakultas Ekonomi
│   ├── Manajemen (MN)
│   └── Akuntansi (AK)
├── Staff & Administrasi
│   └── VLAN: STAFF (10.20.0.0/24)
└── Infrastructure
    └── VLAN: MGMT (10.0.0.0/24)
```

### 9.2 Network Segmentation by Department
```json
{
  "department_network_mapping": {
    "TI": {
      "vlan_id": 10,
      "subnet": "10.10.10.0/24",
      "gateway": "10.10.10.1",
      "bandwidth_profile": "student-standard"
    },
    "TE": {
      "vlan_id": 20,
      "subnet": "10.10.20.0/24",
      "gateway": "10.10.20.1",
      "bandwidth_profile": "student-standard"
    },
    "STAFF": {
      "vlan_id": 100,
      "subnet": "10.20.0.0/24",
      "gateway": "10.20.0.1",
      "bandwidth_profile": "staff-premium"
    }
  }
}
```

---

## 10. Lifecycle Management

### 10.1 Student Lifecycle
```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│ Enrolled │───>│  Active  │───>│ Graduated│───>│  Alumni  │
└──────────┘    └────┬─────┘    └──────────┘    └──────────┘
                     │
                     ▼
               ┌──────────┐
               │  Cuti/   │
               │ Inactive │
               └──────────┘
```

### 10.2 Lifecycle Actions
| Transition | Network Action |
| :--- | :--- |
| enrolled → active | Create account, assign VLAN, enable RADIUS |
| active → cuti | Disable account, maintain data |
| cuti → active | Re-enable account |
| active → graduated | Disable account after grace period |
| graduated → alumni | Convert to alumni account (limited access) |

---

## 11. Bulk Operations

### 11.1 Bulk Import
```http
POST /api/v1/academic/bulk/import
Content-Type: multipart/form-data

{
  "file": "students.csv",
  "type": "student",
  "options": {
    "update_existing": true,
    "auto_provision": true,
    "notify_users": false
  }
}
```

### 11.2 CSV Format
```csv
nim,full_name,email,department_code,status,enrolled_at
2024001,"John Doe",john@student.campus.edu,TI,active,2024-08-01
2024002,"Jane Smith",jane@student.campus.edu,TI,active,2024-08-01
```

---

## 12. Security Considerations

### 12.1 Data Protection
- ✅ TLS for all external connections
- ✅ API keys stored encrypted
- ✅ PII data encryption at rest
- ✅ Audit logging for all sync operations

### 12.2 Access Control
- ✅ RBAC for academic management
- ✅ Department-level data isolation
- ✅ Approval workflow for bulk operations
- ✅ Rate limiting on sync APIs

---

## 13. Referensi Terkait

- [[01_Identity_Management]] - User management
- [[02_Authentication_System]] - Auth integration
- [[08_IPAM]] - Network assignment
- [[04_Policy_Engine]] - Access policies
