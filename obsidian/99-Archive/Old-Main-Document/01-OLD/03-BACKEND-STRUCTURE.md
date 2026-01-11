# 🏗️ Backend Structure - Complete Documentation

## 1. Architecture Overview

```mermaid
flowchart TB
    subgraph "FastAPI Application"
        MAIN[main.py<br/>Entry Point]

        subgraph "API Layer"
            ROUTER[v1/router.py]
            AUTH[endpoints/auth.py]
            USERS[endpoints/users.py]
            RADIUS[endpoints/radius.py]
            BILLING[endpoints/billing.py]
            MORE[endpoints/...]
        end

        subgraph "Core Layer"
            CONFIG[core/config.py<br/>Settings]
            SECURITY[core/security.py<br/>JWT, Password]
            CACHE[core/cache.py<br/>Redis]
            BROKER[core/taskiq_broker.py<br/>Jobs]
        end

        subgraph "Service Layer"
            AUTH_SVC[AuthEnhancedService]
            USER_SVC[UserService]
            RADIUS_SVC[RadiusService]
            COA_SVC[CoAService]
            MORE_SVC[...]
        end

        subgraph "Data Layer"
            MODELS[models/__init__.py<br/>65+ SQLModel]
            SCHEMAS[schemas/<br/>Pydantic DTOs]
            DB[db/session.py<br/>AsyncSession]
        end
    end

    subgraph "External"
        PG[(PostgreSQL)]
        REDIS[(Redis)]
        RMQ[RabbitMQ]
    end

    MAIN --> ROUTER
    ROUTER --> AUTH
    ROUTER --> USERS
    ROUTER --> RADIUS
    ROUTER --> BILLING

    AUTH --> AUTH_SVC
    USERS --> USER_SVC
    RADIUS --> RADIUS_SVC

    AUTH_SVC --> MODELS
    AUTH_SVC --> CACHE

    MODELS --> DB
    DB --> PG
    CACHE --> REDIS
    BROKER --> RMQ

    style MAIN fill:#4CAF50,color:#fff
    style CONFIG fill:#2196F3,color:#fff
```

---

## 2. Directory Structure

```
backend/
├── app/
│   ├── __init__.py
│   ├── main.py                      # FastAPI app creation, lifecycle
│   │
│   ├── api/
│   │   ├── __init__.py
│   │   └── v1/
│   │       ├── __init__.py
│   │       ├── router.py            # All routers aggregated
│   │       ├── deps.py              # Dependency injection
│   │       └── endpoints/
│   │           ├── __init__.py
│   │           ├── analytics.py     # Usage analytics
│   │           ├── auth.py          # JWT login, MFA
│   │           ├── automation.py    # Config templates
│   │           ├── billing.py       # Plans, vouchers
│   │           ├── login.py         # Login flows
│   │           ├── policy.py        # Policy rules
│   │           ├── radius.py        # RADIUS management
│   │           ├── roles.py         # RBAC
│   │           ├── topology.py      # Sites, rooms
│   │           └── users.py         # User CRUD
│   │
│   ├── core/
│   │   ├── __init__.py              # Core exports
│   │   ├── config.py                # Pydantic Settings (580+ lines)
│   │   ├── cache.py                 # Redis wrapper with TTL
│   │   ├── security_headers.py      # Middleware
│   │   └── taskiq_broker.py         # TaskIQ setup
│   │
│   ├── models/                      # SQLModel entities (17 files)
│   │   ├── __init__.py              # All exports (65+ models)
│   │   ├── analytics.py
│   │   ├── audit.py
│   │   ├── auth_types.py
│   │   ├── automation.py
│   │   ├── billing.py
│   │   ├── ipam.py
│   │   ├── location.py
│   │   ├── password.py
│   │   ├── payment.py
│   │   ├── policy.py
│   │   ├── radius.py                # RADIUS tables (25KB)
│   │   ├── radius_security.py
│   │   ├── role.py
│   │   ├── session.py
│   │   ├── topology.py
│   │   └── user.py
│   │
│   ├── schemas/                     # Pydantic schemas (29 files)
│   │   ├── __init__.py
│   │   ├── auth_flow.py
│   │   ├── billing.py
│   │   ├── nas.py
│   │   ├── radius_*.py              # 7 RADIUS schemas
│   │   ├── topology_*.py            # 4 topology schemas
│   │   └── user.py
│   │
│   ├── services/                    # Business logic (23 files)
│   │   ├── __init__.py
│   │   ├── base.py                  # Base service class
│   │   ├── auth_enhanced_service.py
│   │   ├── billing_service.py
│   │   ├── nas_service.py
│   │   ├── password_service.py
│   │   ├── radius_service.py
│   │   ├── radius_coa_service.py
│   │   ├── session_service.py
│   │   └── ...
│   │
│   ├── integrations/                # Vendor adapters
│   │   ├── core/
│   │   ├── cisco/
│   │   ├── mikrotik/
│   │   ├── ruijie/
│   │   └── unifi/
│   │
│   ├── tasks/                       # Background jobs
│   │   ├── broker.py
│   │   └── scheduled.py
│   │
│   ├── db/
│   │   └── session.py               # Async session factory
│   │
│   └── utils/
│       └── __init__.py
│
├── alembic/                         # Migrations
│   ├── versions/
│   ├── env.py
│   └── alembic.ini
│
├── radius-config/                   # FreeRADIUS configs
├── tests/
├── Dockerfile
├── Dockerfile.radius
└── pyproject.toml                   # Dependencies (304 lines)
```

