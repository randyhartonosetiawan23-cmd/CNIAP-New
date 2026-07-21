# Referensi Mendalam Framework FastAPI (FastAPI Deep Dive)

<!-- 2026-07-20 / Update framework and dependency versions / Aligned with actual versions: FastAPI 0.136.1+, Uvicorn 0.47.0+, Pydantic 2.13.2+, Python 3.14.5+ / Documentation accuracy / none -->

> **Versi Dokumen**: 4.0.0 (Version Accurate) | **Pembaruan Terakhir**: Juli 2026
> **Framework**: FastAPI `0.136+` | **ASGI Server**: Uvicorn `0.47+` | **Runtime**: Python 3.14+
> **Serialisasi**: `orjson` 3.11+ (Rust-based JSON)

Dokumen ini adalah referensi teknis **otoritatif** dan **exhaustif** untuk pengembangan API di CNIAP versi 2.2.0.

---

## 1. Spesifikasi Versi Runtime (Q1 2026)

| Komponen | Versi Aktual | Fungsi |
| :--- | :--- | :--- |
| **FastAPI** | `0.136.1+` | Web framework async-first |
| **Uvicorn** | `0.47.0+` | ASGI server dengan HTTP/2 support |
| **Pydantic** | `2.13.2+` | Data validation (Rust core) |
| **Pydantic-Settings** | `2.13.1+` | Configuration management |
| **ORJSON** | `3.11.7+` | JSON serialization 10-20x lebih cepat |
| **HTTPX** | `0.28.1+` | Async HTTP client |

---

## 2. Arsitektur & Konfigurasi Runtime

### 2.1 ASGI & Server Worker
FastAPI berjalan di atas standar ASGI. Di produksi, gunakan **Gunicorn** sebagai Process Manager.

```bash
# Command Start Production
exec gunicorn app.main:app \
    --workers 4 \
    --worker-class uvicorn.workers.UvicornWorker \
    --bind 0.0.0.0:8000 \
    --keep-alive 5 \
    --timeout 120 \
    --access-logfile - \
    --error-logfile -
```

**Rumus Worker**: `(2 x CPU_CORES) + 1`

### 2.2 Serialisasi Ultra-Cepat (`ORJSON`)
CNIAP mewajibkan `ORJSONResponse` sebagai default untuk performa maksimal.

```python
from fastapi import FastAPI
from fastapi.responses import ORJSONResponse

app = FastAPI(
    default_response_class=ORJSONResponse,
    title="CNIAP Enterprise API",
    version="2.2.0",
)
```

---

## 3. Manajemen Siklus Hidup (Lifespan Events)

Gunakan context manager `lifespan` (bukan `startup`/`shutdown` yang deprecated).

```python
from contextlib import asynccontextmanager
from fastapi import FastAPI
from redis.asyncio import Redis
from app.core.database import engine

@asynccontextmanager
async def lifespan(app: FastAPI):
    # === STARTUP ===
    app.state.redis = Redis.from_url("redis://localhost:6379", decode_responses=True)
    async with engine.begin() as conn:
        await conn.run_sync(lambda _: print("✅ Database Connected"))
    print("✅ Application Started")
    
    yield  # Aplikasi berjalan
    
    # === SHUTDOWN ===
    await app.state.redis.aclose()
    await engine.dispose()
    print("🛑 Application Shutdown Complete")

app = FastAPI(lifespan=lifespan)
```

---

## 4. Dependency Injection (DI) Tingkat Lanjut

### 4.1 Class-Based Dependencies (Service Layer Pattern)
```python
from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db

class UserService:
    def __init__(self, session: AsyncSession = Depends(get_db)):
        self.session = session

    async def get_user_by_id(self, user_id: int) -> User | None:
        return await self.session.get(User, user_id)

# Penggunaan di Router
@router.get("/{user_id}")
async def get_user(
    user_id: int, 
    service: UserService = Depends()
) -> UserResponse:
    user = await service.get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user
```

### 4.2 Yield Dependencies (Resource Cleanup)
```python
async def get_audit_logger(request: Request):
    logger = AuditLogger(request.state.request_id)
    yield logger
    await logger.flush()  # Cleanup setelah request selesai
```

---

## 5. Middleware & Security Headers

### 5.1 Performance Logging Middleware
```python
import time
from starlette.middleware.base import BaseHTTPMiddleware

class PerformanceMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        start = time.perf_counter()
        response = await call_next(request)
        duration = time.perf_counter() - start
        
        response.headers["X-Process-Time"] = f"{duration:.4f}"
        
        if duration > 1.0:
            logger.warning(f"SLOW: {request.method} {request.url.path} took {duration:.2f}s")
        
        return response
```

### 5.2 Security Headers (Wajib)
```python
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    TrustedHostMiddleware, 
    allowed_hosts=["api.cniap.id", "localhost"]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://dashboard.cniap.id"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
```

---

## 6. Validasi Data (Pydantic 2.12+)

### 6.1 Model Configuration
```python
from pydantic import BaseModel, ConfigDict, Field

class UserResponse(BaseModel):
    model_config = ConfigDict(
        from_attributes=True,
        populate_by_name=True,
        str_strip_whitespace=True,
        json_schema_extra={"example": {"id": 1, "email": "user@example.com"}}
    )

    id: int
    email: str
    full_name: str = Field(alias="name")
    hashed_password: str = Field(exclude=True)  # Tidak di-serialize
```

### 6.2 Custom Validators
```python
from pydantic import field_validator

class DeviceCreate(BaseModel):
    mac_address: str

    @field_validator("mac_address")
    @classmethod
    def normalize_mac(cls, v: str) -> str:
        return v.replace("-", ":").upper()
```

---

## 7. Global Exception Handling

### Standar Response Error
```json
{
  "error": "RESOURCE_NOT_FOUND",
  "message": "User dengan ID 123 tidak ditemukan.",
  "request_id": "a1b2-c3d4",
  "timestamp": "2026-01-04T09:00:00Z"
}
```

### Implementasi Handler
```python
from fastapi import Request, status
from fastapi.responses import ORJSONResponse

class AppException(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400):
        self.code = code
        self.message = message
        self.status_code = status_code

@app.exception_handler(AppException)
async def app_exception_handler(request: Request, exc: AppException):
    return ORJSONResponse(
        status_code=exc.status_code,
        content={
            "error": exc.code,
            "message": exc.message,
            "request_id": getattr(request.state, "request_id", None),
            "timestamp": datetime.utcnow().isoformat()
        }
    )
```

---

## 8. Referensi Eksternal

*   [FastAPI 0.128+ Documentation](https://fastapi.tiangolo.com/)
*   [Pydantic V2 Migration Guide](https://docs.pydantic.dev/latest/migration/)
*   [Uvicorn Settings](https://www.uvicorn.org/settings/)
