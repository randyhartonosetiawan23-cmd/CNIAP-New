# Fitur: Billing & Voucher System

> **Versi Dokumen**: 1.0.0 | **Pembaruan Terakhir**: Januari 2026
> **Modul Backend**: `app/domains/billing/`
> **Status**: Production Ready

---

## 1. Overview

### 1.1 Tujuan Bisnis
Sistem Billing & Voucher adalah modul monetisasi CNIAP yang mengelola penjualan akses internet, pembuatan voucher, dan tracking transaksi keuangan.

### 1.2 Kapabilitas Utama
- ✅ Voucher generation (single & batch)
- ✅ Voucher templates dengan preset waktu/kuota
- ✅ Payment integration dengan gateway
- ✅ Transaction tracking & history
- ✅ Revenue reporting & analytics
- ✅ Reseller management
- ✅ Quota management (time & data)
- ✅ Auto-provisioning ke RADIUS

---

## 2. Arsitektur

### 2.1 Diagram Billing System
```
┌─────────────────────────────────────────────────────────────────┐
│                      BILLING DOMAIN                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌────────────────┐                    ┌────────────────┐       │
│  │   Voucher API  │                    │   Payment API  │       │
│  │ /api/vouchers  │                    │ /api/payments  │       │
│  └───────┬────────┘                    └───────┬────────┘       │
│          │                                     │                 │
│          ▼                                     ▼                 │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                   Billing Service                        │    │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │    │
│  │  │VoucherService│  │PaymentService│  │QuotaService  │   │    │
│  │  └──────────────┘  └──────────────┘  └──────────────┘   │    │
│  └─────────────────────────────────────────────────────────┘    │
│          │                     │                                 │
│          ▼                     ▼                                 │
│  ┌─────────────┐       ┌────────────────┐                       │
│  │  PostgreSQL │       │ Payment Gateway│                       │
│  │  ┌────────┐ │       │  (Midtrans/    │                       │
│  │  │vouchers│ │       │   Xendit)      │                       │
│  │  │transact│ │       └────────────────┘                       │
│  │  │packages│ │                                                 │
│  │  └────────┘ │                                                 │
│  └─────────────┘                                                 │
│          │                                                       │
└──────────┼───────────────────────────────────────────────────────┘
           │
           ▼
   ┌───────────────┐
   │    RADIUS     │
   │  (Auto-Prov)  │
   └───────────────┘
```

### 2.2 Komponen
| Komponen | Lokasi | Fungsi |
| :--- | :--- | :--- |
| **Voucher Model** | `billing/models/voucher.py` | Entity voucher |
| **Package Model** | `billing/models/package.py` | Template voucher |
| **Transaction Model** | `billing/models/transaction.py` | Record transaksi |
| **VoucherService** | `billing/services/voucher.py` | Generate & manage voucher |
| **PaymentService** | `billing/services/payment.py` | Handle pembayaran |
| **QuotaService** | `billing/services/quota.py` | Track usage quota |

---

## 3. Model Data

### 3.1 Entity Relationship
```mermaid
erDiagram
    packages ||--o{ vouchers : "template"
    vouchers ||--o{ transactions : "purchased via"
    users ||--o{ transactions : "makes"
    vouchers ||--o| radcheck : "provisions"
    resellers ||--o{ vouchers : "creates"

    packages {
        int id PK
        string name "e.g., 1 Hour, 1 Day, 1 Week"
        int duration_minutes
        bigint data_quota_bytes "null = unlimited"
        int price
        string currency "IDR"
        int bandwidth_down_mbps
        int bandwidth_up_mbps
        boolean is_active
    }

    vouchers {
        int id PK
        string code UK "e.g., ABCD-1234-EFGH"
        int package_id FK
        int created_by_id FK "Admin/Reseller"
        string status "unused, active, expired, exhausted"
        datetime activated_at
        datetime expires_at
        bigint data_used_bytes
        int time_used_minutes
    }

    transactions {
        int id PK
        int voucher_id FK
        int user_id FK
        string payment_method "cash, transfer, gateway"
        string payment_status "pending, paid, failed, refunded"
        int amount
        string gateway_ref "External payment ID"
        datetime paid_at
    }

    resellers {
        int id PK
        int user_id FK
        decimal commission_rate "e.g., 0.10 = 10%"
        int balance
        boolean is_active
    }
```

### 3.2 Voucher Status Lifecycle
```
┌─────────┐     Activation     ┌────────┐
│ UNUSED  │───────────────────▶│ ACTIVE │
└─────────┘                    └────┬───┘
                                   │
                    ┌──────────────┼──────────────┐
                    │              │              │
                    ▼              ▼              ▼
              ┌──────────┐  ┌───────────┐  ┌───────────┐
              │ EXPIRED  │  │ EXHAUSTED │  │  REVOKED  │
              │(time up) │  │(quota up) │  │ (manual)  │
              └──────────┘  └───────────┘  └───────────┘
```

---

## 4. API Endpoints

