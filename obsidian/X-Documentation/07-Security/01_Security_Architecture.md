# Arsitektur Keamanan & Kepatuhan Integral (Integral Security Architecture & Compliance)

> **Dokumen Referensi Utama**
> *   **Versi**: 2.0 (Edisi Revisi Mendalam 2026)
> *   **Cakupan**: Seluruh Lapisan Teknis & Operasional
> *   **Standar**: NIST SP 800-207, OWASP ASVS 5.0, ISO/IEC 27001:2022

Dokumen ini menjabarkan implementasi teknis keamanan CNIAP secara komprehensif, melampaui konsep abstrak menuju detail konfigurasi dan mekanisme pertahanan konkret.

---

## 1. Filosofi Pertahanan: Defense in Depth (DiD)

Kami tidak mengandalkan satu tembok api ("hard outer shell"). Sebaliknya, kami menerapkan kontrol keamanan berlapis dengan asumsi bahwa setiap lapisan mungkin dapat ditembus.

### 1.1 Model Lapisan Pertahanan (Layered Defense Model)

| Layer | Kontrol Keamanan (Security Controls) | Teknologi Konkret |
| :--- | :--- | :--- |
| **Layer 0: Kernel (Hardware-Edge)** | Sub-ms Packet Filtering, DDoS Mitigation via XDP. | **eBPF (Go Shield)**, XDP Hook. |
| **Layer 1: Perimeter (Network Edge)** | DDoS Protection, Geo-Blocking, Rate Limiting, TLS Termination. | **Nginx WAF**, Cloudflare (Opsional), `iptables`. |
| **Layer 2: Network Internal** | Micro-segmentation, Virtual Private Cloud (VPC), Mutual TLS (mTLS). | **Docker Networks** (Isolated Bridges), WireGuard. |
| **Layer 3: Host/OS** | Kernel Hardening, SELinux/AppArmor, File Integrity Monitoring (FIM). | **Ubuntu 24.04 LTS**, `auditd`, Non-root Containers. |
| **Layer 4: Aplikasi (Logic)** | Input Validation, CSP, JWT Auth, RBAC, Safe Dependencies. | **Pydantic v2**, **Argon2id**, `pip-audit`. |
| **Layer 5: Data (Persistence)** | Encryption at Rest (AES-256), Column-level Encryption, Backup Encryption. | **PostgreSQL TDE**, `pgcrypto`, Restic. |
| **Layer 6: Manusia (Human)** | Phishing Resistant MFA, Security Awareness, Principle of Least Privilege. | **TOTP (RFC 6238)**, WebAuthn. |

---

## 2. Implementasi Arsitektur Zero Trust (NIST SP 800-207)

Prinsip dasar: *"Never Trust, Always Verify"*. Kepercayaan tidak pernah diberikan berdasarkan lokasi jaringan (misal: "di dalam LAN kantor").

### 2.1 Identitas sebagai Perimeter Baru (Identity-Defined Perimeter)
Setiap permintaan (request) API, baik dari frontend maupun antar-service, wajib diautentikasi.

*   **Mekanisme**: JSON Web Token (JWT) Asimetris (RS256).
*   **Validasi**: Gateway layanan memverifikasi tanda tangan digital JWT terhadap *Public Key* otoritas identitas.
*   **Rotasi Kunci**: Kunci privat dirotasi setiap 90 hari, dengan dukungan `kid` (Key ID) untuk transisi mulus.

### 2.2 Segmentasi Mikro (Micro-Segmentation) Konkret
Kami menggunakan Docker Networks terisolasi untuk membatasi radius ledakan (*Blast Radius*).

```yaml
# docker-compose.yml (Simplified Configuration)
networks:
  frontend_net:
    internal: false # Terekspos ke Nginx
  backend_net:
    internal: true  # Hanya Service API & Engine
  data_net:
    internal: true  # Terisolasi Total (Database)

services:
  database:
    networks:
      - data_net # DB tidak punya rute ke internet
  backend:
    networks:
      - backend_net
      - data_net # Backend adalah satu-satunya jembatan
  frontend:
    networks:
      - frontend_net
```

### 2.3 Kebijakan Akses Dinamis (Dynamic Access Policies)
Keputusan otorisasi memperhitungkan konteks (*Context-Aware*), bukan hanya peran statis.
*   **Skenario**: Admin login dari IP tidak dikenal pada jam 03:00 pagi.
*   **Respons Sistem**: Menolak akses meskipun password benar, atau memaksa tantangan MFA tambahan (`Step-Up Authentication`).

---

## 3. Standar OWASP & Mitigasi Teknis

### 3.1 OWASP Top 10 2025 (Ancaman Modern)

#### A01: Broken Access Control (BAC)
*   **Masalah**: Penyerang memanipulasi ID di URL (`/users/123`) untuk melihat data orang lain.
*   **Solusi Teknis (`ScopeGuard`)**:
    ```python
    # Dependency di FastAPI
    def enforce_ownership(
        resource_id: int, 
        user: CurrentUser
    ):
        resource = db.get(resource_id)
        # Cek: Apakah user pemilik resource? ATAU user adalah Super Admin?
        if resource.owner_id != user.id and not user.is_admin:
            raise PermissionDenied("Zero Trust Violation: Ownership check failed")
    ```

