# Arsitektur Backend CNIAP
## Python 3.14 + FastAPI

<!-- 2026-07-20 / Update technology versions / Aligned with current stack: Python 3.14.5, FastAPI 0.136+ / Documentation accuracy / none -->

> **Version**: v1.0.0-RC1  
> **Last Updated**: 20 Juli 2026  
> **Location**: `/backend/app/`  
> **Tests**: 2600+ unit tests passing

---

## 1. Overview

Backend CNIAP adalah **Control Plane** sistem yang menangani:
- Business Logic & API Gateway
- Identity & Access Management (IAM)
- Policy Orchestration
- AI/ML Analytics
- Task Scheduling & Workers

### Technology Stack

| Component | Technology | Version |
|-----------|------------|---------|
| **Runtime** | Python | 3.14.5 |
| **Framework** | FastAPI | 0.136+ |
| **Server** | Uvicorn | Latest |
| **ORM** | SQLAlchemy | 2.0 (Async) |
| **Validation** | Pydantic | v2 |
| **Task Queue** | TaskIQ | + RabbitMQ |
| **Migrations** | Alembic | Latest |

---

## 2. Domain Architecture (17 Domains)

CNIAP menggunakan **Domain-Driven Design (DDD)** dengan **Vertical Slicing**. Setiap domain adalah *Bounded Context* yang mandiri.

### 2.1 Domain Map

```
backend/app/domains/
├── academic/        # Student/Course management
├── ai/              # AI reasoning & recommendations
├── analytics/       # Reports & dashboards
├── auth/            # OAuth2 & token management
├── automation/      # Ansible, Nornir, AWX
├── billing/         # Vouchers, payments, plans
├── config/          # System configuration
├── hotspot/         # Captive portal management
├── identity/        # Users, roles, permissions
├── ipam/            # IP Address Management
├── observability/   # Monitoring, alerts
├── policy/          # Access policies
├── radius/          # RADIUS AAA, NAS
├── security/        # Security operations
├── system/          # System settings
├── topology/        # Network topology
└── traffic/         # Traffic analysis
```

### 2.2 Domain Responsibilities

| Domain | Responsibility | Key Services |
|--------|----------------|--------------|
| **identity** | User & Role management | `AuthService`, `UserService`, `PermissionService` |
| **radius** | Network AAA control | `RadiusUserService`, `NASService`, `CoAService` |
| **billing** | Monetization | `VoucherService`, `PaymentService`, `PlanService` |
| **automation** | Device configuration | `NornirService`, `AnsibleService`, `AWXService` |
| **policy** | Access policies | `PolicyService`, `RuleEngine` |
| **analytics** | Reporting | `ReportService`, `DashboardService` |
| **ai** | Intelligence | `ReasoningEngine`, `RecommendationEngine` |
| **topology** | Network map | `TopologyService`, `CredentialService` |
| **hotspot** | Captive portal | `ProfileService`, `PortalService` |
| **observability** | Monitoring | `ZabbixService`, `NotificationService` |

---

## 3. Domain Structure Pattern

Setiap domain mengikuti struktur standar:

```
domains/{domain_name}/
├── __init__.py
├── models/              # SQLAlchemy models
│   ├── __init__.py
│   └── {entity}.py
├── schemas/             # Pydantic DTOs
│   ├── __init__.py
│   └── {entity}_schema.py
├── services/            # Business logic
│   ├── __init__.py
│   └── {entity}_service.py
├── repository.py        # Data access (optional)
└── router.py            # API endpoints
```

### Example: Identity Domain

```python
# domains/identity/models/user.py
class User(Base):
    __tablename__ = "admin_users"
    
    id: Mapped[UUID] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[AdminRole] = mapped_column(SQLEnum(AdminRole))
    is_active: Mapped[bool] = mapped_column(default=True)
    mfa_enabled: Mapped[bool] = mapped_column(default=False)
    
# domains/identity/schemas/user_schema.py
class UserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    password: SecretStr = Field(..., min_length=8)
    role: AdminRole = AdminRole.VIEWER

# domains/identity/services/user_service.py
class UserService:
    async def create_user(self, data: UserCreate) -> User:
        # Hash password, create user, emit event
        ...
```

---

## 4. Core Components

### 4.1 API Layer (`/app/api/`)

```
app/api/
├── deps.py              # Dependency injection
├── v1/
│   ├── router.py        # Main API router
│   └── endpoints/       # Shared endpoints
│       ├── login.py
│       ├── metrics.py
│       ├── monitoring.py
│       ├── profile_api.py
│       ├── public.py
│       └── zabbix.py
```

### 4.2 Core Services (`/app/core/`)

| Component | File | Purpose |
|-----------|------|---------|
| **Config** | `config.py` | Environment settings (Pydantic) |
| **Security** | `security/manager.py` | Password hashing, token generation |
| **Messaging** | `messaging.py` | RabbitMQ publisher |
| **TaskIQ** | `taskiq_broker.py` | Async task broker |
| **Logging** | `logging_utils.py` | Structured logging |
| **Validators** | `validators.py` | Custom validators |

### 4.3 Database (`/app/db/`)

```python
# db/session.py - Async engine setup
engine = create_async_engine(
    settings.DATABASE_URL,
    pool_size=20,
    max_overflow=10,
    pool_pre_ping=True
)

async_session = async_sessionmaker(
    engine, 
    class_=AsyncSession,
    expire_on_commit=False
)
```

