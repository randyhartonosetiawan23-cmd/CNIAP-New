# Glosarium Master Istilah Teknis (A-Z)

> **Versi Dokumen**: 3.0.0 (Gold Standard) | **Pembaruan Terakhir**: Januari 2026
> **Total Entri**: 200+ | **Format**: Alfabetis dengan Referensi Silang

Dokumen ini adalah kamus definitif untuk seluruh istilah teknis, akronim, dan konsep yang digunakan dalam arsitektur, kode, dan dokumentasi proyek CNIAP.

---

## A

**AAA (Authentication, Authorization, Accounting)**
Kerangka kerja tiga pilar untuk kontrol akses jaringan. FreeRADIUS adalah implementasi AAA utama di CNIAP. Lihat juga: *RADIUS*.

**ABAC (Attribute-Based Access Control)**
Model kontrol akses di mana keputusan akses didasarkan pada atribut subjek (user), objek (resource), dan lingkungan (waktu, lokasi). Diimplementasikan melalui `ScopeGuard`. Lihat juga: *RBAC*.

**ACL (Access Control List)**
Daftar aturan yang menentukan siapa yang boleh mengakses resource. Digunakan di level jaringan (switch/router) dan aplikasi.

**Alembic**
Alat migrasi skema database untuk SQLAlchemy. Setiap perubahan tabel WAJIB melalui file migrasi Alembic.

**AMQP (Advanced Message Queuing Protocol)**
Protokol standar terbuka untuk message broker. RabbitMQ adalah implementasi AMQP utama di CNIAP.

**Anomaly Detection**
Proses identifikasi pola data yang menyimpang dari perilaku normal. Dijalankan oleh Rust Engine untuk analisis trafik.

**API Gateway**
Komponen yang bertindak sebagai titik masuk tunggal untuk semua request API klien. Menangani routing, rate limiting, dan keamanan. Nginx berfungsi sebagai API Gateway sederhana di CNIAP.

**App Router (Next.js)**
Sistem routing berbasis file terbaru di Next.js (sejak v13). Mendukung React Server Components secara native. Lihat juga: *RSC*.

**Argon2id**
Algoritma hashing password yang memenangkan Password Hashing Competition. Varian `id` menggabungkan ketahanan terhadap GPU (Argon2d) dan side-channel attacks (Argon2i). Standar CNIAP.

**ASGI (Asynchronous Server Gateway Interface)**
Standar antarmuka Python untuk aplikasi web asinkron. FastAPI dan Uvicorn berjalan di atas ASGI.

**Asyncio**
Modul Python untuk penulisan kode konkuren I/O-bound menggunakan sintaks `async`/`await`.

---

## B

**Backend for Frontend (BFF)**
Pola arsitektur di mana ada layer backend terpisah yang disesuaikan untuk kebutuhan satu tipe frontend (web, mobile).

**Bind Mount**
Mekanisme Docker untuk memetakan direktori dari host ke dalam kontainer. Umumnya digunakan saat development.

**Blue-Green Deployment**
Strategi deployment dengan dua lingkungan identik (Blue=aktif, Green=baru). Trafik dialihkan setelah Green terverifikasi.

**Bounded Context**
Konsep DDD yang mendefinisikan batasan eksplisit untuk model domain tertentu. Setiap domain di CNIAP adalah bounded context.

**Branch (Git)**
Cabang pengembangan independen di repositori Git. Lihat juga: *Trunk-Based Development*.

---

## C

**Canary Deployment**
Strategi deployment di mana sebagian kecil trafik (misal 5%) dialihkan ke versi baru untuk mendeteksi masalah sebelum rilis penuh.

**CDN (Content Delivery Network)**
Jaringan server terdistribusi yang menyajikan konten statis dari lokasi terdekat dengan pengguna.

**Channel (Go)**
Primitif konkurensi di Go untuk komunikasi antar-goroutine secara aman.

