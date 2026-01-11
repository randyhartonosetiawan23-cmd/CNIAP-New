# Fitur: Identity Management (Manajemen Identitas)

> **Versi Dokumen**: 1.0.0 | **Pembaruan Terakhir**: Januari 2026
> **Modul Backend**: `app/domains/identity/`
> **Status**: Production Ready

---

## 1. Overview

### 1.1 Tujuan Bisnis
Modul Identity Management adalah fondasi keamanan CNIAP yang mengelola:
- **Siapa** yang bisa mengakses sistem (Users)
- **Apa** yang boleh mereka lakukan (Roles & Permissions)
- **Di mana** batasan akses mereka (Scopes & Departments)

### 1.2 Kapabilitas Utama
- ✅ User CRUD dengan validasi email unik
- ✅ Role-Based Access Control (RBAC) dengan hierarki
- ✅ Permission granular (resource:action format)
- ✅ Department/Group assignment
- ✅ Profile management dengan avatar
- ✅ Account lifecycle (active, suspended, deleted)

---

## 2. Arsitektur

### 2.1 Diagram Komponen
```
┌─────────────────────────────────────────────────────────┐
│                    IDENTITY DOMAIN                       │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────┐    ┌──────────────┐    ┌────────────┐ │
│  │   User API   │    │   Role API   │    │ Permission │ │
│  │  /api/users  │    │  /api/roles  │    │    API     │ │
│  └──────┬───────┘    └──────┬───────┘    └─────┬──────┘ │
│         │                   │                   │        │
│         ▼                   ▼                   ▼        │
│  ┌─────────────────────────────────────────────────────┐│
│  │              Identity Service Layer                 ││
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ││
│  │  │ UserService │  │ RoleService │  │ PermService │  ││
│  │  └─────────────┘  └─────────────┘  └─────────────┘  ││
│  └─────────────────────────────────────────────────────┘│
│                           │                              │
│                           ▼                              │
│  ┌─────────────────────────────────────────────────────┐│
│  │              Repository Layer (SQLAlchemy)          ││
│  └─────────────────────────────────────────────────────┘│
│                           │                              │
└───────────────────────────┼──────────────────────────────┘
                            ▼
                    ┌───────────────┐
                    │  PostgreSQL   │
                    │    users      │
                    │    roles      │
                    │  permissions  │
                    │  user_roles   │
                    └───────────────┘
```

### 2.2 Komponen
| Komponen | Lokasi | Fungsi |
| :--- | :--- | :--- |
| **User Model** | `identity/models/user.py` | Entity user dengan atribut |
| **Role Model** | `identity/models/role.py` | Entity role dengan level hierarki |
| **Permission Model** | `identity/models/permission.py` | Entity permission (resource:action) |
| **UserService** | `identity/services/user_service.py` | Business logic user |
| **RoleService** | `identity/services/role_service.py` | Business logic role |
| **User API** | `api/v1/users.py` | REST endpoints |

---

## 3. Model Data

### 3.1 Entity Relationship Diagram
```mermaid
erDiagram
    users ||--o{ user_roles : "has"
    roles ||--o{ user_roles : "assigned to"
    roles ||--o{ role_permissions : "has"
    permissions ||--o{ role_permissions : "granted to"
    users ||--o| departments : "belongs to"

    users {
        int id PK
        string email UK
        string hashed_password
        string full_name
        boolean is_active
        boolean is_superuser
        datetime created_at
        datetime updated_at
    }

    roles {
        int id PK
        string name UK
        string description
        int level "Hierarki: 0=Super, 100=User"
        boolean is_system
    }

    permissions {
        int id PK
        string code UK "Format: resource:action"
        string description
    }

    departments {
        int id PK
        string name
        string code
        int parent_id FK
    }
```

### 3.2 Daftar Permission Standar
| Code | Deskripsi |
| :--- | :--- |
| `user:create` | Membuat user baru |
| `user:read` | Melihat detail user |
| `user:update` | Mengubah data user |
| `user:delete` | Menghapus user |
| `role:manage` | Mengelola role dan permission |
| `*:*` | Akses penuh (SuperAdmin only) |

