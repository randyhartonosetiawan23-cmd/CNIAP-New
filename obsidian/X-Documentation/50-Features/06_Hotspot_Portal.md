# Fitur: Hotspot Portal (Portal Captive)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Modul Backend**: `app/domains/hotspot/`  
> **Modul Frontend**: `src/features/hotspot/`

---

## 1. Overview

### 1.1 Tujuan Bisnis
Hotspot Portal menyediakan sistem autentikasi tamu (guest) yang terintegrasi dengan infrastruktur jaringan kampus:
- **Captive Portal**: Halaman login yang muncul saat terhubung ke WiFi
- **Self-Registration**: Pendaftaran mandiri untuk tamu
- **Bandwidth Management**: Kontrol bandwidth per user/grup
- **Time-Based Access**: Akses berbasis waktu dan kuota

### 1.2 Kapabilitas Utama
- ✅ Customizable portal page (branding kampus)
- ✅ Multiple authentication methods (voucher, social, OTP)
- ✅ Device fingerprinting & MAC binding
- ✅ Bandwidth policies per tier
- ✅ Session management & timeout
- ✅ Real-time usage dashboard
- ✅ Integration dengan RADIUS untuk autentikasi

---

## 2. Arsitektur

### 2.1 Diagram Komponen
```
┌─────────────────────────────────────────────────────────────┐
│                    HOTSPOT DOMAIN                            │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────┐    ┌──────────────┐    ┌───────────────┐  │
│  │  Portal API  │    │  Session API │    │  Bandwidth    │  │
│  │ /api/hotspot │    │ /api/session │    │     API       │  │
│  └──────┬───────┘    └──────┬───────┘    └───────┬───────┘  │
│         │                   │                     │          │
│         ▼                   ▼                     ▼          │
│  ┌──────────────────────────────────────────────────────────┐│
│  │                 Hotspot Service Layer                    ││
│  │  ┌───────────────┐  ┌───────────────┐  ┌──────────────┐  ││
│  │  │ PortalService │  │SessionService │  │  BWService   │  ││
│  │  └───────────────┘  └───────────────┘  └──────────────┘  ││
│  └──────────────────────────────────────────────────────────┘│
│                            │                                 │
│              ┌─────────────┼─────────────┐                   │
│              ▼             ▼             ▼                   │
│       ┌──────────┐  ┌──────────┐  ┌──────────────┐          │
│       │ RADIUS   │  │PostgreSQL│  │    Redis     │          │
│       │Integration│ │  (data)  │  │  (sessions)  │          │
│       └──────────┘  └──────────┘  └──────────────┘          │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

### 2.2 Authentication Flow
```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│  Client  │    │  Router  │    │ CNIAP    │    │ RADIUS   │
│ (Device) │    │  (NAS)   │    │ Backend  │    │ Server   │
└────┬─────┘    └────┬─────┘    └────┬─────┘    └────┬─────┘
     │               │               │               │
     │ Connect WiFi  │               │               │
     │──────────────>│               │               │
     │               │               │               │
     │ HTTP Request  │ Redirect to   │               │
     │<──────────────│ Captive Portal│               │
     │               │               │               │
     │ Portal Page   │               │               │
     │───────────────────────────────>│               │
     │               │               │               │
     │ Submit Login  │               │               │
     │───────────────────────────────>│               │
     │               │               │ Access-Request│
     │               │               │──────────────>│
     │               │               │               │
     │               │               │ Access-Accept │
     │               │               │<──────────────│
     │               │               │               │
     │               │ CoA (Enable)  │               │
     │               │<──────────────│               │
     │               │               │               │
     │ Internet Access Granted       │               │
     │<──────────────│               │               │
