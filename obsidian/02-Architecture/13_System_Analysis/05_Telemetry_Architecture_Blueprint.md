---
id: 05_Telemetry_Architecture_Blueprint
title: Telemetry & Flow Architecture Blueprint (SNMP + IPFIX/NetFlow)
date: 2026-05-16
tags: [architecture, telemetry, snmp, ipfix, netflow, zabbix, rust, go, backend]
status: active
---

# Laporan Blueprint Arsitektur Telemetri & Network Flow

Dokumen ini menguraikan pembagian tugas (Division of Labor), alur data (Data Flow), strategi penyimpanan, serta mekanisme validasi data dalam ekosistem observabilitas yang menangani **SNMP (v1/v2c/v3)** dan **IPFIX/NetFlow**.

Arsitektur ini dirancang khusus untuk memisahkan beban *high-speed ingestion* dari *stateful security processing*, serta menjamin validitas data melalui metode rekonsiliasi tiga lapis.

---

## 1. Pembagian Tugas (Division of Labor)

### 1.1 Rust Engine : *The High-Speed Ingestion Core*
**Fokus Utama:** Kecepatan, throughput tinggi, dan latensi rendah. Rust bertindak sebagai *collector* utama untuk data bervolume tinggi yang stateless.

*   **IPFIX / NetFlow Collector:**
    *   Rust mengikat socket UDP menggunakan model *async I/O* (`tokio`).
    *   Menangani manajemen **Template Cache** secara *thread-safe* menggunakan `parking_lot::RwLock` (Zero-Poison locking).
    *   Mengekstrak atribut aliran data (Flow Attributes) seperti *Source IP, Destination IP, Octet Delta Count (Bytes)*.
*   **SNMP v1/v2c Poller:**
    *   Melakukan polling langsung ke ribuan perangkat distribusi dan akses tanpa *overhead* enkripsi.
*   **Data Aggregation:**
    *   Mengagregasi jutaan paket data dalam memori (Zero-Copy parsing) menggunakan **Time-Window Bucketing** (2s, 1m, 5m).

### 1.2 Zabbix (via Go Engine) : *The Hardened Security Poller*
**Fokus Utama:** Keamanan, auditabilitas, dan *stateful processing*.
*   **SNMPv3 Proxy:** Zabbix didedikasikan sepenuhnya untuk perangkat *core/backbone* yang mewajibkan SNMPv3 (USM - User-based Security Model).
*   **Kompleksitas Kriptografi:** Zabbix menangani negosiasi *EngineID*, sinkronisasi waktu (*authoritative engine*), dan algoritma *Auth/Priv* (SHA/AES) yang membebani CPU.
*   **Go Engine:** Bertindak sebagai orkestrator yang mendaftarkan NAS ke Zabbix secara otomatis berdasarkan konfigurasi dari Backend.

### 1.3 Backend (Python/FastAPI) : *The Central Nervous System*
**Fokus Utama:** *Single Source of Truth*, Manajemen Konfigurasi, dan Analitik.
*   **Inventory & Security Manager:** Mengelola seluruh data infrastruktur di PostgreSQL. Mendekripsi password SNMPv3 hanya saat sinkronisasi ke Go Engine.
*   **Data Correlation:** Menyatukan metrik infrastruktur (L1) dengan data sesi pengguna RADIUS (L2/L3).

---

## 2. Alur Data & Strategi Penyimpanan (Data Flow & Storage Strategy)

### 2.1 Aliran Data IPFIX / NetFlow
1.  **Ingestion:** Perangkat mengirim paket UDP ke **Rust Engine**.
2.  **Bifurcation (Percabangan Penyimpanan):**
    *   👉 **Real-time (Redis):** Rust menghitung agregat singkat setiap 2 detik ke Redis. Dikonsumsi via WebSocket untuk grafik "Live Speedometer".
    *   👉 **Permanent (TimescaleDB):** Agregasi 1 menit ditulis secara massal (*bulk insert*) ke tabel `flow_stats_1min` untuk pelaporan historis.

