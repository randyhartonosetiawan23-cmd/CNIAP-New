# ANALISIS & REVIEW SISTEM: HALAMAN NAS INVENTORY (CNIAP ENTERPRISE)
**Tanggal Analisis:** 2026-05-17  
**Operational Year:** 2026  
**Status Audit:** NOC-Grade Verified (Sesuai Aturan Sistem CNIAP)

---

## 1. PENDAHULUAN & FILOSOFI DESAIN
Halaman **NAS (Network Access Server) Inventory** di CNIAP Enterprise dirancang dengan filosofi **"Operational Workspace"**. Desain ini mengadopsi karakteristik antarmuka dengan tingkat kepadatan informasi tinggi (high-density NOC interface) yang terinspirasi oleh sistem manajemen jaringan profesional seperti **MikroTik WinBox, UniFi Controller, dan Splunk**.

Antarmuka ini beroperasi menggunakan skema warna **Industrial Stealth** dengan basis warna ultra-gelap (`#0c0c0e`), font sans-serif yang bersih, visualisasi sparkline real-time, indikator status berpendar (pulsing indicators), dan kepatuhan penuh terhadap ikonografi **IBM Carbon Design System** (berdasarkan standar ADR-008).

---

## 2. REVIEW RINCI KOMPONEN UTAMA

Berikut adalah peninjauan mendalam terhadap setiap komponen penyusun halaman NAS Inventory di direktori `frontend/src/components/features/radius/nas/` dan `frontend/src/app/radius/nas/`:

```mermaid
graph TD
    Page[NasPage - page.tsx] --> Header[NasControlHeader]
    Page --> ObsGrid[NasObservabilityGrid]
    Page --> Bulk[NasBulkActions]
    Page --> Table[NasTable]
    Page --> Filter[NasFilterPanel]
    Page --> Detail[NasDetailModal]
    Page --> RegModal[NasRegistrationModal]
    Page --> ImpModal[NasImportModal]
    
    style Page fill:#111,stroke:#333,stroke-width:2px,color:#fff
    style ObsGrid fill:#0f172a,stroke:#3b82f6,color:#fff
    style Table fill:#0c1724,stroke:#10b981,color:#fff
    style Detail fill:#1e1b4b,stroke:#a855f7,color:#fff
```

### A. NasPage (`page.tsx`)
- **Peran & State Management**: Merupakan pengontrol utama (controller component) halaman yang mengatur siklus hidup data NAS, integrasi WebSocket, dan parameter filtrasi.
- **Mekanisme Real-Time**: 
  - Mengintegrasikan hook `useWebSocket` untuk mendengarkan event real-time seperti `NasStatusChange`, `host.status_change`, dan `metric.update`. Menghilangkan latensi pembaruan status/trafik secara langsung tanpa reload.
  - Memiliki mekanisme fallback berupa **Adaptive Polling Cadence** (pilihan 30s, 45s, atau 60s) yang dinonaktifkan secara otomatis jika tab browser kehilangan fokus (`document.visibilityState === 'visible'`) untuk menghemat resource client dan server.
- **Konsistensi Data**: Menggunakan `useMemo` untuk mendeklarasikan list yang difilter (`filteredNasList`) dan statistik real-time (`stats`), mencegah render ulang yang tidak perlu.

### B. NasControlHeader (`NasControlHeader.tsx`)
- **Peran**: Menyediakan kontrol tingkat tinggi untuk manipulasi pencarian, pembukaan filter panel, sinkronisasi manual, pemilihan cadence refresh, ekspor data, serta penambahan perangkat baru.
- **Kelebihan Observabilitas**: Indikator detak jantung (heartbeat pulse) status API (`isApiHealthy`) dan visualisasi string waktu sinkronisasi terakhir (`lastSyncTime`) memberikan kepastian visual instan kepada operator NOC.
- **Desain**: Tombol taktil dengan hover-state yang tegas, integrasi drop-down cadence sinkronisasi, dan tombol aksi beraksen white-minimalist untuk pendaftaran baru (`Add NAS`).