---

## 3. Request Flow

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant MW as Middleware
    participant R as Router
    participant D as Dependencies
    participant E as Endpoint
    participant S as Service
    participant DB as Database
    participant CACHE as Redis

    C->>MW: HTTP Request
    MW->>MW: Security Headers
    MW->>MW: CORS Check
    MW->>MW: Rate Limit Check

    MW->>R: Route Match
    R->>D: Inject Dependencies
    D->>D: get_db()
    D->>D: get_current_user()
    D->>D: require_permission()

    D->>E: Call Endpoint
    E->>S: Call Service Method

    alt Cache Available
        S->>CACHE: Check Cache
        CACHE-->>S: Cache Hit
    else Cache Miss
        S->>DB: Query Database
        DB-->>S: Result
        S->>CACHE: Set Cache
    end

    S-->>E: Return Data
    E-->>MW: Response
    MW->>MW: Add Headers
    MW-->>C: HTTP Response
```

---

## 4. Core Configuration (config.py)

### 4.1 Settings Structure

```python
from pydantic_settings import BaseSettings
from pydantic import Field, field_validator

class Settings(BaseSettings):
    """
    Application settings loaded from environment variables.
    Validates production security requirements.
    """

    # ============ Application ============
    APP_NAME: str = "CNIAP"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False
    ENVIRONMENT: str = "development"  # development, staging, production

    # ============ Server ============
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    WORKERS: int = 4

    # ============ Database ============
    DB_HOST: str = "localhost"
    DB_PORT: int = 5432
    DB_NAME: str = "campus_nms"
    DB_USER: str = "postgres"
    DB_PASSWORD: str
    DB_POOL_SIZE: int = 20
    DB_MAX_OVERFLOW: int = 10

    @property
    def DATABASE_URL(self) -> str:
        return f"postgresql+asyncpg://{self.DB_USER}:{self.DB_PASSWORD}@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}"

    # ============ Redis ============
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379
    REDIS_PASSWORD: str
    REDIS_DB: int = 0

    @property
    def REDIS_URL(self) -> str:
        return f"redis://:{self.REDIS_PASSWORD}@{self.REDIS_HOST}:{self.REDIS_PORT}/{self.REDIS_DB}"

    # ============ RabbitMQ ============
    RABBITMQ_HOST: str = "localhost"
    RABBITMQ_PORT: int = 5672
    RABBITMQ_USER: str = "guest"
    RABBITMQ_PASSWORD: str
    RABBITMQ_VHOST: str = "/"

    # ============ Security ============
    SECRET_KEY: str = Field(..., min_length=32)
    JWT_ALGORITHM: str = "RS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # ============ CORS ============
    CORS_ORIGINS: list[str] = ["http://localhost:3000"]

    # ============ Rate Limiting ============
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_DEFAULT: str = "100/minute"

    # ============ Hotspot ============
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    MAC_CACHE_DEFAULT_TTL_DAYS: int = 7

    # ============ Production Validation ============
    @field_validator("SECRET_KEY")
    def validate_secret_key(cls, v, info):
        if info.data.get("ENVIRONMENT") == "production":
            if len(v) < 64:
                raise ValueError("SECRET_KEY must be at least 64 chars in production")
        return v

    class Config:
        env_file = ".env"
        case_sensitive = True