### 2.2 Aliran Data SNMP
1.  **v1/v2c (Via Rust):** Polling agresif (tiap ~10 detik) → Redis & TimescaleDB.
2.  **v3 (Via Zabbix):** Polling konservatif (tiap ~30-60 detik) → Internal Zabbix DB & Proxy Mode ke Redis via Go Engine.

---

## 3. Validitas Data: *The Triple-Check Method*

Untuk menjamin keakuratan data tingkat enterprise (Raw NAS vs RADIUS User), sistem menerapkan rekonsiliasi tiga lapis:

1.  **Lapis 1 (Physical Integrity):** Membandingkan `Total Interface Bytes` (SNMP) dengan `Sum of Flows` (IPFIX). Jika L1 $\approx$ L2, maka integritas data *flow* terjamin.
2.  **Lapis 2 (Accounting Integrity):** Membandingkan `Sum of Flows` (IPFIX) dengan `RADIUS Accounting Octets`. Jika L2 $\approx$ L3, maka laporan pemakaian per pengguna dianggap valid.
3.  **Lapis 3 (Flow Correlation):** Memetakan IP sumber dari IPFIX ke *Active Sessions* di RADIUS untuk memperkaya data infrastruktur dengan identitas pengguna secara *real-time*.

---

## 4. Visualisasi & UI Standards (NOC Dashboard)

Penyajian data pada *frontend* (NAS Inventory & Detail) mengikuti standar **Industrial Stealth Design 2026**:

*   **Integrated Uplink Tracking:** Halaman detail secara otomatis melakukan agregasi trafik pada interface yang ditandai sebagai `WAN`.
*   **Directional Coloring:** 
    *   🟢 **Emerald-500:** Ingress / RX (Downstream).
    *   🔵 **Blue-500:** Egress / TX (Upstream).
*   **Pulse Anomaly Feedback:** Perangkat yang dalam status "Ping Failed" namun "Enabled" akan menampilkan animasi *pulse* merah, memberikan sinyal visual instan sebelum alarm formal berbunyi.
*   **Secure Mode Banner:** Perangkat SNMPv3 mendapatkan identifikasi khusus "Secure USM Mode" untuk memberikan kepastian keamanan pada operator.

---

## 5. Integritas Data & Sinkronisasi (NTP Strategy)

**KRITIKAL:** Sinkronisasi waktu adalah fondasi utama dari korelasi data telemetri.

*   **Jitter Prevention:** Perbedaan waktu sekecil **1 detik** antar server poller akan menyebabkan grafik terlihat "patah" (*jitter*).
*   **NTP Enforcement:** Seluruh server poller wajib sinkron ke NTP server yang sama (Internal Stratum 1). Toleransi maksimal adalah **< 50ms**.
*   **UTC Consistency:** Semua timestamp pada level database dan pertukaran API menggunakan standar **UTC**.

---

## 6. Optimasi Tingkat Enterprise (Best Practices)

1.  **Buffering & Batching:** Rust Engine menggunakan operasi `COPY` ke TimescaleDB untuk performa disk maksimal.
2.  **Lock-Free Design:** Penggunaan modul `parking_lot` di Rust meminimalkan *thread contention*.
3.  **Sampling Handling:** Mendukung *IPFIX Sampling* (misal 1:1000) dengan perhitungan *multiplier* otomatis untuk menjaga akurasi statistik pada trafik bervolume tinggi.

---

## 7. Keamanan & Kepatuhan (Rule 16 Compliance)

*   **Encrypted Propagation:** Kredensial SNMPv3 (Auth/Priv Passwords) disimpan dalam bentuk terenkripsi di database dan hanya didekripsi di memori sesaat sebelum dikirim ke Zabbix API via Go Engine.
*   **Zero PII Leakage:** Log telemetri tidak mengandung data pribadi pengguna (PII). Identitas pengguna hanya muncul pada layer korelasi yang dilindungi oleh RBAC ketat di Backend.

---
*Laporan ini diperbarui secara berkala sebagai panduan standar operasional observabilitas sistem (Rule 5: Date & Historical Consistency).*