### 4.4 Background Tasks (`/app/tasks/`)

| Task | Schedule | Purpose |
|------|----------|---------|
| `maintenance_tasks.py` | Daily | DB cleanup, temp files |
| `notifications.py` | On-demand | Email, webhook alerts |
| `reports.py` | Scheduled | Analytics reports |
| `radius_maintenance.py` | Hourly | Session cleanup |

---

## 5. Security Implementation

### 5.1 Authentication Flow

```
┌─────────┐    ┌─────────┐    ┌─────────┐    ┌─────────┐
│  User   │───>│  Login  │───>│  Auth   │───>│  JWT    │
│ Request │    │Endpoint │    │ Service │    │ Token   │
└─────────┘    └─────────┘    └─────────┘    └─────────┘
                                   │
                                   ▼
                            ┌─────────────┐
                            │  Password   │
                            │  Verify     │
                            │ (Argon2id)  │
                            └─────────────┘
```

### 5.2 RBAC Levels

| Role | Level | Permissions |
|------|-------|-------------|
| `SUPER_ADMIN` | 0 | Full system access |
| `ADMIN` | 1 | User management, config |
| `NETWORK_ADMIN` | 2 | Network operations |
| `OPERATOR` | 3 | Day-to-day operations |
| `VIEWER` | 4 | Read-only access |

### 5.3 Security Features

- **Rate Limiting**: Redis-based, per-endpoint
- **MFA**: TOTP with backup codes
- **Session Management**: JWT + Redis blacklist
- **Audit Logging**: Immutable ledger
- **Input Validation**: Pydantic strict mode

---

## 6. Inter-Domain Communication

### 6.1 Synchronous (Service Injection)

```python
# domains/billing/services/voucher_service.py
class VoucherService:
    def __init__(
        self,
        session: AsyncSession,
        identity_service: IdentityService,  # Injected
        radius_service: RadiusUserService   # Injected
    ):
        self.session = session
        self.identity = identity_service
        self.radius = radius_service
    
    async def activate_voucher(self, code: str, user_id: UUID):
        # Get user from identity domain
        user = await self.identity.get_user(user_id)
        # Activate in RADIUS
        await self.radius.provision_user(user)
```

### 6.2 Asynchronous (Event Bus)

```python
# domains/identity/services/user_service.py
class UserService:
    async def create_user(self, data: UserCreate) -> User:
        user = await self._save_user(data)
        
        # Publish event for side effects
        await self.event_bus.publish(
            "user.created",
            {"user_id": str(user.id), "email": user.email}
        )
        
        return user

# Subscriber in notifications domain
@taskiq_broker.task(queue="notifications")
async def on_user_created(event: dict):
    await send_welcome_email(event["email"])
```

---

## 7. Key Libraries

### Core Framework
- `fastapi` - Web framework
- `uvicorn` - ASGI server
- `pydantic` - Data validation
- `pydantic-settings` - Environment config

### Database
- `sqlalchemy` - ORM (Async)
- `alembic` - Migrations
- `asyncpg` - PostgreSQL driver

### Task Queue
- `taskiq` - Task framework
- `taskiq-aio-pika` - RabbitMQ broker

### Security
- `python-jose` - JWT handling
- `passlib` - Password hashing
- `pyotp` - TOTP/MFA

### Utilities
- `pendulum` - DateTime handling
- `tenacity` - Retry logic
- `httpx` - Async HTTP client

### Testing
- `pytest` - Test framework
- `pytest-asyncio` - Async support
- `httpx` - Test client
- `polyfactory` - Test data factories

---

## 8. API Documentation

### Auto-generated Docs
- **Swagger UI**: `http://localhost:8000/docs`
- **ReDoc**: `http://localhost:8000/redoc`
- **OpenAPI**: `http://localhost:8000/openapi.json`

### API Versioning
All endpoints prefixed with `/api/v1/`

### Response Format
```json
{
  "status": "success",
  "data": { ... },
  "meta": {
    "page": 1,
    "total": 100
  }
}
```

---

## 9. Development Guide

### 9.1 Adding New Domain

1. Create folder: `domains/{new_domain}/`
2. Define models in `models/`
3. Create migration: `alembic revision --autogenerate -m "add {new_domain}"`
4. Write schemas in `schemas/`
5. Implement services in `services/`
6. Create router in `router.py`
7. Register in `app/api/v1/router.py`
8. **Mandatory**: Write tests in `tests/domains/{new_domain}/`

### 9.2 Running Tests

```bash
# All tests
cd backend && uv run pytest tests/

# Specific domain
uv run pytest tests/domains/identity/

# With coverage
uv run pytest tests/ --cov=app --cov-report=html
```

### 9.3 Database Migrations

```bash
# Create migration
uv run alembic revision --autogenerate -m "description"

# Apply migrations
uv run alembic upgrade head

# Rollback
uv run alembic downgrade -1
```

---

## 10. Metrics & Health

### Health Endpoint
```
GET /health

Response:
{
  "status": "healthy",
  "database": "connected",
  "redis": "connected",
  "rabbitmq": "connected"
}
```

### Prometheus Metrics
```
GET /api/v1/metrics

# HELP http_requests_total Total HTTP requests
# TYPE http_requests_total counter
http_requests_total{method="GET",endpoint="/health"} 12345
```

---

**Document Version**: v0.9  
**Last Updated**: 23 April 2026