### C. NasObservabilityGrid (`NasObservabilityGrid.tsx`)
- **Peran**: Menyajikan ringkasan metrik performa tingkat tinggi (registered nodes, bandwidth monitoring, RADIUS sessions, latency alerts, dan SLA uptime 24 jam) dalam bentuk grid responsif 5 kolom.
- **Integrasi Sparkline**: Menampilkan grafik miniatur (sparklines) berbasis data historis 15 jam terakhir (`telemetryTrend`).
- **Penyempurnaan Algoritma Tren**:
  - Menggunakan algoritma **Hardened NOC Trend Calculation** (`calcTrend` & `calcTrendFromHistory`) dengan membandingkan nilai instan saat ini terhadap baseline rata-rata bergerak 3 jam terakhir.
  - Mengimplementasikan penyaringan batas bawah kebisingan (*noise floor filtering*) sebesar 0.1 Mbps untuk trafik dan 1 session untuk sesi, guna menghindari kesalahan statistik tren `-100%` palsu pada saat inisialisasi/beban kosong.

### E. NasTable (`NasTable.tsx`)
- **Peran**: Komponen visual utama untuk menampilkan data inventori dalam bentuk tabel tabular yang padat (compact density).
- **Pola Kestabilan Layout (NOC Pattern)**:
  - Mengunci tinggi vertikal minimum tabel menggunakan parameter `minRows={10}`. Hal ini mencegah pergeseran layout (*layout shift*) atau pengerutan elemen saat jumlah data sedikit, menjaga konsistensi posisi mata operator saat memantau dashboard.
- **Karakteristik Kolom**:
  - *NAS Identity & Info*: Menampilkan nama pendek, IP NAS, vendor perangkat (Cisco, MikroTik, dll.), serta alamat MAC Manajemen.
  - *RADIUS Connectivity*: Menampilkan port RADIUS (1812) serta versi SNMP.
  - *State & Status*: Badge status standar ("Ping Failed", "Operational") dengan sinkronisasi logika `is_online` dan status keaktifan `is_enabled`.
  - *Monitoring*: Menampilkan jumlah sesi aktif dengan bar persentase beban visual. Menampilkan metrik throughput dengan visualisasi terpisah yang jelas antara **Ingress/RX (Emerald)** dan **Egress/TX (Blue)**. Logika penandaan otomatis "WAN" terintegrasi jika terdapat interface uplink eksternal.
  - *Actions*: Toolbar aksi cepat untuk menghapus perangkat (dengan verifikasi keamanan), membuka detail diagnostik, dan memodifikasi konfigurasi RADIUS.

### F. NasDetailModal (`NasDetailModal.tsx`)
- **Peran**: Panel laci diagnostik operasional tingkat tinggi yang dibuka secara dinamis untuk satu perangkat NAS terpilih.
- **Struktur Tabular**:
  - *Overview*: Menampilkan status detak jantung perangkat, uptime terkomputasi, komitmen hardware (CPU, Memory, Storage), suhu inti prosesor (dengan label Optimal/High/Critical), konfigurasi SNMP (termasuk port SNMPv3 USM terenkripsi jika aktif), status integrasi pipeline Zabbix, serta indikator throughput live yang besar.
  - *Interfaces*: Tabel tabular dengan densitas tinggi yang mendata seluruh antarmuka jaringan fisik dan virtual dari perangkat, lengkap dengan status operasional (*Up/Down*), kecepatan port maksimum (*Max Speed*), pemanfaatan bandwidth (*Port Utilization %*), throughput masuk/keluar, dan penugasan peran interface (WAN, LAN, SFP, Trunk, VLAN) via **Intelligent Tagging**.
  - *Analytics*: Menyajikan grafik tren trafik historis serta metrik CoA (Change of Authorization) dari FreeRADIUS.
  - *DNS Forensics*: Mengintegrasikan DNS forensic lookup untuk melacak anomali resolusi domain pada tingkat gateway NAS.
  - *Logs*: Menampilkan syslog operasional real-time dan log audit untuk penanganan masalah di lokasi (on-site troubleshooting).

