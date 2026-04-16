# Analisis Strategis & Teknis Sistem CNIAP (Edisi 2026)

## 1. Pendahuluan
Laporan ini menyajikan analisis mendalam terhadap **Campus Network Intelligence & Access Platform (CNIAP)** guna mengidentifikasi gap arsitektural, risiko keamanan, dan peluang optimalisasi. Analisis dilakukan dengan standar **Engineering Integrity 2026** dan mengacu pada prinsip **Zero Trust Architecture**.

---

## 2. Analisis Arsitektur & Logika Sistem (Multi-Engine)

### 2.1. Sinkronisasi Data Plane ("Senses") & Control Plane ("Brain")
*   **Temuan**: Terdapat ketidakkonsistenan dokumentasi pada `backend/app/main.py` yang menyatakan proses *polling* ke Rust Engine, sementara implementasi di `backend/app/domains/ai/services/anomaly_consumer.py` menggunakan mekanisme *event-driven* berbasis RabbitMQ.
*   **Dampak**: Kebingungan dalam pemeliharaan (maintenance) dan potensi redundansi jika logika polling masih berjalan secara paralel.
*   **Rekomendasi**: Standarisasi ke arah **Event-Driven Architecture** sepenuhnya. Hapus referensi polling di dokumentasi `main.py` dan pastikan integrasi RabbitMQ antara Rust dan Python memiliki skema validasi pesan yang ketat.

### 2.2. Keterbatasan Agregasi Telemetri (Rust Engine)
*   **Temuan**: File `rust_engine/src/main.rs:606` memiliki catatan `TODO` untuk integrasi aggregator ke pipeline NetflowService.
*   **Dampak**: Tanpa agregasi real-time, TimescaleDB akan menerima beban penulisan (write-IO) yang sangat tinggi saat terjadi lonjakan traffic, yang dapat menyebabkan degradasi performa pada *historical query*.
*   **Rekomendasi**: Segera aktifkan `FlowAggregator` dalam pipeline `NetflowService` dengan jendela waktu (window) minimal 10-60 detik untuk mengurangi *cardinality* data sebelum persistensi.

---

## 3. Audit Keamanan & Integritas (Security Integrity)

### 3.1. Kerentanan Penyimpanan Kredensial (A02: Cryptographic Failures)
*   **Temuan KRITIS**: Pada model `DeviceCredential`, kolom `password_enc` dan `private_key_enc` didefinisikan sebagai teks biasa dengan catatan "ideally encrypted". File `app/core/config.py` menunjukkan `ENCRYPTION_KEY` belum terkonfigurasi dan `DATA_ENCRYPTION_ENABLED` adalah `false`.
*   **Dampak**: Jika database terekspos, seluruh akses SSH/SNMP ke perangkat jaringan kampus (Mikrotik, Cisco, Ruijie) akan langsung jatuh ke tangan penyerang.
*   **Rekomendasi TEKNIS**: 
    1.  Implementasikan `AES-256-GCM` untuk enkripsi kolom sensitif menggunakan library `cryptography`.
    2.  Gunakan `SECRET_KEY` atau `ENCRYPTION_KEY` yang unik per environment.
    3.  Modifikasi model `DeviceCredential` untuk secara otomatis melakukan dekripsi saat diakses (getter) dan enkripsi saat disimpan (setter).

### 3.2. mTLS & Zerotrust Readiness
*   **Temuan**: Blueprint CNIAP mewajibkan **mTLS** untuk komunikasi antar service, namun implementasi di `main.py` masih menggunakan API Key sederhana berbasis header (`X-API-Key`).
*   **Dampak**: Risiko *impersonation* jika API Key bocor di internal network.
*   **Rekomendasi**: Migrasi komunikasi `FastAPI <-> Go/Rust` menggunakan sertifikat client-side (mTLS) sebagai lapisan validasi identitas fisik kontainer/host.

---

## 4. Evaluasi UI/UX & Efisiensi Alur Kerja

### 4.1. Visualisasi Historical Flow
*   **Temuan**: Antarmuka dashboard menunjukkan grafik traffic, namun endpoint `flow_query` di Rust Engine masih berupa placeholder ("Connect to TimescaleDB for historical data").
*   **Dampak**: Pengguna tidak dapat melakukan analisis forensik terhadap kejadian masa lalu langsung dari UI, bertentangan dengan tujuan "Single Pane of Glass".
*   **Rekomendasi**: Implementasikan query SQL pada hypertable TimescaleDB di Rust Engine untuk mendukung data historis per jam/hari.

### 4.2. Efisiensi Respon Insiden (Flow UX)
*   **Temuan**: Alur "Anomaly to Action" saat ini bersifat asinkron namun terputus. Ketika notifikasi muncul, pengguna harus berpindah ke menu Firewall untuk melakukan blokir secara manual karena `action_executor.py` masih dalam mode "Notification Only" (pending `GO_ENGINE_XDP_ENABLED`).
*   **Dampak**: Respon waktu (MTTR - Mean Time To Respond) menjadi lambat.
*   **Rekomendasi**: Tambahkan tombol "Quick Enforcement" pada detail Anomaly yang langsung mengirimkan sinyal XDP ke Go Engine tanpa harus berpindah modul.

---

## 5. Ringkasan Rekomendasi Teknis (Action Plan)

| Prioritas | Kategori | Deskripsi Singkat | Target Implementasi |
|-----------|----------|-------------------|---------------------|
| **KRITIS** | Keamanan | Enkripsi AES-256 pada `device_credentials` | immediate |
| **TINGGI** | Performa | Aktivasi Aggregator pada Rust Engine Netflow pipeline | near-term |
| **TINGGI** | Fitur | Historical Data Query pada module Flow Analytics | near-term |
| **MEDIUM** | Arsitektur | Standarisasi Event-Driven (hapus legacy polling logic) | mid-term |
| **MEDIUM** | UX | Integrasi Quick Block button pada Security Incident view | mid-term |

---
**Dokumen ini merupakan bagian dari Single Source of Truth (SSoT) untuk pengembangan CNIAP 2026.**