```

---

## 3. Model Data

### 3.1 Entity Relationship
```mermaid
erDiagram
    HotspotProfile ||--o{ HotspotSession : "has"
    HotspotProfile ||--o{ BandwidthPolicy : "uses"
    HotspotSession ||--|| User : "belongs_to"
    HotspotSession ||--o{ UsageLog : "generates"
    
    HotspotProfile {
        uuid id PK
        string name
        string description
        int session_timeout
        int idle_timeout
        bigint rate_limit_up
        bigint rate_limit_down
        bigint quota_bytes
        boolean is_active
    }
    
    HotspotSession {
        uuid id PK
        uuid user_id FK
        uuid profile_id FK
        string mac_address
        string ip_address
        string nas_ip
        datetime started_at
        datetime expires_at
        bigint bytes_in
        bigint bytes_out
        enum status
    }
    
    BandwidthPolicy {
        uuid id PK
        string name
        bigint upload_rate
        bigint download_rate
        int priority
        json burst_config
    }
```

### 3.2 Tabel Database

#### `hotspot_profiles`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `name` | VARCHAR(100) | UNIQUE, NOT NULL | Nama profil |
| `session_timeout` | INTEGER | DEFAULT 3600 | Timeout session (detik) |
| `idle_timeout` | INTEGER | DEFAULT 300 | Timeout idle (detik) |
| `rate_limit_up` | BIGINT | DEFAULT 0 | Rate limit upload (bps) |
| `rate_limit_down` | BIGINT | DEFAULT 0 | Rate limit download (bps) |
| `quota_bytes` | BIGINT | DEFAULT 0 | Kuota total (bytes, 0=unlimited) |
| `is_active` | BOOLEAN | DEFAULT true | Status aktif |

#### `hotspot_sessions`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `user_id` | UUID | FK → users | Relasi ke user |
| `profile_id` | UUID | FK → hotspot_profiles | Profil yang digunakan |
| `mac_address` | VARCHAR(17) | NOT NULL | MAC address client |
| `ip_address` | INET | | IP address client |
| `nas_ip` | INET | NOT NULL | IP NAS/Router |
| `started_at` | TIMESTAMPTZ | NOT NULL | Waktu mulai |
| `expires_at` | TIMESTAMPTZ | | Waktu kadaluarsa |
| `bytes_in` | BIGINT | DEFAULT 0 | Bytes masuk |
| `bytes_out` | BIGINT | DEFAULT 0 | Bytes keluar |
| `status` | ENUM | DEFAULT 'active' | active/expired/terminated |

---

## 4. API Endpoints

### 4.1 Portal Public API (Unauthenticated)
```
GET  /api/v1/hotspot/portal/info         # Info portal (branding, methods)
POST /api/v1/hotspot/portal/login        # Login dengan voucher/credentials
POST /api/v1/hotspot/portal/register     # Self-registration
POST /api/v1/hotspot/portal/logout       # Logout dari session
GET  /api/v1/hotspot/portal/status       # Status koneksi saat ini
```

### 4.2 Session Management API (Authenticated Admin)
```
GET    /api/v1/hotspot/sessions                # List semua session aktif
GET    /api/v1/hotspot/sessions/{id}           # Detail session
DELETE /api/v1/hotspot/sessions/{id}           # Terminate session
POST   /api/v1/hotspot/sessions/{id}/kick      # Kick user (CoA disconnect)
GET    /api/v1/hotspot/sessions/stats          # Statistik session
```

### 4.3 Profile Management API
```
GET    /api/v1/hotspot/profiles                # List profiles
POST   /api/v1/hotspot/profiles                # Create profile
GET    /api/v1/hotspot/profiles/{id}           # Get profile
PUT    /api/v1/hotspot/profiles/{id}           # Update profile
DELETE /api/v1/hotspot/profiles/{id}           # Delete profile
```

### 4.4 Contoh Request/Response

#### Login dengan Voucher
```http
POST /api/v1/hotspot/portal/login
Content-Type: application/json

{
  "method": "voucher",
  "voucher_code": "GUEST-ABC123",
  "mac_address": "AA:BB:CC:DD:EE:FF",
  "nas_ip": "10.0.0.1"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "profile": {
    "name": "Guest Basic",
    "rate_limit_up": 2000000,
    "rate_limit_down": 5000000,
    "quota_bytes": 1073741824,
    "session_timeout": 7200
  },
  "expires_at": "2026-01-08T14:00:00Z",
  "message": "Login berhasil. Selamat menikmati akses internet."
}
```

---

## 5. Bandwidth Management

### 5.1 Rate Limiting Implementation
```python
# backend/app/domains/hotspot/services/bandwidth_service.py

from dataclasses import dataclass
from app.core.radius import RADIUSClient

@dataclass
class BandwidthPolicy:
    upload_rate: int      # bits per second
    download_rate: int    # bits per second
    burst_upload: int     # burst size
    burst_download: int   # burst size
    priority: int         # queue priority (1-8)

class BandwidthService:
    def __init__(self, radius_client: RADIUSClient):
        self.radius = radius_client
    
    async def apply_policy(
        self, 
        session_id: str, 
        policy: BandwidthPolicy
    ) -> bool:
        """Apply bandwidth policy via RADIUS CoA."""
        # Format MikroTik-Rate-Limit attribute
        rate_limit = f"{policy.upload_rate}/{policy.download_rate}"
        if policy.burst_upload:
            rate_limit += f" {policy.burst_upload}/{policy.burst_download}"
        
        attributes = {
            "Mikrotik-Rate-Limit": rate_limit,
            "WISPr-Bandwidth-Max-Up": policy.upload_rate,
            "WISPr-Bandwidth-Max-Down": policy.download_rate,
        }
        
        return await self.radius.send_coa(session_id, attributes)
```

### 5.2 Predefined Profiles
| Profile | Upload | Download | Kuota | Timeout |
| :--- | :--- | :--- | :--- | :--- |
| Guest Basic | 2 Mbps | 5 Mbps | 1 GB | 2 jam |
| Guest Premium | 5 Mbps | 10 Mbps | 5 GB | 8 jam |
| Staff | 10 Mbps | 20 Mbps | Unlimited | 12 jam |
| VIP | 50 Mbps | 100 Mbps | Unlimited | 24 jam |

---

## 6. Portal Customization

### 6.1 Branding Configuration
```json
{
  "portal_config": {
    "institution_name": "Universitas XYZ",
    "logo_url": "/assets/logo.png",
    "background_url": "/assets/bg.jpg",
    "primary_color": "#1a365d",
    "secondary_color": "#2b6cb0",
    "welcome_message": "Selamat datang di jaringan kampus",
    "terms_url": "/terms-of-service",
    "support_email": "helpdesk@university.edu",
    "support_phone": "+62-21-1234567"
  }
}
```

### 6.2 Authentication Methods
| Method | Deskripsi | Konfigurasi |
| :--- | :--- | :--- |
| `voucher` | Kode voucher prabayar | Default enabled |
| `local` | Username/password lokal | Optional |
| `ldap` | LDAP/AD integration | Requires LDAP config |
| `social` | OAuth (Google, FB) | Requires OAuth keys |
| `otp_sms` | OTP via SMS | Requires SMS gateway |
| `otp_email` | OTP via Email | Requires SMTP |

---

## 7. Session Management

### 7.1 Session Lifecycle
```
┌─────────┐    ┌─────────┐    ┌─────────┐    ┌──────────┐
│ Created │───>│ Active  │───>│ Expired │───>│ Archived │
└─────────┘    └────┬────┘    └─────────┘    └──────────┘
                    │              ▲
                    │              │
                    ▼              │
              ┌──────────┐        │
              │Terminated│────────┘
              └──────────┘
```

### 7.2 Session Events
| Event | Trigger | Action |
| :--- | :--- | :--- |
| `session.created` | Login sukses | Log, notify admin (optional) |
| `session.expired` | Timeout tercapai | RADIUS Disconnect, archive |
| `session.terminated` | Admin kick | CoA Disconnect |
| `session.quota_exceeded` | Kuota habis | Disconnect, notify user |

---

## 8. Integrasi

### 8.1 RADIUS Integration
- **Authentication**: Access-Request/Accept/Reject
- **Accounting**: Accounting Start/Interim/Stop
- **CoA (Change of Authorization)**: Dynamic policy changes

### 8.2 Supported NAS Vendors
| Vendor | Protocol | Notes |
| :--- | :--- | :--- |
| MikroTik | RADIUS + API | Full support |
| Cisco | RADIUS | Standard attributes |
| Ubiquiti | RADIUS | UniFi Controller |
| Aruba | RADIUS | ClearPass integration |
| Ruckus | RADIUS | SmartZone compatible |

---

## 9. Monitoring & Analytics

### 9.1 Real-time Metrics
- Active sessions count
- Bandwidth utilization per NAS
- Login success/failure rate
- Top users by bandwidth

### 9.2 Historical Reports
- Daily/weekly usage trends
- Peak hour analysis
- Profile distribution
- Device type statistics

---

## 10. Security Considerations

### 10.1 Proteksi
- ✅ Rate limiting pada login endpoint
- ✅ MAC address validation
- ✅ Session token encryption
- ✅ HTTPS-only portal
- ✅ CSRF protection

### 10.2 Logging
- Semua login attempts di-log
- Session changes di-audit
- Admin actions di-track

---

## 11. Referensi Terkait

- [[03_RADIUS_Integration]] - Detail integrasi RADIUS
- [[05_Billing_Voucher]] - Sistem voucher
- [[04_Policy_Engine]] - Policy management
- [[10_Traffic_Analysis]] - Traffic monitoring
