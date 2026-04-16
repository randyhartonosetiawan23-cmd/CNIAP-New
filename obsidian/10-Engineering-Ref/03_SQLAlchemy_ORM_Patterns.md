# Referensi Lengkap Pola ORM SQLAlchemy (Async)

> **Versi Dokumen**: 4.0.0 (Version Accurate) | **Pembaruan Terakhir**: Januari 2026
> **Library**: SQLAlchemy `2.0.45+` | **SQLModel**: `0.0.31+`
> **Driver**: `asyncpg` 0.31+ | **Database**: PostgreSQL 16+

Dokumen ini adalah referensi definitif untuk interaksi database di CNIAP versi 2.2.0.

---

## 1. Spesifikasi Versi Teknologi (Q1 2026)

| Komponen | Versi Aktual | Fungsi |
| :--- | :--- | :--- |
| **SQLAlchemy** | `2.0.45+` | Core ORM engine |
| **SQLModel** | `0.0.31+` | SQLAlchemy + Pydantic integration |
| **asyncpg** | `0.31.0+` | PostgreSQL async driver |
| **Alembic** | `1.17.2+` | Database migrations |
| **greenlet** | `3.3.0+` | Async context support |

---

## 2. Konfigurasi Engine & Connection Pooling

### 2.1 `create_async_engine` (Production Tuned)
```python
from sqlalchemy.ext.asyncio import create_async_engine

engine = create_async_engine(
    url=settings.DATABASE_URL,
    # === POOLING SETTINGS ===
    pool_size=20,             # Koneksi standby yang tetap terbuka
    max_overflow=10,          # Koneksi tambahan saat beban puncak
    pool_timeout=30,          # Timeout jika pool penuh
    pool_recycle=1800,        # Daur ulang setiap 30 menit
    pool_pre_ping=True,       # Health check sebelum digunakan
    
    # === DEBUGGING (Development Only) ===
    echo=settings.DEBUG,
    echo_pool=settings.DEBUG,
)
```

### 2.2 Session Factory
```python
from sqlalchemy.ext.asyncio import async_sessionmaker, AsyncSession

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    autoflush=False,        # Manual flush
    expire_on_commit=False, # WAJIB untuk async
)

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
```

---

## 3. Strategi Penguncian (Locking)

### 3.1 Pessimistic Locking (`SELECT FOR UPDATE`)
```python
from sqlalchemy import select

async def allocate_resource(session: AsyncSession, resource_id: int):
    async with session.begin():
        stmt = (
            select(Resource)
            .where(Resource.id == resource_id)
            .with_for_update(nowait=True)  # Langsung error jika locked
        )
        result = await session.execute(stmt)
        resource = result.scalar_one()
        
        # Operasi aman
        resource.allocated = True
        return resource
```

### 3.2 Optimistic Locking (Versioning)
```python
from sqlalchemy.orm import Mapped, mapped_column

class Config(Base):
    __tablename__ = "configs"
    
    id: Mapped[int] = mapped_column(primary_key=True)
    data: Mapped[dict] = mapped_column(JSONB)
    version_id: Mapped[int] = mapped_column(default=1)

    __mapper_args__ = {
        "version_id_col": version_id
    }
```

---

## 4. Optimasi Query

### 4.1 Eager Loading (Mencegah N+1)
```python
from sqlalchemy.orm import selectinload, joinedload

stmt = (
    select(User)
    .options(
        joinedload(User.role),          # JOIN (1-to-1)
        selectinload(User.transactions) # IN query (1-to-M)
    )
    .where(User.is_active == True)
)
```

### 4.2 Partial Columns Loading
```python
from sqlalchemy.orm import defer, load_only

# Hanya load kolom tertentu
stmt = select(Device).options(
    load_only(Device.id, Device.name, Device.ip_address)
)

# Defer kolom besar
stmt = select(AuditLog).options(
    defer(AuditLog.raw_payload)
)
```

---

## 5. Bulk Operations

### 5.1 Bulk Insert
```python
from sqlalchemy import insert

async def bulk_create_logs(session: AsyncSession, logs: list[dict]):
    stmt = insert(AccessLog).values(logs)
    await session.execute(stmt)
    await session.commit()
```

### 5.2 Bulk Update
```python
from sqlalchemy import update

async def deactivate_expired_vouchers(session: AsyncSession):
    stmt = (
        update(Voucher)
        .where(Voucher.expires_at < datetime.utcnow())
        .values(is_active=False)
    )
    result = await session.execute(stmt)
    await session.commit()
    return result.rowcount
```

---

## 6. PostgreSQL-Specific Features

### 6.1 JSONB Queries
```python
from sqlalchemy.dialects.postgresql import JSONB

class Device(Base):
    attributes: Mapped[dict] = mapped_column(JSONB)

# Query nested JSON
stmt = select(Device).where(
    Device.attributes["firmware"]["version"].astext == "1.2.3"
)
```

### 6.2 Array Operations
```python
from sqlalchemy.dialects.postgresql import ARRAY

class Policy(Base):
    allowed_ips: Mapped[list[str]] = mapped_column(ARRAY(String))

# Check if value in array
stmt = select(Policy).where(
    Policy.allowed_ips.contains(["192.168.1.0/24"])
)
```

---

## 7. Alembic Migrations

### 7.1 Membuat Migrasi
```bash
alembic revision --autogenerate -m "add users table"
alembic upgrade head
alembic downgrade -1  # Rollback satu step
```

### 7.2 Best Practices
*   **Selalu review autogenerate**: Alembic tidak selalu menangkap semua perubahan.
*   **Squash migrations**: Gabungkan migrasi lama setelah production stable.
*   **Data migrations**: Pisahkan schema migration dari data migration.

---

## 8. Referensi Eksternal

*   [SQLAlchemy 2.0 Documentation](https://docs.sqlalchemy.org/en/20/)
*   [SQLModel Documentation](https://sqlmodel.tiangolo.com/)
*   [asyncpg Performance](https://magicstack.github.io/asyncpg/)
