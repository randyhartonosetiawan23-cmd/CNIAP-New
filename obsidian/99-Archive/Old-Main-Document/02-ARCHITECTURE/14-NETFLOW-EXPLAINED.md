# 📡 NetFlow: Architecture & Version Comparison

## 1. Apa itu NetFlow?

**NetFlow** adalah protokol jaringan yang dikembangkan oleh Cisco untuk mengumpulkan informasi tentang lalu lintas IP (IP traffic). NetFlow sering disebut sebagai "CCTV-nya Jaringan".

Jika **SNMP** memberitahu kita *seberapa banyak* bandwidth yang digunakan (kuantitas), **NetFlow** memberitahu kita *siapa* yang menggunakannya dan *untuk apa* (kualitas/detail).

### Konsep "Flow" (Aliran)
Sebuah *flow* didefinisikan sebagai urutan paket unidirectional (satu arah) yang memiliki **7 Key Fields** yang sama:
1.  **Source IP** (Siapa pengirim?)
2.  **Destination IP** (Siapa penerima?)
3.  **Source Port** (Aplikasi pengirim?)
4.  **Destination Port** (Aplikasi penerima - misal 80 untuk Web, 443 untuk HTTPS)
5.  **IP Protocol** (TCP/UDP/ICMP)
6.  **Ingress Interface** (Masuk dari port router mana?)
7.  **Type of Service (ToS)** (Prioritas trafik)

Ketika router mendeteksi paket dengan 7 atribut ini, ia akan membuat entry di **NetFlow Cache**. Ketika koneksi selesai (atau timeout), router mengirimkan ringkasan flow tersebut (bukan isi paketnya, hanya metadatanya) ke **NetFlow Collector** (Server kita).

---

## 2. Perbedaan NetFlow v5 vs v9

### 🟢 NetFlow v5 (The Standard Legacy)
Versi ini adalah yang paling umum digunakan, paling sederhana, dan sangat cepat untuk diproses.

*   **Format Tetap (Fixed Layout):** Struktur paket selalu sama.
*   **Hanya IPv4:** Tidak mendukung IPv6 atau MAC Address.
*   **Efisien:** Karena formatnya kaku, server (Collector) bisa memprosesnya dengan sangat cepat (hanya perlu "menempelkan" struktur data ke byte yang diterima).
*   **Isi Paket:**
    *   *Header*: Versi, Count, Uptime, UNIX Secs, Sequence.
    *   *Records*: Src/Dst IP, NextHop, SNMP Indicies, Pkts, Octets (Bytes), Start/End Time, Ports, Flags.

### 🔵 NetFlow v9 (The Flexible Standard)
Versi ini dibuat untuk mengatasi keterbatasan v5. v9 adalah "Template-based". Router bisa memilih data apa saja yang mau dikirim.

*   **Format Dinamis (Template-Based):** Router sesekali mengirimkan "Template FlowSet" yang memberitahu Collector format datanya.
*   **Support Segalanya:** IPv6, MAC Address, BGP Next Hop, MPLS Labels, VLAN ID, dll.
*   **Kompleks:** Collector harus "smart". Ia harus menyimpan Template yang dikirim router. Jika Collector menerima Data tanpa punya Template-nya, data tersebut tidak bisa dibaca.
*   **Basis IPFIX:** NetFlow v9 adalah dasar dari protokol standar industri **IPFIX**.

### ⚔️ Tabel Perbandingan

| Fitur | NetFlow v5 | NetFlow v9 |
|-------|------------|------------|
| **Kompleksitas** | Rendah (Fixed Struct) | Tinggi (Template Parsing) |
| **Dukungan IP** | IPv4 Only | IPv4 & IPv6 |
| **Layer 2 (MAC)** | Tidak Ada | Bisa dikonfigurasi |
| **Parsing Speed** | Sangat Cepat (Zero-Copy) | Cepat (Tapi butuh lookup template) |
| **Penggunaan** | Monitoring Bandwidth Dasar | Security Forensics, IPv6, DPI |
| **Overhead** | Rendah | Sedang (Kirim template berulang) |

---

## 3. Mengapa Menggunakan Rust untuk NetFlow?

Dalam arsitektur CNIAP, kita memilih **Rust Engine** untuk menangani NetFlow. Mengapa bukan Python atau Go?

### 1. Volume Data (High Frequency)
Router mikrotik di kampus bisa mengirimkan ribuan flow per detik (UDP).
*   **Python:** Cenderung lambat untuk parsing binary raw loop-per-loop.
*   **Rust:** Memiliki performa setara C++. Bisa menangani 100,000+ flows/detik tanpa "Garbage Collection Pause" (jeda sesaat untuk bersih-bersih memori) yang dimiliki Go atau Java.

### 2. Zero-Copy Parsing (Efisiensi Memori)
Untuk **NetFlow v5**, strukturnya fixed. Di Rust, kita bisa memetakan *raw bytes* dari jaringan langsung ke *struct* tanpa perlu menyalin memori (Zero-copy).
*   *Contoh:* Paket masuk di RAM -> Rust baca sebagai Struct -> Kirim ke DB. Hemat CPU & RAM.

### 3. Keamanan Memori
Parsing protokol binary rentan terhadap *Buffer Overflow* (jika hacker mengirim paket jahat yang panjangnya tidak sesuai). Rust menjamin keamanan memori (Memory Safety) secara default, sehingga Collector kita tidak akan crash atau di-hack lewat paket NetFlow yang rusak.

---

## 4. Implementasi di CNIAP

### Strategi Fase 4 (Data Plane)
1.  **Mulai dengan NetFlow v5:**
    *   Karena Mikrotik mendukung v5 dengan baik.
    *   Mudah diimplementasikan (Rust Struct).
    *   Cukup untuk kebutuhan dasar (Siapa habiskan bandwidth berapa, Top Talkers).

2.  **Upgrade ke v9 (Nanti):**
    *   Jika kita butuh IPv6 monitoring.
    *   Jika kita butuh tracking MAC Address via NetFlow.

### Arsitektur Data
```mermaid
flowchart LR
    ROUTER(Mikrotik\nRouter) -- UDP:2055 --> COLLECTOR(Rust Engine\nNetFlow Collector)
    COLLECTOR -- 5-sec Aggregation --> AGG(Aggregator\nIn-Memory)
    AGG -- Insert Batch --> DB[(TimescaleDB)]
    AGG -- Top Talkers --> RMQ(RabbitMQ)
    RMQ --> DASHBOARD(FastAPI\nReal-time Dashboard)
```

**Kesimpulan:**
Kita akan mulai membuat **NetFlow v5 Collector** menggunakan **Rust**. Ini akan memberikan visibilitas total terhadap penggunaan bandwidth kampus secara *real-time* dan sangat detail.
