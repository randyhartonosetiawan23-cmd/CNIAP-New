# Domain Identitas (Identity Domain)

Domain untuk manajemen User, Role, dan Permission.

## Model (Models)

### User
```python
class User(Base):
    id: UUID                    # Primary Key
    username: str               # Unique, indexed
    email: str                  # Unique
    hashed_password: str        # Argon2id
    is_active: bool
    is_superuser: bool
    role_id: UUID               # FK -> Role
    created_at: datetime
    updated_at: datetime
```

### Role
```python
class Role(Base):
    id: UUID
    name: str                   # admin, staff, student
    description: str
    permissions: List[Permission]  # M2M
```

### Permission
```python
class Permission(Base):
    id: UUID
    name: str                   # users:read, users:write
    resource: str               # users, devices, reports
    action: str                 # read, write, delete
```

## Endpoint API (API Endpoints)

| Metode | Path | Deskripsi | Auth |
|--------|------|-------------|------|
| GET | `/api/v1/users` | List users | Admin |
| POST | `/api/v1/users` | Create user | Admin |
| GET | `/api/v1/users/{id}` | Get user | Owner/Admin |
| PUT | `/api/v1/users/{id}` | Update user | Owner/Admin |
| DELETE | `/api/v1/users/{id}` | Delete user | Admin |
| GET | `/api/v1/roles` | List roles | Admin |
| GET | `/api/v1/permissions` | List permissions | Admin |

## Fitur Keamanan (Security Features)

1. **Password Hashing**: Argon2id (Rekomendasi OWASP)
2. **UUID Primary Keys**: Mencegah ID enumeration
3. **RBAC**: Kontrol akses berbasis peran (Role-based access control)
4. **Jejak Audit (Audit Trail)**: Semua perubahan dicatat

## Urutan: Pembuatan Pengguna (Sequence: User Creation)

```mermaid
sequenceDiagram
    participant Admin
    participant API
    participant Service
    participant DB
    
    Admin->>API: POST /users {username, password, role_id}
    API->>Service: create_user(schema)
    Service->>Service: hash_password(password)
    Service->>DB: INSERT INTO users
    DB-->>Service: User object
    Service-->>API: UserResponse
    API-->>Admin: 201 Created
```