#### A02: Cryptographic Failures
*   **Masalah**: Penyimpanan password menggunakan hash lemah (MD5/SHA1) atau kunci enkripsi hardcoded.
*   **Solusi Teknis**:
    *   **Password Hashing**: `Argon2id` (Memory: 64MB, Iterations: 4, Parallelism: 2).
    *   **Data Sensitif**: Kunci AES-256-GCM disimpan di Vault terpisah, bukan di database.
    *   **Transport**: Memaksa TLS 1.3 dengan cipher suite terbatas (`TLS_AES_256_GCM_SHA384`).

#### A03: Injection (SQL & Command)
*   **Solusi Teknis**:
    *   **SQL**: Penggunaan **SQLAlchemy 2.0** secara eksklusif. Dilarang keras menggunakan `text()` atau raw SQL string formatting.
    *   **Command**: Fungsi `subprocess.run()` dibungkus dalam whitelist wrapper yang memvalidasi argumen terhadap regex ketat `^[a-zA-Z0-9_\-]+$`.

### 3.2 Kepatuhan OWASP ASVS 5.0 (Level 2)
Kami memverifikasi 150+ kontrol keamanan. Berikut adalah sorotan utama implementasi verifikasi:

| Kategori ASVS | Implementasi Teknis | Lokasi Kode |
| :--- | :--- | :--- |
| **V2 Authentication** | Rate Limiting pada endpoint login (5 attempts/min) menggunakan Redis Cell. | `app/core/security/rate_limit.py` |
| **V3 Session Mgmt** | Token disimpan di `Cookie` dengan flag `HttpOnly`, `Secure`, `SameSite=Strict`. | `app/api/deps.py` |
| **V5 Validasi Input** | Schema Pydantic melarang karakter kontrol berbahaya dan membatasi panjang string. | `app/schemas/*.py` |
| **V14 Konfigurasi** | Header keamanan diterapkan via Middleware (HSTS, CSP, X-Content-Type-Options). | `app/main.py` |

---

## 4. Keamanan Infrastruktur & Deployment

### 4.1 Hardening Nginx Reverse Proxy
Konfigurasi Nginx produksi kami telah dikeraskan untuk menahan serangan umum:

```nginx
# Header Keamanan Wajib
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; object-src 'none';" always;

# Sembunyikan Versi Server
server_tokens off;

# Buffer Overflow Protection
client_body_buffer_size 10K;
client_header_buffer_size 1k;
client_max_body_size 8m;
large_client_header_buffers 2 1k;

# Timeout untuk mencegah Slowloris Attack
client_body_timeout 12;
client_header_timeout 12;
keepalive_timeout 15;
send_timeout 10;
```

### 4.2 Manajemen Rahasia (Secrets Management)
Tidak pernah ada *credential* dalam kode (`git`).
1.  **Development**: File `.env` lokal (dimasukkan ke `.gitignore`).
2.  **Produksi**: Docker Swarm Secrets atau Kubernetes Secrets. Dimount sebagai file di `/run/secrets/`, bukan environment variable biasa (untuk mencegah bocor via `phpinfo` atau debug dump).

---

## 5. Audit, Logging & Monitoring (SIEM Ready)

### 5.1 Format Log Terstruktur
Semua log aplikasi dipancarkan dalam format **JSON** (Structure Logging) agar mudah di-parse oleh mesin (ELK Stack/Zabbix).

```json
{
  "timestamp": "2026-01-04T12:00:00Z",
  "level": "WARNING",
  "service": "backend-api",
  "event": "auth_failed",
  "user_ip": "203.0.113.1",
  "details": {
    "reason": "invalid_password",
    "attempt_count": 3
  },
  "trace_id": "a1b2c3d4e5"
}
```

### 5.2 Pencatatan Audit Tamper-Proof
Setiap aksi write (POST/PUT/DELETE) dicatat ke tabel `audit_logs`. Tabel ini didukung oleh pemicu database (Database Triggers) yang mencegah modifikasi (`UPDATE`) atau penghapusan (`DELETE`) baris log, menjadikannya *Append-Only Log* yang dapat diandalkan untuk forensik.

---

## 6. Prosedur Respons Insiden (IRP)

Jika pertahanan gagal, prosedur ini dijalankan:
1.  **Identifikasi**: Alert dari Zabbix (CPU Spike) atau User Report.
2.  **Isolasi**: Putuskan koneksi internet server, tapi jangan matikan (untuk dump memori).
3.  **Analisis**: Salin log ke server forensik terpisah. Periksa integritas file dengan `debsums`.
4.  **Eradikasi**: Patch celah keamanan, rotasi semua kunci API dan password admin.
5.  **Pemulihan**: Restore dari backup bersih terakhir.
6.  **Post-Mortem**: Tulis analisis akar masalah (RCA) dan perbarui aturan WAF/Code.

---

> *"Security is a state of mind, not a state of being. Continuous vigilance is the price of integrity."*
