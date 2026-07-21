# Referensi Lingkungan Run-time Python (Python Runtime)

<!-- 2026-07-20 / Update python and dependencies versions / Aligned with current stack: Python 3.14.5, FastAPI >=0.136.1, SQLAlchemy 2.0.49, Pydantic >=2.13.2 / Documentation accuracy / none -->

> **Versi Dokumen**: 4.0.0 (Version Accurate) | **Pembaruan Terakhir**: Juli 2026
> **Teknologi**: Python `3.14.5+` | **Package Manager**: `uv` (Astral)
> **Framework**: FastAPI `0.136+` | **ORM**: SQLAlchemy `2.0.49+`

Dokumen ini adalah referensi teknis definitif untuk instalasi, konfigurasi, optimasi, dan aspek internal run-time Python yang digunakan dalam sistem CNIAP versi 2.2.0.

---

## 1. Spesifikasi Versi Wajib (Verified Q1 2026)

| Komponen | Versi Minimum | Catatan |
| :--- | :--- | :--- |
| **Python** | `3.14.5` | Wajib. JIT compiler and performance optimizations. |
| **FastAPI** | `0.136.1` | Fully async, Pydantic v2 native. |
| **Pydantic** | `2.13.2` | Rust-core validation. |
| **SQLAlchemy** | `2.0.49` | Async 2.0 style. |
| **Uvicorn** | `0.47.0` | ASGI server dengan HTTP/2. |
| **ORJSON** | `3.11.7` | JSON serialization ultra-cepat. |
| **Alembic** | `1.18.4` | Database migrations. |
| **asyncpg** | `0.31.0` | PostgreSQL async driver. |
| **Redis** | `7.2.1` | Python Redis client (async). |

### 1.1 Internals Python 3.14
Python 3.14 membawa peningkatan signifikan:
*   **PEP 744 (JIT Compiler)**: JIT compiler eksperimental untuk peningkatan performa hingga 2x pada hot paths.
*   **PEP 703 (Free-threaded CPython)**: Build eksperimental tanpa GIL (opsional).
*   **Improved Error Messages**: Tracebacks yang lebih presisi dan informatif.
*   **`typing` improvements**: Sintaks generik yang lebih bersih.

---

## 2. Virtual Environment & Package Manager (`uv`)

Kami menggunakan **`uv`** (ditulis dalam Rust) untuk kecepatan 10-100x dibanding pip/venv konvensional.

### 2.1 Operasi Dasar
```bash
# Inisialisasi Environment (uv otomatis membuat .venv)
uv sync

# Aktivasi (jika perlu manual)
source .venv/bin/activate

# Instalasi Dependensi
uv sync                # Sinkronkan dengan uv.lock
uv add <package>       # Tambah package ke produksi
uv add --dev <package> # Tambah package untuk development

# Update semua dependensi
uv lock --upgrade
uv sync
```

### 2.2 Pengelolaan Toolchain
```bash
# Mengunci versi Python untuk proyek (file .python-version)
uv python pin 3.14.5

# Menjalankan script ephemeral (tanpa install permanen)
uv run --with requests scripts/probe.py
```

---

## 3. Struktur Proyek & Konvensi File

```
backend/
├── app/                  # Kode sumber utama
│   ├── main.py           # Entry point FastAPI
│   ├── core/             # Shared logic (DB, Config, Security)
│   │   ├── config.py     # Pydantic Settings
│   │   ├── database.py   # Engine & SessionLocal
│   │   └── security.py   # JWT, Argon2id
│   ├── domains/          # Business logic per modul (DDD)
│   │   ├── identity/     # User, Auth, RBAC
│   │   ├── network/      # Devices, Topology
│   │   ├── billing/      # Vouchers, Transactions
│   │   └── analytics/    # Reports, Dashboards
│   └── api/              # Layer routing API
│       ├── deps.py       # Dependency Injection
│       └── v1/           # Versioned endpoints
├── tests/                # Unit & Integration tests
│   ├── unit/
│   ├── integration/
│   └── conftest.py       # Pytest fixtures
├── alembic/              # Database migrations
│   ├── versions/
│   └── env.py
├── pyproject.toml        # Konfigurasi proyek (Single Source)
├── uv.lock               # Dependency lock file (Auto-generated)
└── .env                  # Environment variables (JANGAN di-commit)
```

---

## 4. Manajemen Memori & Garbage Collection (GC)

### 4.1 Mekanisme GC Python 3.14
Python menggunakan **Reference Counting** dan **Generational GC** dengan optimasi di versi 3.14.

### 4.2 Tuning GC untuk High-Load System
```python
import gc

# Naikkan threshold agar scan tidak terlalu sering
gc.set_threshold(1000, 15, 15)

# Untuk layanan long-running, pertimbangkan:
# - Gunakan object pooling untuk menghindari alokasi berlebih
# - Monitor dengan `gc.get_stats()` untuk analisis
```

---

## 5. Profiling, Logging, & Observability

### 5.1 Alat Profiling Wajib
| Alat | Tujuan | Perintah |
| :--- | :--- | :--- |
| **cProfile** | Profiling waktu eksekusi | `python -m cProfile -s cumtime main.py` |
| **Memray** | Profiling memori (detail) | `memray run main.py` |
| **Py-Spy** | Sampling profiler (low overhead) | `py-spy record -o prof.svg -- python main.py` |
| **VizTracer** | Visualisasi alur async | `viztracer main.py` |

### 5.2 Standar Logging (Structured JSON)
```python
import logging
import json
from datetime import datetime

class JSONFormatter(logging.Formatter):
    def format(self, record):
        return json.dumps({
            "timestamp": datetime.utcnow().isoformat(),
            "level": record.levelname,
            "message": record.getMessage(),
            "module": record.module,
            "request_id": getattr(record, "request_id", None)
        })
```

---

## 6. Aturan Type Hinting & Konvensi Kode

### 6.1 Type Hinting (Wajib 100%)
Semua fungsi harus memiliki type hints lengkap. Gunakan sintaks Python 3.10+ (`|` untuk Union).
```python
def get_user(id: int) -> User | None:
    ...

def process_items[T](items: list[T]) -> list[T]:  # PEP 695 generics
    ...
```

### 6.2 Konkurensi Model
*   **Asyncio**: Untuk operasional I/O utama (DB, API, Network).
*   **Multiprocessing**: Untuk tugas CPU-heavy (via `ProcessPoolExecutor`).
*   **DILARANG**: Library sinkron yang memblokir event loop.

---

## 7. Environment Variables (`.env`) & Konfigurasi

Semua konfigurasi runtime disuntikkan via `.env` dan dibaca menggunakan `Pydantic Settings`.

```env
# .env (JANGAN COMMIT!)
ENVIRONMENT=production
DEBUG=false
DATABASE_URL=postgresql+asyncpg://user:pass@host:5432/cniap_db
REDIS_URL=redis://:password@host:6379/0
SECRET_KEY=your-256-bit-secret-here
JWT_ALGORITHM=HS256
JWT_EXPIRE_MINUTES=60
```

---

## 8. Referensi Eksternal

*   [Python 3.14 What's New](https://docs.python.org/3.14/whatsnew/3.14.html)
*   [UV Official Documentation](https://docs.astral.sh/uv/)
*   [FastAPI 0.128+ Changelog](https://fastapi.tiangolo.com/release-notes/)
