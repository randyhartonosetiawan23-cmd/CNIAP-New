# Diagram Urutan (Sequence Diagrams)

Dokumen ini merinci alur interaksi langkah-demi-langkah untuk proses bisnis utama.

## 1. Alur Login Pengguna (Auth Flow)
Menggunakan standar OAuth2/OIDC dengan keamanan tambahan.

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant FE as Frontend
    participant API as Backend API
    participant DB as Database
    participant RDS as Redis Cache

    U->>FE: Input Username & Password
    FE->>API: POST /api/v1/auth/login
    API->>RDS: Check Rate Limit (IP)
    alt Rate Limit Exceeded
        RDS-->>API: 429 Too Many Requests
        API-->>FE: Error "Coba lagi nanti"
        FE-->>U: Show Alert
    else Allowed
        API->>DB: Get hash password user
        API->>API: Verify Argon2id Hash
        alt Valid Credentials
            API->>API: Generate JWT Access & Refresh Token
            API-->>FE: 200 OK + HttpOnly Cookies
            FE-->>U: Redirect to Dashboard
        else Invalid
            API->>API: Increment Failed Count
            API-->>FE: 401 Unauthorized
            FE-->>U: Error "Login Gagal"
        end
    end
```

## 2. Alur Pembelian Voucher (Transaction Flow)

```mermaid
sequenceDiagram
    participant S as Student
    participant FE as Portal
    participant API as Billing API
    participant PG as Payment Gateway
    participant R as Radius Server

    S->>FE: Pilih Paket (Mis: 10GB/30Hari)
    FE->>API: POST /api/v1/billing/checkout
    API->>PG: Create Transaction Token
    PG-->>API: Token & Snap URL
    API-->>FE: Show Payment Popup
    
    S->>PG: Bayar (QRIS/Transfer)
    PG->>API: Webhook (Payment Success)
    API->>API: Verify Webhook Signature (HMAC)
    API->>DB: Update Status = PAID
    API->>R: Provision RADIUS User (CoA)
    API-->>S: Kirim Detail Voucher (Email/WA)

## 3. Alur Otomasi Jaringan (Network Automation Flow)

```mermaid
sequenceDiagram
    participant Admin as Network Admin
    participant FE as Dashboard
    participant API as Backend API
    participant W as Worker (Nornir)
    participant SW as Switch (Cisco/Mikrotik)

    Admin->>FE: Deploy Config (VLAN 100)
    FE->>API: POST /api/v1/automation/deploy
    API->>API: Validate Template & Permissions
    API->>W: Enqueue Job (RabbitMQ)
    API-->>FE: Job ID (Pending)
    
    W->>W: Fetch Template & Inventory
    W->>W: Render Jinja2 Config
    
    loop Parallel Execution (Nornir)
        W->>SW: SSH Connect (Netmiko)
        SW-->>W: Auth Success
        W->>SW: Push Config Command
        SW-->>W: Config Applied
    end
    
    W->>API: Update Job Status (Success)
    FE->>Admin: Show "Deployment Complete"
```
```

---

> *"Sequence diagrams are the sheet music of software orchestration."*