---

## 4. API Endpoints

### 4.1 User Management
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/users` | `user:read` | List semua user (paginated) |
| `POST` | `/api/v1/users` | `user:create` | Buat user baru |
| `GET` | `/api/v1/users/{id}` | `user:read` | Detail satu user |
| `PUT` | `/api/v1/users/{id}` | `user:update` | Update user |
| `DELETE` | `/api/v1/users/{id}` | `user:delete` | Soft delete user |
| `GET` | `/api/v1/users/me` | Authenticated | Profil user saat ini |

### 4.2 Request/Response Example
**Create User**
```http
POST /api/v1/users
Content-Type: application/json
Authorization: Bearer <token>

{
  "email": "newuser@campus.edu",
  "password": "SecurePass123!",
  "full_name": "John Doe",
  "role_ids": [2, 5],
  "department_id": 3
}
```

**Response**
```json
{
  "id": 42,
  "email": "newuser@campus.edu",
  "full_name": "John Doe",
  "is_active": true,
  "roles": [
    {"id": 2, "name": "Operator"},
    {"id": 5, "name": "BillingStaff"}
  ],
  "department": {"id": 3, "name": "IT Department"},
  "created_at": "2026-01-04T09:00:00Z"
}
```

---

## 5. Alur Kerja (Workflow)

### 5.1 User Registration (Admin)
```mermaid
sequenceDiagram
    actor Admin
    participant API as Backend API
    participant Svc as UserService
    participant DB as PostgreSQL
    participant Audit as AuditLog

    Admin->>API: POST /users (data)
    API->>API: Validate JWT & Permission
    API->>Svc: create_user(data)
    Svc->>Svc: Hash password (Argon2id)
    Svc->>DB: INSERT INTO users
    Svc->>DB: INSERT INTO user_roles
    Svc->>Audit: Log "user.create"
    Svc-->>API: User object
    API-->>Admin: 201 Created
```

### 5.2 Permission Check (ScopeGuard)
```mermaid
sequenceDiagram
    actor User
    participant API as Endpoint
    participant Dep as require_permission()
    participant Guard as ScopeGuard
    participant DB as Database

    User->>API: Request protected resource
    API->>Dep: Check "resource:action"
    Dep->>DB: Get user roles & permissions
    Dep->>Dep: Match required permission
    alt Has Permission
        Dep->>Guard: Check ownership (if needed)
        Guard-->>API: Access Granted
        API-->>User: 200 OK
    else No Permission
        Dep-->>API: Access Denied
        API-->>User: 403 Forbidden
    end
```

---

## 6. Integrasi dengan Modul Lain

| Modul | Tipe Integrasi | Deskripsi |
| :--- | :--- | :--- |
| **Auth** | Dependency | Auth module menggunakan User untuk validasi login |
| **RADIUS** | FK Reference | RadCheck/RadUserGroup mereferensi username |
| **Billing** | FK Reference | Voucher dan transaksi mereferensi user_id |
| **Audit** | Event Logging | Semua perubahan user dicatat di audit_logs |
| **Academic** | Sync Source | Data mahasiswa/dosen di-sync ke tabel users |

---

## 7. Konfigurasi

### 7.1 Environment Variables
```env
# Password Policy
PASSWORD_MIN_LENGTH=12
PASSWORD_REQUIRE_UPPERCASE=true
PASSWORD_REQUIRE_NUMBER=true
PASSWORD_REQUIRE_SPECIAL=true

# Account Policy
ACCOUNT_LOCKOUT_THRESHOLD=5
ACCOUNT_LOCKOUT_DURATION_MINUTES=30
```

---

## 8. Troubleshooting

| Masalah | Penyebab | Solusi |
| :--- | :--- | :--- |
| "User not found" saat login | Email salah atau user inactive | Cek status `is_active` di database |
| Permission denied padahal role sudah benar | Cache permission belum ter-invalidate | Restart session atau clear Redis cache |
| Tidak bisa assign role tertentu | Role target memiliki level lebih tinggi | Hanya SuperAdmin yang bisa assign semua role |
