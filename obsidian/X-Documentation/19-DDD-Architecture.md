# Standar Arsitektur & Rekayasa Perangkat Lunak Integral (Integral Engineering Standards)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Author**: CNIAP Architecture Team

---

> **Dokumen Standar Teknis**
> *   **Paradigma**: Pragmatic Domain-Driven Design (DDD) & Clean Architecture
> *   **Prinsip**: SOLID, DRY, KISS, YAGNI, 12-Factor App
> *   **Bahasa**: Python 3.13 (Strict Typing, Nornir Automation), Rust (Packet Engine), Go (High-Scale Polling)

Dokumen ini adalah "Hukum Tertulis" untuk setiap baris kode yang masuk ke dalam repositori CNIAP. Pelanggaran terhadap standar ini akan menyebabkan penolakan PR secara otomatis.

---

## 1. Arsitektur Tingkat Tinggi: Vertical Slicing

Kita meninggalkan arsitektur berlapis horizontal (Layered Monolith: `Controllers` -> `Services` -> `Models`) yang cenderung menyebabkan *Spaghetti Code*. Sebagai gantinya, kita menggunakan **Vertical Slicing**.

### 1.1 Struktur Direktori Domain
Setiap fitur bisnis adalah modul mandiri (*self-contained module*).

```
backend/app/
├── domains/                  # 🟢 DOMAIN LAYER (Vertical Slices)
│   ├── identity/             # Fitur: Manajemen User & Auth
│   │   ├── __init__.py
│   │   ├── identity_api.py   # Gateway (FastAPI Routers)
│   │   ├── services/         # Logika Bisnis (Use Cases)
│   │   │   ├── auth_service.py
│   │   │   └── user_service.py
│   │   ├── models/           # Entitas Database (SQLAlchemy)
│   │   │   └── user_model.py
│   │   └── schemas/          # Kontrak Data (Pydantic DTO)
│   │       └── user_schema.py
│   │
│   ├── billing/              # Fitur: Keuangan & Voucher
│   └── monitoring/           # Fitur: Dashboard & Alert
│
├── core/                     # 🟡 INFRASTRUCTURE LAYER (Shared Kernel)
│   ├── database.py           # Koneksi DB
│   ├── config.py             # Env Vars
│   ├── security/             # Hashing, JWT utils
│   └── exceptions.py         # Global Error Handlers
│
└── api/                      # 🔴 INTERFACE LAYER
    └── v1/
        └── router.py         # Agregator Router Domain
```

---

## 2. Detail Implementasi Pola Desain (Design Patterns)

### 2.1 Service Layer Pattern (Logika Bisnis)
Service adalah satu-satunya tempat di mana logika bisnis berada.
*   **Aturan**:
    *   Service **TIDAK BOLEH** mengembalikan model database raw (SQLAlchemy) ke Controller. Harus dikonversi ke Pydantic Schema.
    *   Service **TIDAK BOLEH** bergantung pada `Request` atau `Response` HTTP object.
    *   Service harus *Stateless*.

```python
# ✅ CONTOH BENAR
class AuthService:
    def __init__(self, repo: UserRepository):
        self.repo = repo

    async def authenticate(self, email: str, password: str) -> TokenSchema:
        user = await self.repo.get_by_email(email)
        if not user or not verify_password(password, user.password_hash):
            # Service melempar Exception logis, bukan HTTP Exception langsung
            raise InvalidCredentialsError()
        
        # Logika Bisnis: Update last login
        await self.repo.update_last_login(user.id)
        
        return create_token(user)

# ❌ CONTOH SALAH
async def login_logic(db: Session, request: Request):
    form = await request.form() # Service tidak boleh tahu tentang HTTP form
    user = db.query(User).filter(...) 
    if not user:
        raise HTTPException(404) # Service jangan raise HTTP error
```

### 2.2 Repository Pattern (Abstraksi Data)
Repository mengisolasi logika bisnis dari detail query database SQL.
*   **Tujuan**: Memudahkan testing (Mock Repository) dan penggantian DB di masa depan.
*   **Implementasi**: Gunakan `select()`, `insert()`, `update()` gaya SQLAlchemy 2.0.