**CI/CD (Continuous Integration / Continuous Deployment)**
Praktik otomatisasi build, test, dan deployment kode secara berkelanjutan.

**Clean Architecture**
Pola arsitektur yang memisahkan concern menjadi lapisan konsentris (Domain, Application, Infrastructure). Lihat juga: *DDD*.

**CloudEvents**
Spesifikasi terbuka untuk format metadata event dalam sistem event-driven.

**CLS (Cumulative Layout Shift)**
Metrik Core Web Vitals yang mengukur stabilitas visual halaman saat loading.

**CoA (Change of Authorization)**
Fitur RADIUS (RFC 5176) untuk mengubah atribut sesi user aktif atau memutuskan koneksi mereka. Dieksekusi oleh Go Engine.

**Compound Component**
Pola desain React di mana beberapa komponen bekerja sama melalui Context yang dibagikan (misal: `<Tabs>`, `<Tab>`, `<TabPanel>`).

**Connection Pooling**
Teknik menjaga kumpulan koneksi database yang siap pakai untuk menghindari overhead pembuatan koneksi baru setiap request.

**Context (Go)**
Paket standar Go untuk membawa deadline, cancellation signal, dan value antar-boundary API.

**Context (React)**
API React untuk meneruskan data ke seluruh pohon komponen tanpa props drilling.

**Conventional Commits**
Spesifikasi format pesan commit yang memungkinkan otomasi CHANGELOG dan penentuan versi. Lihat juga: *SemVer*.

**CORS (Cross-Origin Resource Sharing)**
Mekanisme HTTP yang mengizinkan resource di satu origin diakses dari origin lain.

**CSP (Content Security Policy)**
Header HTTP keamanan yang memberi tahu browser sumber mana yang boleh dimuat, mencegah XSS.

**CSV (Comma-Separated Values)**
Format file teks sederhana untuk data tabular.

---

## D

**DDD (Domain-Driven Design)**
Pendekatan desain software yang memodelkan logika bisnis kompleks ke dalam domain terpisah. Struktur folder `app/domains/` mengikuti prinsip DDD.

**Dead Letter Queue (DLQ / DLX)**
Antrian khusus di message broker untuk menampung pesan yang gagal diproses berkali-kali.

**Dependency Injection (DI)**
Pola desain di mana dependensi (objek yang dibutuhkan) disuntikkan ke komponen dari luar. Fitur utama FastAPI.

**Deployment**
Proses menyebarkan aplikasi ke server agar bisa diakses pengguna.

**Destructuring**
Sintaks JavaScript/Python untuk mengekstrak nilai dari objek/array ke variabel terpisah.

**Docker**
Platform untuk membangun dan menjalankan aplikasi dalam kontainer.

**Dockerfile**
File teks yang berisi instruksi untuk membangun Docker image.

**DSL (Domain Specific Language)**
Bahasa pemrograman yang dirancang untuk domain masalah tertentu (misal: SQL untuk database, Rego untuk policy).

---

## E

**E2E (End-to-End) Testing**
Pengujian yang mensimulasikan alur pengguna nyata dari awal hingga akhir.

**ELK Stack (Elasticsearch, Logstash, Kibana)**
Rangkaian alat populer untuk agregasi, pencarian, dan visualisasi log.

**Ephemeral**
Bersifat sementara, tidak persisten. Kontainer Docker bersifat ephemeral.

**Event-Driven Architecture (EDA)**
Pola arsitektur di mana komponen berkomunikasi melalui publikasi dan konsumsi event asinkron.

**Exchange (RabbitMQ)**
Entitas di RabbitMQ yang menerima pesan dari publisher dan merutekannya ke queue berdasarkan aturan binding.

---

## F

**FastAPI**
Framework web Python modern untuk membangun API dengan dukungan tipe data dan performa tinggi.

**FCP (First Contentful Paint)**
Metrik Core Web Vitals yang mengukur waktu hingga konten pertama terlihat di layar.

