# 🎫 Billing & Voucher Module

## 1. Module Overview

| Aspect | Detail |
|--------|--------|
| **Purpose** | Manage vouchers, plans, and user billing |
| **Owner** | Backend Team |
| **Dependencies** | FastAPI, FreeRADIUS, TimescaleDB |
| **Database Tables** | `vouchers`, `voucher_batches`, `plans`, `user_subscriptions` |

---

## 2. Features

### 2.1 Voucher System

| Feature | Status | Priority |
|---------|--------|----------|
| Voucher generation | 🟡 Partial | 🔴 HIGH |
| Batch generation | 🔴 TODO | 🔴 HIGH |
| Voucher redemption | 🟡 Partial | 🔴 HIGH |
| Voucher printing/export | 🔴 TODO | 🟡 MEDIUM |
| Time-limited vouchers | 🔴 TODO | 🟡 MEDIUM |
| Data-limited vouchers | 🔴 TODO | 🟡 MEDIUM |

### 2.2 Plans & Packages

| Feature | Status | Priority |
|---------|--------|----------|
| Plan CRUD | ✅ Implemented | 🔴 HIGH |
| Bandwidth profiles | ✅ Implemented | 🔴 HIGH |
| Time quotas | 🔴 TODO | 🟡 MEDIUM |
| Data quotas | 🔴 TODO | 🟡 MEDIUM |

---

## 3. Database Schema

### 3.1 voucher_batches

```sql
CREATE TABLE voucher_batches (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    plan_id INTEGER REFERENCES plans(id),
    quantity INTEGER NOT NULL,
    validity_days INTEGER NOT NULL,
    created_by INTEGER REFERENCES users(id),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 3.2 vouchers

```sql
CREATE TABLE vouchers (
    id SERIAL PRIMARY KEY,
    code VARCHAR(16) UNIQUE NOT NULL,
    batch_id INTEGER REFERENCES voucher_batches(id),
    plan_id INTEGER REFERENCES plans(id),
    status VARCHAR(20) DEFAULT 'unused',  -- unused, used, expired, revoked
    validity_days INTEGER NOT NULL,
    used_at TIMESTAMPTZ,
    used_by VARCHAR(255),  -- username or MAC
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_vouchers_code ON vouchers(code);
CREATE INDEX idx_vouchers_status ON vouchers(status);
```

### 3.3 plans

```sql
CREATE TABLE plans (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    bandwidth_up VARCHAR(20),     -- "10M", "50M"
    bandwidth_down VARCHAR(20),   -- "20M", "100M"
    time_limit_hours INTEGER,     -- NULL = unlimited
    data_limit_bytes BIGINT,      -- NULL = unlimited
    session_timeout INTEGER,      -- seconds
    idle_timeout INTEGER,         -- seconds
    priority INTEGER DEFAULT 5,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 4. Voucher Generation

### 4.1 Code Format

Default format: `XXXX-XXXX-XXXX` (12 alphanumeric)

```python
import secrets
import string

def generate_voucher_code(length: int = 12) -> str:
    """Generate a unique voucher code."""
    chars = string.ascii_uppercase + string.digits
    # Remove confusing characters
    chars = chars.replace('0', '').replace('O', '').replace('I', '').replace('1', '')

    code = ''.join(secrets.choice(chars) for _ in range(length))
    return f"{code[:4]}-{code[4:8]}-{code[8:]}"
```

### 4.2 Batch Generation

```python
async def create_voucher_batch(
    plan_id: int,
    quantity: int,
    validity_days: int,
    created_by: int,
    name: str = None,
) -> dict:
    """Generate a batch of vouchers."""

    # Create batch record
    batch = await db.execute(
        """
        INSERT INTO voucher_batches (name, plan_id, quantity, validity_days, created_by)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
        """,
        name or f"Batch-{datetime.now().strftime('%Y%m%d-%H%M')}",
        plan_id,
        quantity,
        validity_days,
        created_by,
    )
    batch_id = batch[0]['id']

    # Generate vouchers
    vouchers = []
    for _ in range(quantity):
        code = generate_voucher_code()
        vouchers.append({
            'code': code,
            'batch_id': batch_id,
            'plan_id': plan_id,
            'validity_days': validity_days,
        })

    # Bulk insert
    await db.execute_many(
        """
        INSERT INTO vouchers (code, batch_id, plan_id, validity_days)
        VALUES ($1, $2, $3, $4)
        """,
        [(v['code'], v['batch_id'], v['plan_id'], v['validity_days']) for v in vouchers]
    )

    return {
        'batch_id': batch_id,
        'quantity': quantity,
        'codes': [v['code'] for v in vouchers],
    }
```

---

## 5. Voucher Redemption Flow

```mermaid
sequenceDiagram
    participant USER as Guest User
    participant PORTAL as Captive Portal
    participant API as FastAPI
    participant DB as Database
    participant RADIUS as FreeRADIUS

    USER->>PORTAL: Enter voucher code
    PORTAL->>API: POST /api/v1/hotspot/voucher

    API->>DB: SELECT voucher WHERE code = ?
    DB-->>API: voucher (status, plan_id)

    alt Voucher Valid
        API->>DB: UPDATE vouchers SET status='used', used_at=NOW()
        API->>DB: INSERT radusergroup (voucher → plan group)
        API->>DB: INSERT auth_events
        API-->>PORTAL: {success: true, expires_at: ...}
        PORTAL->>RADIUS: Trigger re-auth
        RADIUS-->>USER: Network access granted
    else Voucher Invalid/Used/Expired
        API-->>PORTAL: {error: "Invalid or expired voucher"}
    end
```

---

## 6. API Endpoints

```http
# Voucher Management
POST   /api/v1/vouchers/batch          # Generate batch
GET    /api/v1/vouchers/batch/{id}     # Get batch details
GET    /api/v1/vouchers                # List vouchers (filtered)
GET    /api/v1/vouchers/{code}/verify  # Verify code validity
POST   /api/v1/vouchers/{code}/revoke  # Revoke voucher

# Plans
GET    /api/v1/plans
POST   /api/v1/plans
GET    /api/v1/plans/{id}
PUT    /api/v1/plans/{id}
DELETE /api/v1/plans/{id}

# Hotspot (public)
POST   /api/v1/hotspot/voucher         # Redeem voucher
```

---

_See also: [AUTH-MODULE.md](./AUTH-MODULE.md) for authentication flows_
