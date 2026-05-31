# Catatan Keputusan Arsitektur (ADR): Pemisahan Tugas Skala NOC & Implementasi Mendalam Subsistem SNMP Asli pada Rust Engine

> **Status Dokumen**: Telah Disetujui & Diterapkan (*Single Source of Truth*)  
> **Klasifikasi Perubahan**: Optimasi Ekstrem Lingkungan Terbatas Sumber Daya & Pemisahan Jalur Data/Kendali  
> **Tanggal Keputusan**: 12 Mei 2026  
> **Lokasi Rujukan**: `/obsidian/05-Engines-Internal/03_SNMP_Asset_Heartbeat_Pivot_ADR.md`  

---

## 1. Konteks & Keputusan Strategis (*Separation of Concerns*)

Mempertimbangkan bahwa platform CNIAP ditargetkan beroperasi pada lingkungan jaringan dengan ketersediaan sumber daya komputasi yang sangat terbatas (*highly resource-constrained edge networks*), tim arsitektur memutuskan untuk menyatukan seluruh jalur penanganan telemetri pasif dan kueri jaringan di bawah payung **Rust Engine**.

Keputusan ini mematuhi prinsip pemisahan tugas skala NOC yang ketat:

1.  **IPFIX (NetFlow v10) sebagai Tulang Punggung Kecepatan (*Throughput*)**:
    *   Pengambilan data *Throughput* berfrekuensi tinggi (grafik kecepatan pita pada tabel pengguna) **sepenuhnya dipisahkan dari mekanisme SNMP**.
    *   Data *bandwidth* serta korelasi forensik L7 DNS dipasok murni melalui konsumsi paket pasif aliran NetFlow v10/IPFIX berkinerja tinggi pada Rust Engine.
2.  **Implementasi Mendalam Subsistem SNMP Asli (*Native*) ke dalam Rust Engine**:
    *   Mekanisme *polling* SNMP diturunkan kelasnya menjadi sekadar **Detak Jantung Inventaris (*Asset Heartbeat*)** dengan interval yang sangat santai (**setiap 5 hingga 10 menit sekali**).
    *   Untuk mencapai efisiensi memori mutlak, modul *Poller* dan *Trap Receiver* SNMP dikembangkan secara mendalam dan terintegrasi langsung di dalam `rust_engine/src/snmp/mod.rs`.
    *   Pendekatan ini memanfaatkan karakteristik mekanik Rust (*Mechanical Sympathy*): ketiadaan *Garbage Collection* (Zero GC), pembebasan memori deterministik berbasis cakupan (RAII), serta manipulasi *buffer* tanpa salinan (*Zero-copy `bytes::Bytes` slicing*) untuk menghindari alokasi *heap* yang memicu degradasi kinerja pada server mini.
3.  **Fokus Murni Jalur Kendali (*Control Plane*) pada Go Engine**:
    *   Go Engine dibebaskan dari pemeliharaan *socket* pemantauan SNMP maupun pemrosesan deret waktu, memungkinkannya mengalokasikan seluruh *Goroutine* murni untuk aksi kritis berlatensi rendah: eksekusi pemutusan sesi RADIUS (CoA/POD), pembaruan peta eBPF XDP dinamis, serta orkestrasi konfigurasi massal.

---

## 2. Rincian Metrik Inventaris SNMP (Rust Engine Scope)

Kueri SNMP berinterval santai (5m) oleh subsistem Rust baru ditujukan secara eksklusif untuk mengekstrak atribut fisik statis perangkat keras (*Asset Heartbeat*):
*   **Suhu Perangkat Keras (*CPU / System Temperature*)**: Memantau anomali termal pada perangkat keras jaringan (*OID `entPhySensorValue`*).
*   **Penggunaan Kapasitas Penyimpanan & Memori (*Total RAM & Storage Usage*)**: Mendeteksi penumpukan berkas internal atau kebocoran memori perangkat keras sasaran (*OID `hrStorageSize`/`hrStorageUsed`*).
*   **Status Konektivitas Antarmuka Fisik (*Interface Link OperStatus*)**: Memvalidasi kondisi fisik port jaringan kabel tertancap atau tercabut (*OID `ifOperStatus`*).

---

## 3. Keuntungan Arsitektural Ekstrem

