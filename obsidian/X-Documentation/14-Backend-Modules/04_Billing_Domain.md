# Domain Penagihan (Billing Domain)

Domain untuk manajemen Voucher, Paket Langganan, dan Transaksi.

## Logika Bisnis (Business Logic)

Billing domain menangani monetisasi layanan internet, termasuk:
- Pembuatan voucher (bulk generation)
- Manajemen paket bandwidth
- Pelacakan penggunaan kuota (Tracking)
- Manajemen masa berlaku (Expiry management)

## Model (Models)

### BandwidthProfile
```python
class BandwidthProfile(Base):
    id: UUID
    name: str                   # "10 Mbps Student"
    download_rate: int          # Mbps
    upload_rate: int            # Mbps
    burst_download: int         # Burst for first N bytes
    burst_upload: int
    priority: int               # QoS priority (1-8)
```

### Plan
```python
class Plan(Base):
    id: UUID
    name: str                   # "Monthly Unlimited"
    bandwidth_profile_id: UUID  # FK -> BandwidthProfile
    duration_days: int          # Validity period
    quota_bytes: int            # 0 = unlimited
    price: Decimal              # IDR
    is_active: bool
```

### Voucher
```python
class Voucher(Base):
    id: UUID
    code: str                   # Unique 8-char code
    plan_id: UUID               # FK -> Plan
    user_id: UUID               # Nullable, assigned on redeem
    status: VoucherStatus       # available, redeemed, expired
    created_at: datetime
    redeemed_at: datetime
    expires_at: datetime
```

### Transaction
```python
class Transaction(Base):
    id: UUID
    user_id: UUID
    voucher_id: UUID
    amount: Decimal
    payment_method: str         # cash, transfer, ewallet
    status: str                 # pending, completed, refunded
    created_at: datetime
```

## Endpoint API (API Endpoints)

| Metode | Path | Deskripsi |
|--------|------|-------------|
| GET | `/api/v1/billing/plans` | List plans |
| POST | `/api/v1/billing/plans` | Create plan |
| GET | `/api/v1/billing/vouchers` | List vouchers |
| POST | `/api/v1/billing/vouchers/generate` | Bulk generate |
| POST | `/api/v1/billing/vouchers/redeem` | Redeem voucher |
| GET | `/api/v1/billing/transactions` | Transaction history |

## Alur Pembuatan Voucher (Voucher Generation Flow)

```mermaid
sequenceDiagram
    participant Admin
    participant API
    participant Service
    participant DB
    
    Admin->>API: POST /vouchers/generate {plan_id, count: 100}
    API->>Service: generate_vouchers(plan_id, 100)
    loop 100 times
        Service->>Service: generate_unique_code()
    end
    Service->>DB: BULK INSERT vouchers
    DB-->>Service: 100 voucher records
    Service-->>API: VoucherBatchResponse
    API-->>Admin: 201 Created (100 vouchers)
```

## Keamanan (Security)

1. **Unique Codes**: Cryptographically random, collision-resistant
2. **Optimistic Locking**: Mencegah kondisi balapan (race condition) pada redemption
3. **Audit Trail**: Semua transaksi dicatat