**FFI (Foreign Function Interface)**
Mekanisme untuk memanggil kode yang ditulis dalam bahasa lain (misal: Rust memanggil library C).

**FIDO2/WebAuthn**
Standar autentikasi tanpa password menggunakan kunci kriptografis (misal: biometrik, security key).

**FreeRADIUS**
Implementasi server RADIUS open-source paling populer. Komponen AAA utama di CNIAP.

---

## G

**Garbage Collection (GC)**
Proses otomatis melepaskan memori yang tidak lagi digunakan oleh aplikasi.

**GIL (Global Interpreter Lock)**
Mekanisme di CPython yang mencegah eksekusi bytecode oleh lebih dari satu thread secara bersamaan.

**GMP Scheduler (Go)**
Model penjadwalan internal Go yang memetakan Goroutines (G) ke OS Threads (M) melalui Processors (P).

**Go (Golang)**
Bahasa pemrograman dari Google yang dikenal dengan konkurensi tinggi dan kemudahan deployment. Digunakan untuk Go Engine.

**Goroutine**
Unit konkurensi ringan di Go (~2KB stack awal). Dapat menjalankan jutaan goroutine dengan overhead rendah.

**gRPC**
Framework RPC performa tinggi dari Google menggunakan Protocol Buffers dan HTTP/2. Lihat juga: *Protobuf*.

---

## H

**Hashicorp Vault**
Alat manajemen secret enterprise untuk penyimpanan, rotasi, dan audit kredensial.

**Healthcheck**
Mekanisme untuk memeriksa apakah sebuah layanan berjalan dengan benar.

**HSTS (HTTP Strict Transport Security)**
Header keamanan yang memaksa browser selalu menggunakan HTTPS.

**HTTP/2**
Versi mayor kedua protokol HTTP, mendukung multiplexing dan server push.

**Hydration (React)**
Proses di mana React "mengaktifkan" HTML statis yang di-render server dengan menambahkan event listeners.

---

## I-J

**Idempotency**
Properti di mana operasi yang sama dapat dijalankan berkali-kali tanpa mengubah hasil akhir.

**Infrastructure as Code (IaC)**
Praktik mengelola infrastruktur (server, jaringan) melalui file konfigurasi deklaratif. Terraform dan Ansible adalah contoh alat IaC.

**IPFIX (IP Flow Information Export)**
Standar IETF untuk ekspor data aliran trafik IP. Penerus generik dari Cisco NetFlow.

**ISR (Incremental Static Regeneration)**
Fitur Next.js untuk memperbarui halaman statis secara inkremental setelah build.

**JWT (JSON Web Token)**
Standar terbuka (RFC 7519) untuk token autentikasi stateless.

---

## K-L

**Kubernetes (K8s)**
Platform orkestrasi kontainer untuk deployment, scaling, dan manajemen aplikasi.

**LCP (Largest Contentful Paint)**
Metrik Core Web Vitals yang mengukur waktu hingga elemen konten terbesar terlihat.

**Least Privilege**
Prinsip keamanan: entitas hanya diberikan hak akses minimum yang diperlukan.

**Lifespan (FastAPI)**
Context manager untuk mengelola event startup dan shutdown aplikasi FastAPI.

---

## M

**MFA (Multi-Factor Authentication)**
Metode autentikasi yang memerlukan lebih dari satu bukti identitas (password + OTP).

**Micro-segmentation**
Teknik keamanan jaringan yang membagi jaringan menjadi zona-zona kecil terisolasi.

**Middleware**
Lapisan perangkat lunak yang membungkus siklus request/response untuk logic cross-cutting (logging, auth, CORS).

**Migration (Database)**
File yang mendefinisikan perubahan skema database secara terurut dan dapat direproduksi.

**Monorepo**
Strategi repositori di mana banyak proyek/modul disimpan dalam satu repository Git.

**MPSC (Multi-Producer Single-Consumer)**
Pola konkurensi di mana banyak producer mengirim data ke satu consumer.