```text
[ RUST ENGINE: Pipa Telemetri Terpadu & Minimalis ]
  ├── IPFIX Stream (UDP 4739)  ──> Pendorong Grafik Throughput Real-Time
  └── Native SNMP Subsystem    ──> Poller Santai (5m) & Trap Listener (Zero-Copy)
                                   └──> Suhu CPU, Storage, Status Kabel ke Memori Bersama

[ GO ENGINE: Pipa Eksekusi Kendali Murni ]
  └── RADIUS CoA / POD Engine  ──> Pemutusan Sesi L7, eBPF XDP Shield, & Zabbix RPC
```

*   **Jejak Memori Datar (*Flatline Stack Consumption*)**: Menghilangkan fluktuasi *Garbage Collector* Go pada modul SNMP, menstabilkan konsumsi memori subsistem di bawah ambang batas minimalis.
*   **Perlindungan Ekstrem Batasan Disk Mekanis (*HDD Protection Shield & Debounce Guard*)**: Mengingat peladen beroperasi pada penyimpanan piringan mekanis (HDD) atau memori *flash* dengan daya tahan penulisan terbatas, sistem menerapkan deduplikasi canggih: status metrik statis hanya didorong ke pangkalan data fisik TimescaleDB jika terjadi pergeseran fisik bermakna (perubahan status kabel atau eskalasi suhu ekstrem), sementara penulisan beruntun akibat badai paket *trap* dibatasi lajunya secara seketika di dalam RAM. Hal ini menjamin *I/O Wait* (iowait) tetap datar.
*   **Penyelamatan Siklus CPU Perangkat Keras Jaringan**: Meniadakan *polling* metrik kecepatan berfrekuensi tinggi membebaskan prosesor router utama dari beban interupsi interogasi konstan.
*   **Pemecahan Kode Sederhana & Aman Tanpa Peringatan**: Memanfaatkan sistem tipe ketat Rust untuk menjamin tidak ada kebocoran *file descriptor* atau *panic* saat menghadapi paket *trap* tidak terduga.

---

## 4. Peta Jejak Implementasi

1.  **Modul Rust Engine (`rust_engine/src/snmp/mod.rs`)**:
    *   Mendefinisikan kerangka *zero-copy codec*, `SnmpPollerEngine`, dan `SnmpTrapReceiverEngine` yang dilengkapi perisai deduplikasi memori serempak (`last_flushed_time` dan `trap_debounce_guard` via `DashMap`) untuk memotong akses tulis fisik berlebih ke *hard disk*.
    *   Diverifikasi melalui `cargo check`. Pada 31 Mei 2026 masih ada satu warning lama untuk method `NasIpCache::len` yang belum digunakan; dokumen tidak mengklaim zero-warning sampai warning tersebut diselesaikan secara terpisah.
2.  **Konfigurasi Parameter (`rust_engine/src/config.rs`)**:
    *   Mendukung penyesuaian kustom melalui variabel lingkungan `SNMP_TRAP_PORT` dan `SNMP_POLLER_INTERVAL_SECS`.
3.  **Catatan Rujukan Historis**:
    *   Cetak biru lama `03_SNMP_Rust_Migration_Blueprint.md` tetap dipertahankan sebagai pengarah tautan menuju dokumen otoritatif ini.

---

## 5. Catatan Insiden & Stabilisasi Skema Pangkalan Data (13 Mei 2026)

Selama pengaktifan penuh subsistem analitik telemetri antarmuka historis (*Continuous Aggregate Analytics Engine*), ditemukan kegagalan sinkronisasi inventaris antarmuka pada sisi klien (*Failed to synchronize infrastructure registry*) yang bersumber dari galat basis data `UndefinedTableError: relation "nas_interface_telemetry" does not exist`.

**Akar Masalah (*Root Cause*) & Solusi**:
1.  **Koreksi Rujukan `down_revision` Alembic**: Templat migrasi awal menggunakan nama berkas (`2026_05_12_1409_c92ad3c49637_add_index_on_nas_ip`) sebagai ID revisi rujukan, yang memicu `KeyError` di mesin pelacak Alembic. Rujukan ini telah diperbaiki secara presisi menjadi string revisi internal asli (`c92ad3c49637`).
2.  **Kepatuhan Eksekusi Pernyataan Siap `asyncpg` (*Prepared Statement Semicolon Constraint*)**: Driver asinkron `asyncpg` memperlakukan seluruh teks yang diteruskan ke `op.execute(...)` sebagai pernyataan siap (*prepared statement*) dan menolak pemisahan beberapa perintah independen menggunakan titik koma. Pernyataan pembuatan indeks beruntun telah dipisahkan ke dalam blok-blok eksekusi tunggal yang aman.
3.  **Hasil Akhir**: Sinkronisasi basis data berhasil diterapkan otomatis saat peluncuran kontainer (*Safe Migrate Sequence*), dan rute API `GET /api/v1/radius/nas` terlindungi sempurna di balik protokol otentikasi.