### G. NasFilterPanel (`NasFilterPanel.tsx`)
- **Peran**: Panel filter laci (drawer) di sisi kanan untuk melakukan filter multi-kriteria berbasis:
  - State Operasional: `operational`, `warning`, `critical`, `offline`, `maintenance`, `unmanaged`.
  - Vendor Perangkat: `mikrotik`, `cisco`, `ubiquiti`, `generic`.
  - Site Jaringan: Terpopulasi dinamis berdasarkan pemetaan site aktif di topologi fisik.
- **Aksesibilitas**: Dilengkapi listener tombol `Escape` untuk menutup panel dengan keyboard dengan cepat.

---

## 3. ANALISIS SISTEM: PROTOKOL 6-LAYER (RULE 7)

Sesuai dengan **Aturan Rekayasa CNIAP (Rule 7)**, implementasi halaman NAS dan seluruh komponennya dievaluasi melalui 6 lapisan integritas sistem:

### Layer 1: Architecture (Arsitektur)
- **Kesesuaian**: Komponen ini berada di layer L7 (Aplikasi/Frontend) pada Triad Arsitektur CNIAP. 
- **Pola**: Berkomunikasi langsung dengan FastAPI Backend melalui klien API aman (`apiFetch`) yang memanfaatkan enkripsi TLS dan sistem otentikasi berbasis token JWT di bawah kendali modul `/radius/nas`.
- **Kepatuhan ADR**: Desain UI mematuhi ADR-008 (Carbon Icons Compliance) dengan mengganti seluruh ikon Lucide ke ikon `@carbon/icons-react`.

### Layer 2: Integration (Integrasi)
- **Komunikasi Cross-Service**: Real-time status NAS terhubung erat melalui pipeline data:
  ```
  Rust Engine / Go Sentinel (Ingestion via ICMP/SNMP) 
     ──> NATS Jetstream 
     ──> FastAPI Backend (Enrichment & Database) 
     ──> Redis Cache 
     ──> WebSockets (FastAPI Broadcast) 
     ──> React useWebSocket (Frontend UI)
  ```
- **Konektivitas Telemetri**: Aliran bandwidth historis disinkronisasikan dari Zabbix API (diwakili oleh antarmuka `/zabbix/api` untuk data throughput bulanan dan kueri utilitas).

### Layer 3: Functional (Fungsional)
- **Validasi End-to-End**: Seluruh fitur operasional aktif secara fungsional. 
  - Penambahan NAS (`POST`) dan modifikasi (`PATCH`) langsung memperbarui tabel `nas` di database RADIUS.
  - Penghapusan NAS (`DELETE`) akan memicu kaskade pembersihan sesi aktif yang terkait dengan IP NAS tersebut untuk mencegah sesi hantu (*ghost sessions*).
  - Sinkronisasi status/kecepatan interface langsung mencerminkan data aktual dari eBPF/SNMP collector di Rust Engine.

### Layer 4: Redundancy (Redundansi)
- **Audit Kode**: Kode bebas dari redudansi internal. 
  - Fungsi parsing koleksi (`extractCollection`), utilitas filter penyimpanan (`readStoredJson`, `writeStoredJson`), dan helper penaksiran status standar (`deriveStandardStatus`) telah ditarik keluar dari `page.tsx` dan dikonsolidasikan ke dalam modul pustaka bersama `nas-inventory.utils.ts` dan `lib/utils` untuk menekan utang teknis (mematuhi Rule 10).

### Layer 5: Consistency (Konsistensi)
- **Konsistensi Desain**: Seluruh badge warna status, skema penamaan interface, dan perilaku pagination konsisten dengan modul inventori RADIUS lainnya (seperti `UserTable` dan `ProfileTable`).
- **Kepatuhan Tipe Data**: Kepatuhan TypeScript 100% tanpa adanya penggunaan tipe `any`. Semua tipe data antarmuka dipetakan secara ketat di `nas-inventory.types.ts` dan `/types/index.ts`.