```

---

## 5. Dependency Injection (deps.py)

```mermaid
flowchart TD
    subgraph "Dependencies"
        GET_DB[get_db<br/>AsyncSession]
        GET_REDIS[get_redis<br/>Redis Client]
        GET_USER[get_current_user<br/>AdminUser]
        GET_ACTIVE[get_current_active_user<br/>Active User]
        REQ_PERM[require_permission<br/>Permission Check]
    end

    subgraph "Usage"
        ENDPOINT[Endpoint Function]
    end

    GET_DB --> ENDPOINT
    GET_REDIS --> ENDPOINT
    GET_USER --> GET_ACTIVE
    GET_ACTIVE --> REQ_PERM
    REQ_PERM --> ENDPOINT
```

### 5.1 Implementation

```python
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

security = HTTPBearer()

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Provide database session."""
    async with async_session_maker() as session:
        try:
            yield session
        finally:
            await session.close()

async def get_current_user(
    token: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db),
    redis: Redis = Depends(get_redis),
) -> AdminUser:
    """Decode JWT and return user."""
    payload = decode_jwt(token.credentials)

    # Check token not revoked
    if await redis.exists(f"revoked:{payload['jti']}"):
        raise HTTPException(401, "Token revoked")

    user = await db.get(AdminUser, payload["sub"])
    if not user:
        raise HTTPException(401, "User not found")

    return user

async def get_current_active_user(
    user: AdminUser = Depends(get_current_user),
) -> AdminUser:
    """Ensure user is active."""
    if not user.is_active:
        raise HTTPException(403, "User is inactive")
    if user.is_locked:
        raise HTTPException(423, "Account is locked")
    return user

def require_permission(permission: str):
    """Factory for permission checks."""
    async def check(
        user: AdminUser = Depends(get_current_active_user),
    ):
        if permission not in user.role.permissions:
            raise HTTPException(403, f"Missing permission: {permission}")
    return check
```

---

## 6. Service Pattern

### 6.1 Base Service

```python
from abc import ABC
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

class BaseService(ABC):
    """Base service with common CRUD operations."""

    def __init__(self, db: AsyncSession, model: type):
        self.db = db
        self.model = model

    async def get_by_id(self, id: int) -> Optional[T]:
        return await self.db.get(self.model, id)

    async def get_all(
        self,
        skip: int = 0,
        limit: int = 100,
        filters: dict = None
    ) -> list[T]:
        stmt = select(self.model)
        if filters:
            for key, value in filters.items():
                stmt = stmt.where(getattr(self.model, key) == value)
        stmt = stmt.offset(skip).limit(limit)
        result = await self.db.execute(stmt)
        return result.scalars().all()

    async def create(self, data: dict) -> T:
        obj = self.model(**data)
        self.db.add(obj)
        await self.db.commit()
        await self.db.refresh(obj)
        return obj

    async def update(self, id: int, data: dict) -> Optional[T]:
        obj = await self.get_by_id(id)
        if not obj:
            return None
        for key, value in data.items():
            setattr(obj, key, value)
        await self.db.commit()
        await self.db.refresh(obj)
        return obj

    async def delete(self, id: int) -> bool:
        obj = await self.get_by_id(id)
        if not obj:
            return False
        await self.db.delete(obj)
        await self.db.commit()
        return True
```

### 6.2 Example: RADIUS Service

```python
class RadiusService(BaseService):
    """Service for RADIUS operations."""

    def __init__(self, db: AsyncSession, redis: Redis):
        super().__init__(db, RadAcct)
        self.redis = redis

    async def get_active_sessions(
        self,
        username: str = None,
        nas_ip: str = None,
        limit: int = 100,
    ) -> list[RadAcct]:
        """Get currently active RADIUS sessions."""
        stmt = select(RadAcct).where(RadAcct.acctstoptime.is_(None))

        if username:
            stmt = stmt.where(RadAcct.username == username)
        if nas_ip:
            stmt = stmt.where(RadAcct.nasipaddress == nas_ip)

        stmt = stmt.order_by(RadAcct.acctstarttime.desc()).limit(limit)
        result = await self.db.execute(stmt)
        return result.scalars().all()

    async def get_session_by_id(self, session_id: str) -> Optional[RadAcct]:
        """Get session by RADIUS session ID."""
        stmt = select(RadAcct).where(RadAcct.acctsessionid == session_id)
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def assign_user_to_group(
        self,
        username: str,
        groupname: str,
        priority: int = 1,
    ) -> RadUserGroup:
        """Assign user to RADIUS group."""
        # Check if already exists
        stmt = select(RadUserGroup).where(
            RadUserGroup.username == username,
            RadUserGroup.groupname == groupname,
        )
        existing = await self.db.execute(stmt)
        if existing.scalar_one_or_none():
            return existing

        # Create new mapping
        mapping = RadUserGroup(
            username=username,
            groupname=groupname,
            priority=priority,
        )
        self.db.add(mapping)
        await self.db.commit()
        return mapping

    async def cache_mac_auth(
        self,
        mac: str,
        username: str,
        group: str,
        ttl_days: int = 7,
    ) -> None:
        """Cache MAC for auto-login."""
        key = f"mac_cache:{mac.upper()}"
        value = json.dumps({
            "username": username,
            "radius_group": group,
            "created_at": datetime.utcnow().isoformat(),
        })
        await self.redis.set(key, value, ex=ttl_days * 86400)
```

---

## 7. API Endpoint Pattern

```python
from fastapi import APIRouter, Depends, HTTPException, status
from app.api.v1.deps import get_db, get_current_active_user, require_permission
from app.services.radius_service import RadiusService
from app.schemas.radius import SessionResponse, SessionListResponse

router = APIRouter(prefix="/radius", tags=["RADIUS"])

@router.get(
    "/sessions",
    response_model=SessionListResponse,
    summary="List active RADIUS sessions",
    description="Returns all currently active RADIUS sessions with pagination.",
)
async def list_sessions(
    username: str = None,
    nas_ip: str = None,
    skip: int = 0,
    limit: int = Query(default=50, le=100),
    db: AsyncSession = Depends(get_db),
    redis: Redis = Depends(get_redis),
    current_user: AdminUser = Depends(get_current_active_user),
    _: None = Depends(require_permission("radius:sessions:read")),
) -> SessionListResponse:
    """
    Get active RADIUS sessions.

    - **username**: Filter by username (optional)
    - **nas_ip**: Filter by NAS IP (optional)
    - **skip**: Pagination offset
    - **limit**: Maximum results (max 100)

    Requires permission: `radius:sessions:read`
    """
    service = RadiusService(db, redis)
    sessions = await service.get_active_sessions(
        username=username,
        nas_ip=nas_ip,
        limit=limit,
    )
    return SessionListResponse(
        items=[SessionResponse.from_orm(s) for s in sessions],
        total=len(sessions),
    )
```

---

## 8. Error Handling

```python
from fastapi import HTTPException
from fastapi.responses import JSONResponse

class AppException(Exception):
    """Base application exception."""
    def __init__(self, code: str, message: str, status_code: int = 400):
        self.code = code
        self.message = message
        self.status_code = status_code

class NotFoundError(AppException):
    def __init__(self, resource: str, id: any):
        super().__init__(
            code="NOT_FOUND",
            message=f"{resource} with id {id} not found",
            status_code=404,
        )

class ForbiddenError(AppException):
    def __init__(self, reason: str):
        super().__init__(
            code="FORBIDDEN",
            message=reason,
            status_code=403,
        )

# Exception handler
@app.exception_handler(AppException)
async def app_exception_handler(request: Request, exc: AppException):
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": exc.code,
            "message": exc.message,
            "path": str(request.url),
            "timestamp": datetime.utcnow().isoformat(),
        },
    )
```

---

## 9. Key Dependencies

| Package                             | Version | Purpose            |
| ----------------------------------- | ------- | ------------------ |
| `fastapi`                           | 0.124.0 | Web framework      |
| `uvicorn`                           | 0.32.0  | ASGI server        |
| `pydantic`                          | 2.10.0  | Validation         |
| `sqlmodel`                          | 0.0.22  | ORM + Pydantic     |
| `asyncpg`                           | 0.29.0  | Async PostgreSQL   |
| `redis`                             | 5.2.0   | Cache client       |
| `passlib[bcrypt]`                   | 1.7.4   | Password hashing   |
| `python-jose`                       | 3.3.0   | JWT handling       |
| `taskiq`                            | 0.12.0  | Background jobs    |
| `structlog`                         | 24.4.0  | Structured logging |
| `slowapi`                           | 0.1.9   | Rate limiting      |
| `prometheus-fastapi-instrumentator` | 7.0.0   | Metrics            |

---

_This documentation provides complete visibility into the backend architecture._
