# Database Models Completion & Dev Environment Setup

Goal: Enable faster local development with services-only Docker, complete missing database models, and ensure full alignment with documentation and Secure SDLC principles.

## User Review Required

> [!IMPORTANT] > **Model Audit Complete:** Reviewed all 17 model files (5,700+ lines). Existing models are well-structured with OWASP ASVS, Zero Trust, and Secure SDLC principles already integrated.

> [!CAUTION] > **Database Reset Required:** Fresh migrations will drop existing tables. All dev data will be lost.

---

## Model Audit Summary

### ✅ Existing Models (No Changes Needed)

| File                                                                                            | Models                                                                                                                                    | Status                            |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| [analytics.py](file:///home/shin/deploy/campus-nms/backend/app/models/analytics.py)             | `UserSessionEvent`                                                                                                                        | GDPR-compliant, TimescaleDB ready |
| [audit.py](file:///home/shin/deploy/campus-nms/backend/app/models/audit.py)                     | `AdminLoginEvent`, `AuthAttempt`, `IPAccessControl`, `AuditLog`                                                                           | OWASP ASVS compliant              |
| [auth_types.py](file:///home/shin/deploy/campus-nms/backend/app/models/auth_types.py)           | `Permission` enum (50+ permissions)                                                                                                       | Zero Trust granular RBAC          |
| [automation.py](file:///home/shin/deploy/campus-nms/backend/app/models/automation.py)           | `ConfigTemplate`, `ConfigDeployment`, `ConfigBackup`                                                                                      | Secret sanitization ✓             |
| [location.py](file:///home/shin/deploy/campus-nms/backend/app/models/location.py)               | `UserCurrentLocation`, `UserLocationHistory`                                                                                              | GDPR retention policies           |
| [password.py](file:///home/shin/deploy/campus-nms/backend/app/models/password.py)               | `PasswordHistory`, `PasswordResetToken`                                                                                                   | ASVS V2.1 compliance              |
| [payment.py](file:///home/shin/deploy/campus-nms/backend/app/models/payment.py)                 | `PaymentMethod`, `PaymentTransaction`                                                                                                     | Anti-fraud audit fields           |
| [policy.py](file:///home/shin/deploy/campus-nms/backend/app/models/policy.py)                   | `PolicyRule`                                                                                                                              | Zero Trust JSONB engine           |
| [radius.py](file:///home/shin/deploy/campus-nms/backend/app/models/radius.py)                   | `RadCheck`, `RadReply`, `RadUserGroup`, `RadGroupCheck`, `RadGroupReply`, `RadAcct`, `RadPostAuth`, `RadIPPool`, `Nas`, `NetworkEndpoint` | FreeRADIUS v3.2 compatible        |
| [radius_security.py](file:///home/shin/deploy/campus-nms/backend/app/models/radius_security.py) | Attribute sensitivity helpers                                                                                                             | Classification system             |
| [role.py](file:///home/shin/deploy/campus-nms/backend/app/models/role.py)                       | `Role`, `AdminRole` enum, `DEFAULT_ROLES`                                                                                                 | Session limits, IP restrictions   |
| [session.py](file:///home/shin/deploy/campus-nms/backend/app/models/session.py)                 | `AdminSession`                                                                                                                            | Zero Trust device tracking        |
| [user.py](file:///home/shin/deploy/campus-nms/backend/app/models/user.py)                       | `AdminUser`                                                                                                                               | Brute-force protection, MFA       |

---

## Proposed Changes

### Phase 1: Infrastructure (Services-Only Docker)

#### [NEW] [docker-compose.services.yml](file:///home/shin/deploy/campus-nms/infrastructure/docker-compose.services.yml)

Minimal services for local development:

- `db` (TimescaleDB) - Port 5432
- `redis` (Redis 8.2) - Port 6379
- `rabbitmq` (RabbitMQ 4.2) - Ports 5672, 15672

#### [NEW] [.env.local](file:///home/shin/deploy/campus-nms/backend/.env.local)

```env
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/campus_nms_dev
REDIS_URL=redis://localhost:6379
RABBITMQ_URL=amqp://user:password@localhost:5672/
SECRET_KEY=dev-secret-key-change-in-production
```

---

### Phase 2: Missing Models

#### [NEW] [hotspot.py](file:///home/shin/deploy/campus-nms/backend/app/models/hotspot.py)

Hotspot Platform entities for user self-service portal:

```python
class UserOAuthIdentity  # Google/Facebook OAuth link
class AccessDevice       # Registered MAC addresses per user (device limit)
class AuthEvent          # User-facing auth audit (login success/fail)
```

#### [MODIFY] [ipam.py](file:///home/shin/deploy/campus-nms/backend/app/models/ipam.py)

Add `IPRange` for reserved IP blocks:

```python
class IPRange(SQLModel, table=True):
    """Reserved IP ranges (infrastructure, static pools)."""
    __tablename__ = "ipam_ranges"

    id: int | None
    subnet_id: int  # FK to Subnet
    start_address: str  # INET type
    end_address: str    # INET type
    purpose: str        # "dhcp_pool", "static_infra", "reserved"
    description: str | None
```

#### [MODIFY] [topology.py](file:///home/shin/deploy/campus-nms/backend/app/models/topology.py)

Add `TopologyLink` for network interconnections:

```python
class TopologyLink(SQLModel, table=True):
    """Physical/logical links between devices."""
    __tablename__ = "topology_links"

    id: int | None
    source_nas_id: int  # FK to Nas
    source_port: str
    target_nas_id: int  # FK to Nas
    target_port: str
    link_type: LinkType  # "fiber", "copper", "wireless"
    speed_mbps: int | None
    status: OperationalStatus
```

#### [MODIFY] [billing.py](file:///home/shin/deploy/campus-nms/backend/app/models/billing.py)

Add `Invoice` for billing records:

```python
class Invoice(SQLModel, table=True):
    """Invoice records for postpaid billing."""
    __tablename__ = "invoices"

    id: int | None
    invoice_number: str  # Unique business ID
    username: str
    period_start: datetime
    period_end: datetime
    subtotal: Decimal
    tax: Decimal
    total: Decimal
    status: InvoiceStatus  # "draft", "sent", "paid", "overdue"
    due_date: datetime
    paid_at: datetime | None
```

#### [MODIFY] [\_\_init\_\_.py](file:///home/shin/deploy/campus-nms/backend/app/models/__init__.py)

Export all new models

---

### Phase 3: Migration & Seed Data

#### [NEW] [002_complete_models.py](file:///home/shin/deploy/campus-nms/backend/alembic/versions/002_complete_models.py)

Auto-generated migration via `alembic revision --autogenerate -m "add_missing_models"`

#### [NEW] [seed_data.py](file:///home/shin/deploy/campus-nms/backend/scripts/seed_data.py)

Comprehensive seed data:

- Super Admin + Net Ops + Helpdesk users with roles
- 3 Sites (HQ, Faculty, Dormitory) with rooms and racks
- 5 VLANs (Management, Staff, Student, Guest, IoT)
- 3 Subnets with IP ranges
- 3 RADIUS profiles (Staff, Student, Guest)
- 5 Internet plans with bandwidth profiles
- 50 sample vouchers

---

## Verification Plan

### Step 1: Start Services Only

```bash
cd /home/shin/deploy/campus-nms/infrastructure
docker compose -f docker-compose.services.yml up -d
docker compose -f docker-compose.services.yml ps
# Expect: db, redis, rabbitmq - all healthy
```

### Step 2: Run Migrations

```bash
cd /home/shin/deploy/campus-nms/backend
source .venv/bin/activate
export $(grep -v '^#' .env.local | xargs)
alembic upgrade head
# Expect: All migrations applied
```

### Step 3: Verify Tables

```bash
docker exec -it campus_nms_db_dev psql -U postgres -d campus_nms_dev -c "\dt"
# Expect: 35+ tables created
```

### Step 4: Run Seed Data

```bash
python -m scripts.seed_data
# Expect: Seed completed successfully
```

### Step 5: Start Backend

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
# Expect: /health returns 200 OK
```