**Multi-Stage Build (Docker)**
Teknik Dockerfile dengan beberapa tahap `FROM` untuk memisahkan environment build dari runtime.

**Mutex**
Primitif sinkronisasi untuk memastikan hanya satu thread yang mengakses resource pada satu waktu.

---

## N-O

**Named Volume (Docker)**
Volume yang dikelola Docker di `/var/lib/docker/volumes`. Ideal untuk data persisten.

**NAS (Network Access Server)**
Perangkat jaringan (switch, router) yang berkomunikasi dengan RADIUS untuk autentikasi pengguna.

**NetFlow**
Protokol Cisco untuk mengumpulkan metadata trafik IP. Diproses oleh Rust Engine.

**Nginx**
Web server dan reverse proxy berkinerja tinggi. Digunakan sebagai gateway di CNIAP.

**ORM (Object-Relational Mapping)**
Teknik memetakan struktur data objek ke tabel database relasional. SQLAlchemy adalah ORM Python utama.

**ORJSON**
Library serialisasi JSON untuk Python yang ditulis dalam Rust. Jauh lebih cepat dari `json` standar.

**Optimistic Locking**
Strategi penguncian database menggunakan kolom versi untuk mendeteksi konflik tanpa mengunci baris.

**Ownership (Rust)**
Sistem manajemen memori unik di Rust di mana setiap nilai memiliki satu pemilik pada satu waktu.

---

## P-Q

**Pessimistic Locking**
Strategi penguncian database yang mengunci baris secara eksplisit (`SELECT FOR UPDATE`) selama transaksi.

**PII (Personally Identifiable Information)**
Data yang dapat digunakan untuk mengidentifikasi individu (nama, email, IP). Tunduk pada GDPR.

**Playwright**
Framework pengujian E2E lintas-browser dari Microsoft.

**Prefetch Count (RabbitMQ)**
Jumlah pesan yang akan dikirim ke consumer sebelum menerima ACK.

**Protobuf (Protocol Buffers)**
Format serialisasi biner dari Google. Digunakan dengan gRPC untuk efisiensi.

**Pydantic**
Library Python untuk validasi data dan settings menggunakan type hints. Inti validasi FastAPI.

**Pytest**
Framework pengujian paling populer di Python.

**Quality Gate**
Serangkaian kriteria (coverage, linting) yang harus dipenuhi kode sebelum merge/deploy.

---

## R

**RADIUS (Remote Authentication Dial-In User Service)**
Protokol AAA untuk autentikasi, otorisasi, dan akuntansi jaringan.

**Rate Limiting**
Mekanisme untuk membatasi jumlah request dari klien dalam periode waktu tertentu.

**RBAC (Role-Based Access Control)**
Model kontrol akses di mana izin diberikan ke peran (role), dan peran diberikan ke pengguna.

**React Query (TanStack Query)**
Library untuk mengelola server state (data dari API) di React dengan caching dan refetching otomatis.

**Rego**
Bahasa kebijakan (policy language) untuk Open Policy Agent (OPA).

**Repository Pattern**
Pola desain yang mengabstraksi logika akses data dari logika bisnis.

**REST (Representational State Transfer)**
Gaya arsitektur untuk API menggunakan HTTP methods dan resource-based URLs.

**Rolling Update**
Strategi deployment di mana instance lama diganti dengan yang baru secara bertahap.

**RSC (React Server Components)**
Komponen React yang dirender eksklusif di server, tidak mengirim JavaScript ke browser.

**Rust**
Bahasa pemrograman sistem yang fokus pada keamanan memori dan performa. Digunakan untuk Rust Engine.

---

## S

**SBOM (Software Bill of Materials)**
Daftar inventaris lengkap semua komponen (library) dalam software.

**ScopeGuard**
Utility internal CNIAP untuk validasi akses berbasis kepemilikan dan atribut dinamis.