---

## 6. Catatan Insiden Paket Telemetri Terbuang pada Konsumen Rust Engine (13 Mei 2026)

Melalui penelusuran log peladen mendalam, terdeteksi bahwa *thread* konsumsi telemetri Zabbix pada Rust Engine (`telemetry_consumer.rs`) secara konstan menggagalkan proses deserialisasi paket pembaruan dari RabbitMQ dengan pesan galat:
`Failed to deserialize payload: missing field 'index'. Raw: {"cpu_percent":2.8125,...`

**Akar Masalah (*Root Cause*) & Solusi**:
1.  **Inkonsistensi Kontrak Antarmuka**: Peladen Go Engine mengirimkan deret antarmuka jaringan yang ditemukan tanpa menyertakan properti `index`, sementara struktur mentah `InterfaceMetric` pada Rust Engine (`rust_engine/src/models.rs`) mengharuskan ketersediaan properti tersebut secara ketat, menyebabkan penolakan instan dan hilangnya seluruh paket metrik perangkat per siklus 5 detik.
2.  **Tindakan Pembenahan**: Kami telah menanamkan anotasi `#[serde(default)]` secara eksplisit pada properti `index` di dalam struktur `InterfaceMetric`. Sistem kini menerima muatan dengan mulus tanpa membuang paket (*zero payload dropping*), memastikan seluruh detak metrik antarmuka masuk sempurna ke basis data riil TimescaleDB.


---

## 7. Koreksi Implementasi Terverifikasi (31 Mei 2026)

```text
# [2026-05-31] Codex
# CHANGE  : Menetapkan ownership Redis DB0 per channel dan bounded scheduling untuk NAS telemetry.
# REASON  : Mengurangi process burst, write amplification, race antar-writer, dan telemetry palsu pada host penelitian terbatas.
# IMPACT  : Rust SNMP/ICMP/accounting/flow, backend NAS overlay, NATS, dan frontend NAS.
# REF     : NAS-RESOURCE-OPTIMIZATION
```

- Rust SNMP asset heartbeat default adalah `300s`; SNMP `v1`, `v2c`, dan `v3 authPriv` tetap didukung sesuai konfigurasi NAS yang sudah ada.
- ICMP dipisahkan ke `cniap:nas:{<id>}:icmp`, berjalan default `30s` dengan concurrency default `16`, dan write DB didebounce menjadi perubahan status atau heartbeat `300s`.
- SNMP, flow, dan RADIUS memakai key DB0 terpisah: `:snmp`, `:flow`, dan `:radius`. Backend membaca namespace baru terlebih dahulu sambil mempertahankan fallback key lama selama DEV/staging.
- Startup backend DEV merekonsiliasi lookup canonical DB0 untuk inventory lama dengan jalur lookup-only; tidak ada overwrite telemetry realtime, metadata SNMP, atau RPC eksternal.
- NATS SNMP tidak lagi bergantung pada aktivasi RabbitMQ legacy. Trap hanya mempublikasikan fakta yang benar-benar teramati tanpa metrik buatan.
- Go tetap memiliki SNMP untuk kebutuhan topology LLDP/control-plane yang terpisah; keputusan ini hanya memindahkan polling telemetry NAS ke Rust.
- [NEEDS VERIFICATION] Hypertable `nas_interface_telemetry` dan endpoint baca sudah ada, tetapi writer historis IF-counter Rust belum lengkap. Jangan menyatakan analitik port aktif penuh sebelum writer delta, rollover handling, dan staging test selesai.
- [NEEDS VERIFICATION] DEV compose masih memakai Redis standalone. Namespace DB0 sudah disiapkan untuk Cluster, tetapi client wiring Redis Cluster production tetap harus diverifikasi di staging.