### 4.1 Voucher Management
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/vouchers` | `voucher:read` | List vouchers (paginated) |
| `POST` | `/api/v1/vouchers/generate` | `voucher:create` | Generate single voucher |
| `POST` | `/api/v1/vouchers/batch` | `voucher:create` | Generate batch vouchers |
| `GET` | `/api/v1/vouchers/{code}` | `voucher:read` | Get voucher detail |
| `POST` | `/api/v1/vouchers/{code}/activate` | Public | Activate voucher |
| `POST` | `/api/v1/vouchers/{code}/revoke` | `voucher:manage` | Revoke voucher |

### 4.2 Package Management
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/packages` | Public | List available packages |
| `POST` | `/api/v1/packages` | `package:create` | Create package |
| `PUT` | `/api/v1/packages/{id}` | `package:update` | Update package |

### 4.3 Request Examples

**Generate Batch Vouchers**
```http
POST /api/v1/vouchers/batch
Content-Type: application/json
Authorization: Bearer <token>

{
  "package_id": 3,
  "quantity": 100,
  "prefix": "PROMO",
  "valid_days": 30
}
```

**Response**
```json
{
  "generated": 100,
  "voucher_codes": [
    "PROMO-A1B2-C3D4",
    "PROMO-E5F6-G7H8",
    "..."
  ],
  "expires_at": "2026-02-04T00:00:00Z"
}
```

**Activate Voucher (Guest Portal)**
```http
POST /api/v1/vouchers/PROMO-A1B2-C3D4/activate
Content-Type: application/json

{
  "mac_address": "AA:BB:CC:DD:EE:FF",
  "device_name": "iPhone 15"
}
```

---

## 5. Alur Kerja (Workflow)

### 5.1 Voucher Activation Flow
```mermaid
sequenceDiagram
    actor Guest
    participant Portal as Captive Portal
    participant API as Billing API
    participant DB as PostgreSQL
    participant RAD as RADIUS

    Guest->>Portal: Enter voucher code
    Portal->>API: POST /vouchers/{code}/activate
    API->>DB: Find voucher by code
    
    alt Voucher Not Found
        DB-->>API: null
        API-->>Portal: 404 Not Found
    else Voucher Found
        DB-->>API: Voucher data
        API->>API: Check status == "unused"
        
        alt Already Used
            API-->>Portal: 400 Already activated
        else Valid
            API->>DB: UPDATE voucher SET status='active', activated_at=NOW()
            API->>RAD: INSERT radcheck (username=MAC, password=code)
            API->>RAD: INSERT radusergroup (username=MAC, group=package.group)
            API-->>Portal: 200 OK + credentials
            Portal-->>Guest: Connected!
        end
    end
```

### 5.2 Payment Integration Flow
```mermaid
sequenceDiagram
    actor User
    participant FE as Frontend
    participant API as Backend
    participant GW as Payment Gateway
    participant DB as Database

    User->>FE: Select package, click Pay
    FE->>API: POST /payments/create
    API->>GW: Create payment intent
    GW-->>API: Payment URL + Token
    API->>DB: INSERT transaction (pending)
    API-->>FE: Redirect URL
    FE-->>User: Redirect to Gateway

    User->>GW: Complete payment
    GW->>API: Webhook callback (success)
    API->>DB: UPDATE transaction SET status='paid'
    API->>API: Generate voucher
    API->>DB: INSERT voucher
    
    User->>FE: Return to site
    FE->>API: GET /transactions/{id}
    API-->>FE: Transaction + Voucher code
    FE-->>User: Display voucher
```

---

## 6. Integrasi dengan Modul Lain

| Modul | Tipe Integrasi | Deskripsi |
| :--- | :--- | :--- |
| **RADIUS** | Auto-Provisioning | Voucher aktif = user di-create di radcheck |
| **Policy** | Bandwidth Assignment | Package menentukan bandwidth policy |
| **Hotspot** | Guest Activation | Captive portal mengaktivasi voucher |
| **Analytics** | Revenue Reporting | Data transaksi untuk laporan keuangan |
| **Identity** | Reseller Management | Reseller adalah user dengan role khusus |

---

## 7. Konfigurasi

### 7.1 Environment Variables
```env
# Voucher Settings
VOUCHER_CODE_LENGTH=12
VOUCHER_CODE_FORMAT=XXXX-XXXX-XXXX  # X = alphanumeric
VOUCHER_DEFAULT_VALIDITY_DAYS=30

# Payment Gateway (Midtrans)
MIDTRANS_SERVER_KEY=xxx
MIDTRANS_CLIENT_KEY=xxx
MIDTRANS_IS_PRODUCTION=true

# Tax & Commission
TAX_RATE=0.11  # 11% VAT
DEFAULT_RESELLER_COMMISSION=0.10
```

---

## 8. Troubleshooting

| Masalah | Penyebab | Solusi |
| :--- | :--- | :--- |
| Voucher tidak tersimpan | Unique constraint violation | Regenerate dengan prefix berbeda |
| User tidak bisa connect setelah aktivasi | RADIUS sync failed | Manual check radcheck table |
| Payment webhook tidak diterima | Firewall blocking | Whitelist gateway IP |
| Quota tidak berkurang | Accounting interval terlalu lama | Kurangi interval accounting di NAS |