**SemVer (Semantic Versioning)**
Skema versi (MAJOR.MINOR.PATCH) yang memberikan makna semantik pada perubahan.

**Server Action (Next.js)**
Fungsi async yang berjalan di server tapi bisa dipanggil dari Client Component.

**Service Layer**
Lapisan dalam arsitektur yang berisi logika bisnis, terpisah dari controller (API).

**Sidecar Pattern**
Pola deployment di mana helper container (misal: Vault Agent) berjalan di samping container utama.

**SNMP (Simple Network Management Protocol)**
Protokol untuk mengumpulkan dan mengelola informasi perangkat jaringan.

**SQLAlchemy**
ORM dan SQL toolkit paling populer untuk Python.

**SSR (Server-Side Rendering)**
Strategi rendering di mana HTML dibangun di server sebelum dikirim ke browser.

**Stale-While-Revalidate**
Strategi caching yang menyajikan data stale segera, lalu memperbarui cache di background.

**Structured Logging**
Praktik mencatat log dalam format terstruktur (JSON) untuk kemudahan parsing dan analisis.

**Supply Chain Security**
Keamanan yang berfokus pada dependensi pihak ketiga (library, image).

---

## T

**TDD (Test-Driven Development)**
Praktik menulis tes sebelum menulis kode implementasi.

**Testcontainers**
Library untuk menjalankan kontainer (DB, Redis) sementara untuk integration testing.

**tmpfs Mount (Docker)**
Volume yang disimpan di RAM, dihapus saat kontainer berhenti. Untuk cache sensitif.

**Tokio**
Runtime asinkron paling populer untuk Rust. Menyediakan primitif I/O non-blocking.

**Trivy**
Scanner kerentanan open-source untuk container image dan filesystem.

**Trunk-Based Development**
Strategi branching di mana developer bekerja di branch berumur pendek yang sering di-merge ke `main`.

**TTL (Time To Live)**
Waktu sebelum data atau record kadaluwarsa.

**Type Hinting (Python)**
Anotasi tipe data pada variabel dan fungsi di Python untuk validasi statis.

---

## U-V

**UV**
Package manager Python ultra-cepat dari Astral (pengganti pip/venv).

**Ubiquitous Language (DDD)**
Bahasa yang sama dan konsisten yang digunakan oleh developer dan ahli domain.

**Uvicorn**
Server ASGI berkinerja tinggi untuk Python. Runner default untuk FastAPI.

**Uvloop**
Event loop Python yang sangat cepat (berbasis libuv). Digunakan oleh Uvicorn di Linux.

**Validation (Pydantic)**
Proses memverifikasi bahwa data input sesuai dengan skema yang didefinisikan.

**Vault (HashiCorp)**
Lihat *HashiCorp Vault*.

**Volume (Docker)**
Mekanisme persistensi data di Docker. Data bertahan meskipun kontainer dihapus.

---

## W-Z

**WAF (Web Application Firewall)**
Firewall khusus untuk aplikasi web yang melindungi dari serangan umum (SQLi, XSS).

**WCAG (Web Content Accessibility Guidelines)**
Panduan internasional untuk aksesibilitas konten web. Target CNIAP: Level AA.

**WebSocket**
Protokol komunikasi full-duplex untuk koneksi real-time.

**Worker Pool**
Pola konkurensi yang membatasi jumlah goroutine/thread yang berjalan bersamaan.

**XSS (Cross-Site Scripting)**
Serangan keamanan web di mana skrip berbahaya disuntikkan ke halaman.

**Zero Trust**
Model keamanan yang tidak mempercayai entitas mana pun secara default. Semua akses harus diverifikasi.

**zod**
Library validasi skema TypeScript yang digunakan untuk validasi input Server Actions.

**ZTP (Zero Touch Provisioning)**
Metode mengkonfigurasi perangkat jaringan baru secara otomatis tanpa intervensi manual.

**Zustand**
Library state management ringan untuk React. Digunakan untuk global client state di CNIAP.