### 2.3 Dependency Injection (DI)
Gunakan fitur `Depends` FastAPI secara ekstensif untuk menyuntikkan ketergantungan.

```python
# app/domains/identity/dependencies.py
async def get_auth_service(
    session: AsyncSession = Depends(get_db_session)
) -> AuthService:
    repo = UserRepository(session)
    return AuthService(repo)

# app/domains/identity/identity_api.py
@router.post("/login")
async def login(
    data: LoginRequest,
    service: AuthService = Depends(get_auth_service) # Injeksi Otomatis
):
    return await service.authenticate(data.email, data.password)
```

---

## 3. Standar Clean Code (Kode Bersih)

### 3.1 Penamaan (Naming)
*   **Variables**: `snake_case`. Deskriptif. `user_list` ✅, `ul` ❌, `data` ❌.
*   **Classes**: `PascalCase`. Kata benda. `UserManager` ✅, `ManageUser` ❌.
*   **Functions**: `snake_case`. Kata kerja. `get_user_by_id` ✅, `user_id` ❌.
*   **Constants**: `UPPER_SNAKE_CASE`. `MAX_RETRY_COUNT`.

### 3.2 Tipe Data (Type Hinting)
Python di CNIAP adalah **Strictly Typed**.
*   Semua fungsi **WAJIB** memiliki type hint untuk argumen dan return value.
*   Gunakan `Optional[T]` atau `T | None` untuk nilai yang bisa null.
*   Gunakan `models.User` bukan `Any`. `Any` dilarang kecuali terpaksa.

```python
# ✅ BENAR
def calculate_discount(price: Decimal, rate: float) -> Decimal:
    ...

# ❌ SALAH (Akan gagal di CI/Mypy)
def calculate_discount(price, rate):
    ...
```

### 3.3 Penanganan Error (Error Handling)
*   Jangan gunakan `try-except: pass` (Silent Failure).
*   Tangkap Exception spesifik (`ValueError`), bukan `Exception` umum.
*   Gunakan Custom Exception (`UserNotFoundError`) yang dipetakan ke HTTP Status Code di middleware global.

---

## 4. Prinsip SOLID dalam Konteks CNIAP

### Single Responsibility Principle (SRP)
Satu kelas/modul hanya punya satu alasan untuk berubah.
*   Pisahkan `UserSchema` (Validasi API) dari `UserModel` (Definisi Tabel DB). Jangan campur aduk.

### Open/Closed Principle (OCP)
Sistem harus terbuka untuk perluasan, tertutup untuk modifikasi.
*   Gunakan strategi pattern untuk Payment Gateway. Menambah gateway baru (misal: OVO) cukup dengan membuat kelas baru `OvoGateway` tanpa mengedit kode inti `PaymentService`.

### Interface Segregation Principle (ISP)
Klien tidak boleh bergantung pada metode yang tidak mereka gunakan.
*   Pecah interface besar `StorageService` menjadi `ReadableStorage` dan `WritableStorage` jika sebagian klien hanya butuh baca.

---

## 5. Twelve-Factor App Compliance

1.  **Codebase**: 1 Repo Git, Deploy banyak.
2.  **Dependencies**: Semua list di `pyproject.toml` (Poetry) / `Cargo.toml`.
3.  **Config**: Semua di `.env` (Pydantic Settings), tidak ada hardcode konfig di `.py`.
4.  **Backing Services**: DB/Redis adalah resources yang bisa ditukar URL-nya.
5.  **Build, Release, Run**: Pipeline CI/CD memisahkan 3 tahap ini secara tegas.
6.  **Processes**: App Stateless. Share data via Redis/DB.
7.  **Port Binding**: App export HTTP port sendiri (Uvicorn).
8.  **Concurrency**: Scale out dengan menambah container process.
9.  **Disposability**: Startup cepat (<5s), Graceful Shutdown (SIGTERM handler).
10. **Dev/Prod Parity**: Pakai Docker Compose di dev yang identik dengan Prod.
11. **Logs**: Stream ke STDOUT (JSON Structure). Tidak tulis ke file lokal.
12. **Admin Processes**: Migrasi DB (`alembic upgrade`) jalan sebagai *One-off process* saat deploy.

---

> *"Code is read much more often than it is written."* — Guido van Rossum
