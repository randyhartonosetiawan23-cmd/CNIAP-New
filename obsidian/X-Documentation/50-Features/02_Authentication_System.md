# Fitur: Authentication System (Sistem Autentikasi)

> **Versi Dokumen**: 1.0.0 | **Pembaruan Terakhir**: Januari 2026
> **Modul Backend**: `app/domains/auth/`, `app/core/security.py`
> **Status**: Production Ready

---

## 1. Overview

### 1.1 Tujuan Bisnis
Sistem Autentikasi adalah gerbang keamanan pertama CNIAP yang memverifikasi identitas pengguna sebelum memberikan akses ke sistem.

### 1.2 Kapabilitas Utama
- ✅ Login dengan email/password
- ✅ JWT (JSON Web Token) untuk stateless auth
- ✅ Refresh token untuk session perpanjangan
- ✅ Account lockout setelah gagal login berulang
- ✅ Password hashing dengan Argon2id
- ✅ Session tracking dengan Redis
- ✅ Multi-Factor Authentication (MFA/TOTP) - Optional
- ✅ OAuth2/SSO integration ready

---

## 2. Arsitektur

### 2.1 Diagram Alur Autentikasi
```
┌─────────┐     ┌──────────────┐     ┌──────────────┐     ┌─────────┐
│  Client │────▶│  Auth API    │────▶│ AuthService  │────▶│ Database│
│ (Web/   │     │ /api/auth/*  │     │              │     │ (Users) │
│  Mobile)│◀────│              │◀────│              │◀────│         │
└─────────┘     └──────────────┘     └──────────────┘     └─────────┘
     │                                      │
     │                                      ▼
     │                              ┌──────────────┐
     │                              │    Redis     │
     │                              │ (Sessions,   │
     │                              │  Lockouts)   │
     │                              └──────────────┘
     │
     ▼
┌─────────────────────────────────────────────────────┐
│                    JWT Token                         │
│  Header: { alg: HS256, typ: JWT }                   │
│  Payload: { sub: user_id, exp, iat, jti, roles }    │
│  Signature: HMACSHA256(...)                         │
└─────────────────────────────────────────────────────┘
```

### 2.2 Komponen Kunci
| Komponen | Lokasi | Fungsi |
| :--- | :--- | :--- |
| **AuthService** | `auth/services/auth_service.py` | Login, logout, token handling |
| **Security Utils** | `core/security.py` | Hash, verify, JWT encode/decode |
| **Auth API** | `api/v1/auth.py` | REST endpoints |
| **Auth Dependencies** | `api/deps.py` | `get_current_user`, `require_permission` |

---

## 3. Model Data

### 3.1 JWT Token Structure
```json
{
  "header": {
    "alg": "HS256",
    "typ": "JWT"
  },
  "payload": {
    "sub": "42",           // User ID
    "email": "user@example.com",
    "roles": ["operator", "billing_staff"],
    "exp": 1704412800,     // Expiration timestamp
    "iat": 1704409200,     // Issued at
    "jti": "abc-123-uuid"  // Unique token ID
  }
}
```

### 3.2 Session Storage (Redis)
```
Key: session:{user_id}:{jti}
Value: {
  "user_agent": "Mozilla/5.0...",
  "ip_address": "192.168.1.100",
  "created_at": "2026-01-04T09:00:00Z",
  "last_activity": "2026-01-04T10:30:00Z"
}
TTL: 3600 (1 hour)
```

### 3.3 Lockout Tracking (Redis)
```
Key: lockout:{email}
Value: {
  "attempts": 3,
  "locked_until": null
}
TTL: 1800 (30 minutes)
```

---

## 4. API Endpoints

### 4.1 Authentication Endpoints
| Method | Endpoint | Auth Required | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | No | Login dan dapatkan token |
| `POST` | `/api/v1/auth/logout` | Yes | Invalidate current token |
| `POST` | `/api/v1/auth/refresh` | Refresh Token | Dapatkan access token baru |
| `GET` | `/api/v1/auth/me` | Yes | Info user saat ini |
| `POST` | `/api/v1/auth/change-password` | Yes | Ubah password |
| `POST` | `/api/v1/auth/forgot-password` | No | Kirim email reset |
| `POST` | `/api/v1/auth/reset-password` | Token (email) | Set password baru |

### 4.2 Request/Response Examples

**Login Request**
```http
POST /api/v1/auth/login
Content-Type: application/json

{
  "email": "admin@campus.edu",
  "password": "SecurePassword123!"
}
```

