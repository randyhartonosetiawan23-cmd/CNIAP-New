# Desain Database (Database Design)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Author**: CNIAP Database Team

---

Skema basis data CNIAP dirancang untuk **Integritas**, **Performa**, dan **Skalabilitas** menggunakan PostgreSQL 16 dengan ekstensi TimescaleDB.

---

## 1. Konvensi Penamaan (Naming Conventions)
*   **Tabel**: `snake_case` plural (contoh: `users`, `audit_logs`, `network_devices`).
*   **Kolom**: `snake_case` (contoh: `first_name`, `created_at`).
*   **Primary Key**: Selalu `id` (Integer/BigInt Auto Increment) untuk performa join internal.
*   **Foreign Key**: `[singular_table]_id` (contoh: `user_id`, `role_id`).
*   **Indexes**: `idx_[table]_[column]` atau `uq_[table]_[column]` untuk Unique.

---

## 1. Konvensi Penamaan (Naming Conventions)
*   **Tabel**: `snake_case` plural (contoh: `users`, `audit_logs`, `network_devices`).
*   **Kolom**: `snake_case` (contoh: `first_name`, `created_at`).
*   **Primary Key**: Selalu `id` (Integer/BigInt Auto Increment) untuk performa join internal.
*   **Foreign Key**: `[singular_table]_id` (contoh: `user_id`, `role_id`).
*   **Indexes**: `idx_[table]_[column]` atau `uq_[table]_[column]` untuk Unique.

---

## 2. Pilihan Arsitektur (Architecture Decisions)

### Mengapa SQLModel?
Kami memilih **SQLModel** karena menyatukan SQLAlchemy (ORM) dan Pydantic (Validation).
- **Manfaat**: Tidak perlu menduplikasi kelas `UserDB` dan `UserSchema`. Satu kelas mendefinisikan Tabel dan output API.

### Strategi Indexing
Performa sangat krusial untuk tabel Accounting yang tumbuh hingga jutaan baris.

| Table | Column | Index Type | Reason |
|-------|--------|------------|--------|
| `accounting_log` | `acctsessionid` | Hash | Pencarian duplikat cepat O(1). |
| `accounting_log` | `acctstarttime` | B-Tree | Query rentang waktu ("Usage last month"). |
| `users` | `username` | Unique | Pencarian login. |

---

## 3. Diagram Hubungan Entitas (ER Diagram)

```mermaid
erDiagram
    %% Core Users & Auth
    User ||--o{ Role : "assigned"
    User {
        uuid id PK
        string username
        string password_hash
        string full_name
        string email
        string phone_number
        boolean is_active
        datetime created_at
    }
    
    Role {
        uuid id PK
        string name "admin, operator, user"
        json permissions
    }

    %% Network & Topology
    Router ||--o{ NAS : "manages"
    Router {
        uuid id PK
        string hostname
        inet ip_address
        string vendor "Mikrotik, Cisco"
        string location
    }
    
    NAS {
        uuid id PK
        inet ip_address
        string secret
        string nas_identifier
        string shortname
    }

    %% IP Address Management
    Pool ||--o{ PosedIP : "contains"
    Pool {
        uuid id PK
        string name
        cidr network
    }
    
    PosedIP {
        uuid id PK
        inet ip_address
        string status "available, lease, reserved"
        uuid user_id FK
    }

    %% RADIUS / AAA
    User ||--o{ RadiusCheck : "has attributes"
    User ||--o{ RadiusReply : "gets attributes"
    
    RadiusCheck {
        uuid id PK
        uuid user_id FK
        string attribute
        string op
        string value
    }
    
    RadiusReply {
        uuid id PK
        uuid user_id FK
        string attribute
        string op
        string value
    }
    
    NAS ||--o{ RadiusAccounting : "logs usage"
    RadiusAccounting {
        uuid id PK
        uuid user_id FK
        uuid nas_id FK
        datetime acct_start_time
        datetime acct_stop_time
        bigint acct_input_octets
        bigint acct_output_octets
        string acct_terminate_cause
        string framed_ip_address
    }

    %% Billing & Plans
    Plan ||--o{ User : "subscribed to"
    Plan {
        uuid id PK
        string name
        decimal price
        integer speed_limit_up
        integer speed_limit_down
        integer duration_days
    }
    
    Invoice ||--o{ Transaction : "paid by"
    User ||--o{ Invoice : "receives"
    
    Invoice {
        uuid id PK
        uuid user_id FK
        decimal amount
        string status "paid, pending, overdue"
        datetime due_date
    }
```

---

## 4. Modul Skema Inti

### A. Identitas (Identity Module)
*   **`users`**: Tabel sentral pengguna. Menyimpan profile, hash password, status.
*   **`roles`**: Definisi peran (Admin, Staff, Student).
*   **`permissions`**: Hak akses granular (Resource + Action).
*   **`role_permissions`**: Tabel pivot Many-to-Many.

### B. Infrastruktur (Infrastructure Module)
*   **`network_devices`**: Inventaris perangkat (IP, MAC, Vendor, Lokasi).
*   **`interfaces`**: Detail port per perangkat.
*   **`vlans`**: Daftar VLAN jaringan.

### C. Billing (Billing Module)
*   **`packages`**: Definisi produk paket internet (Waktu/Kuota).
*   **`vouchers`**: Kode unik untuk akses (Generated).
*   **`transactions`**: Riwayat pembelian dan status pembayaran.

### D. Audit & Logs (Observability)
*   **`audit_logs`**: Log aktivitas manusia (Immutable append-only).
    *   Kolom: `actor_id`, `action`, `target_resource`, `changes` (JSONB), `ip_address`, `timestamp`.
*   **`user_session_events`**: Stream log perangkat dan aktivitas user (TimescaleDB Hypertable).
*   **`radacct`**: Data accounting RADIUS (TimescaleDB Hypertable).

---

## 3. Optimasi TimescaleDB (Time-Series)

Data berukuran besar dan berbasis waktu menggunakan **TimescaleDB Hypertables** untuk performa ingesi tinggi dan query cepat:

1.  **Hypertables**: Tabel `radacct` dan `user_session_events` dipartisi secara otomatis berdasarkan kolom `timestamp`.
2.  **Compression Policy**: 
    *   Data lama ( > 3 hari) dikompresi secara otomatis (`segmentby` username/device).
    *   Mengurangi penggunaan storage hingga **90-95%**.
3.  **Retention Policy**: 
    *   Data mentah (raw logs) dihapus otomatis setelah **90 hari** untuk menjaga efisiensi disk.
    *   Rekap harian (Analytics) dipertahankan permanen untuk audit.
4.  **Continuous Aggregates**:
    *   `radacct_hourly_usage`: Pra-kalkulasi penggunaan bandwidth per jam per user. Digunakan untuk Quota Daily.
    *   `radacct_daily_usage`: Pra-kalkulasi harian. Digunakan untuk Quota Monthly.
    *   **Refresh Policy**: Otomatis setiap 1 jam untuk data terbaru (bucket 1 jam terakhir).

## 4. Strategi Indexing & JSONB

1.  **Indexing**:
    *   Index B-Tree standar pada Foreign Keys.
    *   Index **GIN** pada kolom JSONB (`details`, `config`) untuk pencarian cepat.
    *   Index Parsial (`WHERE deleted_at IS NULL`) untuk query data aktif.
2.  **JSONB Usage**: Digunakan untuk data fleksibel seperti konfigurasi widget atau detail teknis perangkat yang bervariasi antar vendor.

---

> *"Data matures like wine, applications like fish."* — James Governor
