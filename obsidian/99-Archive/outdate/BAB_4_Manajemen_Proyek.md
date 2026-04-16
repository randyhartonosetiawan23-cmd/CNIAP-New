# BAB 4
MANAJEMEN PROYEK DAN IMPLEMENTASI

## 4.1 Metodologi Pengembangan
Pengembangan sistem CNIAP v2.0 menggunakan metodologi *Agile Iterative* yang diintegrasikan dengan kerangka kerja *Secure Software Development Life Cycle* (Secure SDLC). Pendekatan ini dipilih untuk memastikan fleksibilitas dalam menghadapi perubahan kebutuhan sekaligus menjamin keamanan sistem sejak tahap awal desain (*Security by Design*).

Proses pengembangan dibagi menjadi 8 fase iteratif (Sprints) dengan durasi total 103 hari kerja, dimulai dari 7 Oktober 2025 hingga 17 Januari 2026. Setiap fase menghasilkan luaran (*deliverables*) yang teruji dan siap fungsi (*working software*).

### 4.1.1 Tahapan Secure SDLC
1.  **Requirement & Threat Modeling**: Analisis kebutuhan dan pemodelan ancaman (STRIDE) sebelum penulisan kode.
2.  **Secure Coding**: Penerapan *type-checking* ketat (Mypy Strict) dan *linting* otomatis (Ruff).
3.  **Continuous Testing**: Pengujian unit dan integrasi otomatis setiap kali ada perubahan kode.
4.  **Security Audit**: Pemindaian kerentanan otomatis (SAST/DAST) sebelum *deployment*.

## 4.2 Alat dan Lingkungan Pengembangan
Sistem dikembangkan dengan arsitektur *Polyglot Microservices* yang memanfaatkan berbagai teknologi modern untuk mencapai kinerja optimal.

### 4.2.1 Stack Teknologi
*   **Backend**: Python 3.13 (FastAPI 0.115) untuk orkestrasi logika bisnis.
*   **Frontend**: Next.js 16 (React 19) dengan Tailwind CSS v4 untuk antarmuka pengguna.
*   **High-Performance Engines**:
    *   **Rust Engine (v1.92)**: Untuk pemrosesan paket jaringan (NetFlow/IPFIX) berkecepatan tinggi.
    *   **Go Engine (v1.25)**: Untuk penanganan konkurensi SNMP dan RADIUS CoA.
*   **Database**: PostgreSQL 15 + TimescaleDB untuk data *time-series*, Redis 7 untuk *caching*.

### 4.2.2 Alat Manajemen
*   **Version Control**: Git & GitHub dengan strategi *Trunk-Based Development*.
*   **Containerization**: Docker & Docker Compose untuk isolasi lingkungan 13 layanan mikro.
*   **Project Management**: Obsidian sebagai *Knowledge Base* terpusat untuk dokumentasi teknis dan log riwayat proyek.

## 4.3 Manajemen Kode dan Versi (SCM)
Pengelolaan kode sumber dilakukan secara terpusat (*Monorepo*) untuk memudahkan integrasi antar modul. Strategi manajemen versi yang diterapkan meliputi:

1.  **Image Tagging**: Setiap *build* Docker diberi tag unik berdasarkan hash commit (`sha-abc123`) untuk menjamin *immutability* dan kemudahan *rollback*.
2.  **Dependency Management**: Menggunakan **UV** (Python) dan **Pnpm** (Node.js) yang dikunci dengan *lockfiles* untuk menjamin konsistensi *dependency* di seluruh lingkungan (Dev/Staging/Prod).
3.  **Audit Code**: Penerapan *pre-commit hooks* dan *automated linting* (Ruff) yang memblokir kode yang tidak memenuhi standar kualitas.

## 4.4 Implementasi CI/CD dan Otomatisasi
Penerapan *Continuous Integration/Continuous Deployment* (CI/CD) menggunakan GitHub Actions bertujuan untuk mengotomatisasi proses pengujian dan rilis. Filosofi yang dianut adalah "Fail Fast, Secure Supply Chain".

### 4.4.1 Arsitektur Pipeline
Pipeline otomatis terdiri dari tiga tahapan utama:

1.  **Stage 1: Quality Gate & Testing**
    *   Menjalankan *Linter* (Ruff, ESLint, Clippy) untuk memastikan konsistensi kode.
    *   Menjalankan *Unit Tests* (Pytest, Vitest) dan *Type Checking*.
    *   Jika ada satu saja error, pipeline berhenti (*Fail Fast*).

2.  **Stage 2: Security Audit (Automated)**
    *   **SAST (Semgrep)**: Memindai kode sumber untuk celah keamanan umum (OWASP Top 10).
    *   **SCA (Trivy)**: Memindai *library* pihak ketiga untuk kerentanan yang diketahui (CVEs).
    *   **Secret Scanning (TruffleHog)**: Mencegah kebocoran kredensial/password di dalam kode.

3.  **Stage 3: Build & Rolling Deploy**
    *   Membangun *Docker Image* yang minimalis dan aman (*distroless*).
    *   Melakukan *Rolling Update* ke server produksi tanpa *downtime*, di mana container diganti satu per satu setelah lolos *Health Check*.

## 4.5 Jadwal Pelaksanaan (Timeline)
Berikut adalah ringkasan jadwal pelaksanaan proyek yang telah terealisasi:

| Fase | Periode | Fokus Kegiatan | Output Utama |
| :--- | :--- | :--- | :--- |
| **1. Planning & Design** | 7-13 Okt 2025 | Desain Arsitektur & Threat Modeling | Dokumen Arsitektur, ERD, Tech Stack |
| **2. Proof of Concept** | 14-20 Okt 2025 | Validasi Inti Sistem | Prototipe Backend FastAPI + RADIUS |
| **3. Core Features** | 21 Okt - 3 Nov | Pengembangan Fitur Bisnis | Manajemen User, Voucher, Sesi |
| **4. Automation & UI** | 4-17 Nov 2025 | Frontend & Otomatisasi Jaringan | Dashboard Next.js, Script Mikrotik |
| **5. Observability** | 18 Nov - 2 Dec | Monitoring & Alerting | Integrasi Zabbix, TimescaleDB |
| **6. Enterprise Expansion** | 3-16 Dec 2025 | Modul Performa Tinggi (Rust/Go) | NetFlow Analyzer, SNMP Poller |
| **7. Hardening** | 17-31 Dec 2025 | Keamanan & Optimasi | Hasil Pen Test, Perbaikan Bug |
| **8. Finalization** | 1-17 Jan 2026 | Integrasi AIOps & eBPF | Modul AI Anomaly, Laporan Akhir v2.2 |

Total durasi pengembangan efektif adalah **103 hari** dengan capaian sistem versi 2.2.0 yang stabil dan siap produksi.
