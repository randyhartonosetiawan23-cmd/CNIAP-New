# CNIAP Infrastructure Requirements

Dokumen ini merinci persyaratan sistem minimal dan rekomendasi untuk menjalankan **Campus Network Intelligence & Automation Platform (CNIAP)** dalam lingkungan produksi berskala Enterprise.

---

## 🛡️ 1. Persyaratan Kernel (Security Shield)
Fitur **Go Engine eBPF/XDP Shield** memerlukan dukungan kernel Linux modern untuk filtrasi paket pada lapisan driver.

| Komponen | Persyaratan Minimal | Rekomendasi |
| :--- | :--- | :--- |
| **Linux Kernel** | v4.15+ | v5.15+ (LTS) |
| **BTF Support** | Tidak Wajib | Sangat Disarankan (`CONFIG_DEBUG_INFO_BTF=y`) |
| **NIC Driver** | Support XDP Generic | Support XDP Native (Mellanox, Intel i40e/ixgbe) |
| **Memory Locked** | Unlimited (`ulimit -l`) | Diatur via Docker `memlock` limit |

> [!IMPORTANT]
> Jika dijalankan di Windows (WSL v1), macOS, atau VPS dengan kernel lama, fitur akselerasi keamanan akan dinonaktifkan secara otomatis dan sistem akan jatuh ke mode filtrasi standar.

---

## ⚡ 2. Persyaratan Komputasi (Compute)
Rekomendasi *Vertical Scaling* untuk menangani throughput >100.000 flows/detik.

### 2.1 Node Utama (Backend & Engines)
- **CPU**: Minimal 4 Cores (Modern x86_64 dengan instruksi AVX2 disarankan untuk Rust/Go).
- **RAM**: Minimal 8 GB (16 GB disarankan jika menjalankan stack Zabbix penuh).
- **Disk**: NVMe SSD sangat disarankan untuk **TimescaleDB** guna mendukung operasi I/O tinggi pada data deret waktu (time-series).

### 2.2 Node Data (Redis HA)
- **RAM**: Minimal 1 GB per node (3 node total untuk Sentinel).
- **Latency**: Antar node Redis harus < 1ms untuk mencegah kegagalan sinkronisasi.

---

## 🌐 3. Konfigurasi Jaringan
- **Port Visibility**:
    - `1812/1813 UDP`: FreeRADIUS Auth/Acct.
    - `8000 TCP`: Backend API.
    - `3000 TCP`: Frontend UI.
    - `5672 TCP`: RabbitMQ (Internal).
    - `26379 TCP`: Redis Sentinel (Internal Cluster).
- **MTU**: Standar 1500 (Jumbo frames 9000 disarankan untuk core monitoring).

---

## 📋 4. Checklist Kesiapan Produksi
- [ ] Kernel Linux >= 5.4.
- [ ] Docker Engine >= 24.0.
- [ ] RAM Bebas > 4 GB.
- [ ] Konektivitas ke RabbitMQ Broker stabil.
- [ ] Sertifikat SSL/TLS untuk API Key Guard sudah terpasang.

---
**Dokumen ini diperbarui pada Januari 2026.**