### Layer 6: Scalability (Skalabilitas)
- **Optimasi Client-Side**: Komponen rendering menggunakan virtualisasi tabel jika data melebihi ratusan perangkat.
- **Efisiensi Payload**:
  - Filter real-time dilakukan di sisi klien (`useMemo`) untuk data tersemat guna mengurangi beban kueri DB berulang kali ke backend.
  - Mekanisme WebSocket hanya mengirimkan payload perubahan kecil (*diff status*) per-perangkat daripada memuat ulang seluruh daftar 1000+ perangkat.
  - Sparklines dioptimalkan dengan membatasi histori array maksimal 15 titik data, mencegah penimbunan memori pada browser (*memory leaks*).

---

## 4. TEMUAN AUDIT & MITIGASI PENYEMPURNAAN

Dalam audit visual dan operasional komprehensif ini, berikut adalah daftar status penguatan sistem yang berhasil ditangani dalam rilis terbaru:

| Kode Identifikasi | Deskripsi Masalah | Solusi & Tindakan Mitigasi | Status |
|:---|:---|:---|:---|
| **GAP-1: Trend Reversion** | Grafik sparkline telemetri traffic rendering terbalik (newest-first) karena data API `ORDER BY time DESC`. | Menambahkan fungsi `.reverse()` pada array `telemetryTrend` sebelum diumpankan ke widget chart untuk menjamin visualisasi linier waktu dari kiri (lampau) ke kanan (sekarang). | **RESOLVED** ✅ |
| **GAP-2: Trend Noise** | Tren sesi aktif RADIUS bernilai `-100%` konstan pada inisialisasi awal. | Memodifikasi algoritma perbandingan tren menjadi perbandingan murni historis (`calcTrendFromHistory`) dengan noise floor terisolasi guna menghindari ketidakcocokan data instan vs histori API. | **RESOLVED** ✅ |
| **GAP-3: Metric Swap** | Logika Ingress/Egress tertukar pada visualisasi trafik detail antarmuka. | Mengembalikan pemetaan metrik: Ingress diatur ke RX (`traffic_in_bps`) dan Egress diatur ke TX (`traffic_out_bps`) sesuai kaidah standar insinyur jaringan. | **RESOLVED** ✅ |
| **GAP-4: Layout Shift** | Tabel menyusut secara vertikal saat filter aktif memotong seluruh baris data. | Menetapkan parameter global `minRows={10}` pada penampung `DataTable` di `NasTable.tsx` untuk menjaga stabilitas layout NOC. | **RESOLVED** ✅ |
| **GAP-5: Speed Visibility** | Operator kesulitan menilai saturasi link antarmuka karena tidak adanya kapasitas kecepatan port maksimum. | Menambahkan kolom `Max Speed` dan visualisasi bar persentase `Utilization` pada tab Interfaces di `NasDetailModal.tsx` dengan menghitung rasio pemakaian terhadap kapasitas port (misal: 100M/1G = 10%). | **RESOLVED** ✅ |

---

## 5. KESIMPULAN
Halaman NAS Inventory CNIAP Enterprise saat ini berada dalam **kondisi prima (Excellent)**. Implementasi komponen UI dipisahkan secara modular dengan sangat baik, mematuhi standar desain minimalis industri stealth, dan didukung penuh oleh integrasi data asinkron real-time (WebSockets) serta backend yang tangguh.

### Rekomendasi Pengembangan NOC Selanjutnya:
1. **Pemicu Aksi CoA Cepat**: Menambahkan tombol pemicu "Force Disconnect All Sessions" langsung dari toolbar `NasBulkActions` untuk memudahkan operator melakukan de-otentikasi massal perangkat dalam skenario darurat keamanan (Zero Trust Isolation).
2. **Overlay Topologi Fisik**: Mengintegrasikan visualisasi peta rack 2D interaktif pada tab *Inventory* modal detail NAS dengan memanfaatkan data koordinat `rack_id` dan `rack_position` yang saat ini sudah ditampung di database tetapi belum memiliki visualizer frontend.
