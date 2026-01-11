# Arsitektur & Spesifikasi Modul Backend (Backend Specification)

> **Komponen**: Python FastAPI Core
> **Versi Python**: 3.12+
> **Peran**: Orkestrator Logika Bisnis & API Gateway
> **Lokasi**: `/backend/app/domains/`

Dokumen ini membedah struktur internal layanan backend CNIAP, menjelaskan tanggung jawab, ketergantungan, dan detail teknis setiap domain bisnis.

---

## 1. Peta Domain & Tanggung Jawab (Domain Map)

Setiap folder di dalam `app/domains/` mewakili *Bounded Context* sesuai prinsip DDD.

| Domain | Kode Path | Tanggung Jawab Utama | Interaksi Keluar |
| :--- | :--- | :--- | :--- |
| **Identity** | `domains/identity` | Auth (JWT), Manajemen User, RBAC, Profiling. | Mengirim event `user.created` |
| **Billing** | `domains/billing` | Voucher, Paket Internet, Integrasi Payment Gateway. | Memanggil `Radius` untuk aktivasi, `Identity` untuk user. |
| **Radius** | `domains/radius` | Konfigurasi AAA, NAS (Network Access Server), User Groups. | Mengirim config ke `Go Engine` via RabbitMQ. |
| **Topology** | `domains/topology` | Peta Jaringan, Manajemen Node/Link, Geo-tagging. | Membaca status dari `Monitoring`. |
| **Analytics** | `domains/analytics` | Agregasi Data Laporan, Dashboard Widgets. | Membaca data historis `TimescaleDB`. |
| **Support** | `domains/support` | Tiket Bantuan, FAQ, Notifikasi Sistem. | Mengirim Email. |

---

## 2. Detail Spesifikasi Domain

### 2.1 Domain Identity (Core)

Fondasi keamanan sistem. Tidak ada domain lain yang boleh mengakses tabel user secara langsung; harus melalui Service Interface domain ini.

* **Service Kunci**:
  * `AuthService`: Menangani Login, Refresh Token, MFA Challenge.
  * `UserService`: CRUD User, Reset Password, Update Profile.
  * `PermissionService`: Resolusi hak akses RBAC dinamis.
* **Model Data Penting**:
  * `User`: `id` (UUID), `email`, `password_hash`, `is_active`.
  * `Role`: `name` (e.g., "NetworkAdmin"), `level`.
* **Keamanan Khusus**:
  * Rate limiting agresif pada endpoint login.
  * Audit logging wajib untuk setiap perubahan role.

### 2.2 Domain Billing (Monetization)

Menangani aspek keuangan dan hak akses internet berbayar.

* **Alur Kerja Voucher**:
    1. Admin generate batch voucher -> `VoucherService`.
    2. User input kode -> Verifikasi validitas & status (belum dipakai).
    3. Aktivasi -> `RadiusService.provision_user()` dipanggil.
* **Integrasi Payment (Midtrans)**:
  * Menggunakan pola *Webhook Handler* dengan verifikasi Signature SHA-512.
  * Transaksi bersifat *Idempotent* (tahan terhadap pengiriman webhook ganda).

### 2.3 Domain Radius (Network Control)

Bertindak sebagai "Control Plane" untuk Radius Server.

* **Sinkronisasi Konfigurasi**:
  * MySQL Radius terpisah dari Postgres App.
  * Domain ini menyinkronkan data user app ke tabel `radcheck`, `radreply`, `radusergroup` di DB Radius.
* **CoA (Change of Authorization)**:
  * Jika kuota habis, domain ini mengirim pesan AMQP ke **Go Engine** untuk menembak paket disconnect ke NAS.

---

## 3. Komunikasi Antar Domain (Inter-Domain Communication)

Agar kode tidak "kusut" (High Coupling), komunikasi antar domain diatur ketat:

### Metode 1: Service Injection (Langsung - Synchronous)

Digunakan ketika hasil dibutuhkan segera.

* *Contoh*: Billing butuh data email user dari Identity.
* *Implementasi*: `BillingService` mengimpor `IdentityService` melalui Dependency Injection. Cek sirkular dependensi!

### Metode 2: Event Bus (Tidak Langsung - Asynchronous)

Digunakan untuk efek samping (*Side Effects*) yang tidak perlu ditunggu.

* *Contoh*: Setelah User Register, kirim Email Selamat Datang.
* *Implementasi*: `IdentityService` publish event `user.registered`. `NotificationService` subscribe ke event tersebut via `TaskIQ` / `RabbitMQ`.

---

## 4. Stack Pustaka Teknis (Key Libraries)

Daftar perpustakaan Python utama yang menopang arsitektur ini:

* **Web Framework**: `fastapi`, `uvicorn`, `gunicorn`.
* **Data Validation**: `pydantic` (v2), `pydantic-settings`.
* **ORM / Database**: `sqlalchemy` (v2, Async), `alembic` (Migrations), `asyncpg` (Driver).
* **Task Queue**: `taskiq`, `taskiq-aio-pika` (RabbitMQ broker).
* **Utility**: `pendulum` (Time), `python-jose` (JWT), `passlib` (Hashing), `tenacity` (Retries).
* **Testing**: `pytest`, `pytest-asyncio`, `httpx`, `polyfactory` (Model factories).

---

## 5. Prosedur Pengembangan Modul Baru

Jika Anda ingin menambahkan fitur baru (misal: Manajemen Aset Server):

1. Buat folder `domains/assets/`.
2. Definisikan `models.py` (Tabel).
3. Buat migrasi: `alembic revision --autogenerate -m "add asset module"`.
4. Tulis `schemas.py` (Input/Output API).
5. Implementasikan logika di `services/*.py`.
6. Ekspos via `assets_api.py` (Router).
7. Daftarkan router di `app/api/v1/router.py`.
8. **Wajib**: Tulis Unit Test di `tests/domains/assets/`.