**Login Response (Success)**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "refresh_token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "user": {
    "id": 1,
    "email": "admin@campus.edu",
    "full_name": "Administrator",
    "roles": ["superadmin"]
  }
}
```

**Login Response (Locked)**
```json
{
  "error": "ACCOUNT_LOCKED",
  "message": "Akun terkunci karena terlalu banyak percobaan gagal. Coba lagi dalam 25 menit.",
  "locked_until": "2026-01-04T10:25:00Z"
}
```

---

## 5. Alur Kerja (Workflow)

### 5.1 Login Flow
```mermaid
sequenceDiagram
    actor User
    participant API as Auth API
    participant Svc as AuthService
    participant Redis as Redis Cache
    participant DB as PostgreSQL

    User->>API: POST /login (email, password)
    API->>Redis: Check lockout:{email}
    
    alt Account Locked
        Redis-->>API: Locked until X
        API-->>User: 423 Locked
    else Not Locked
        API->>DB: Find user by email
        DB-->>API: User data + hashed_password
        API->>Svc: verify_password(input, hash)
        
        alt Password Invalid
            Svc->>Redis: Increment lockout attempts
            Svc-->>API: Invalid
            API-->>User: 401 Unauthorized
        else Password Valid
            Svc->>Redis: Clear lockout attempts
            Svc->>Svc: Generate JWT (access + refresh)
            Svc->>Redis: Store session:{user_id}:{jti}
            Svc->>DB: Log audit "auth.login"
            Svc-->>API: Tokens
            API-->>User: 200 OK + Tokens
        end
    end
```

### 5.2 Token Refresh Flow
```mermaid
sequenceDiagram
    actor Client
    participant API as Auth API
    participant Svc as AuthService
    participant Redis as Redis Cache

    Client->>API: POST /refresh (refresh_token)
    API->>Svc: Decode & validate refresh_token
    
    alt Token Invalid/Expired
        Svc-->>API: Invalid
        API-->>Client: 401 Unauthorized
    else Token Valid
        Svc->>Redis: Check session exists
        alt Session Revoked
            Svc-->>API: Session not found
            API-->>Client: 401 Unauthorized
        else Session Valid
            Svc->>Svc: Generate new access_token
            Svc->>Redis: Update session last_activity
            Svc-->>API: New access_token
            API-->>Client: 200 OK + new token
        end
    end
```

---

## 6. Keamanan (Security Measures)

### 6.1 Password Hashing (Argon2id)
```python
from pwdlib import PasswordHash

pwd_context = PasswordHash.recommended()

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)
```

### 6.2 Account Lockout Policy
| Parameter | Nilai Default | Konfigurasi |
| :--- | :--- | :--- |
| Max Failed Attempts | 5 | `ACCOUNT_LOCKOUT_THRESHOLD` |
| Lockout Duration | 30 menit | `ACCOUNT_LOCKOUT_DURATION_MINUTES` |
| Attempt Reset Window | 30 menit | Sama dengan lockout duration |

### 6.3 Token Security
- **Access Token Lifetime**: 60 menit
- **Refresh Token Lifetime**: 7 hari
- **Algorithm**: HS256 (HMAC-SHA256)
- **JTI (JWT ID)**: Unique per token untuk revocation

---

## 7. Integrasi dengan Modul Lain

| Modul | Tipe Integrasi | Deskripsi |
| :--- | :--- | :--- |
| **Identity** | Core Dependency | Menggunakan User model untuk validasi |
| **All APIs** | Middleware | Semua protected endpoint menggunakan `get_current_user` |
| **Audit** | Event Logging | Login/logout/failed attempts dicatat |
| **Email** | Notification | Password reset mengirim email |
| **RADIUS** | Credential Sync | Password bisa di-sync ke FreeRADIUS |

---

## 8. Konfigurasi

### 8.1 Environment Variables
```env
# JWT Configuration
SECRET_KEY=your-256-bit-secret-key-here
JWT_ALGORITHM=HS256
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=60
JWT_REFRESH_TOKEN_EXPIRE_DAYS=7

# Session Configuration
SESSION_BACKEND=redis
REDIS_URL=redis://:password@localhost:6379/0

# Account Security
ACCOUNT_LOCKOUT_THRESHOLD=5
ACCOUNT_LOCKOUT_DURATION_MINUTES=30
```

---

## 9. Troubleshooting

| Masalah | Penyebab | Solusi |
| :--- | :--- | :--- |
| Token expired too quickly | Clock skew antara server | Sinkronkan NTP di semua server |
| Cannot refresh token | Refresh token sudah di-revoke | User harus login ulang |
| "Account locked" padahal baru 2x salah | Lockout data di Redis corrupt | Clear key `lockout:{email}` di Redis |
| Token valid tapi 401 | Session di-revoke dari sisi lain | User login di device lain dan logout all |
