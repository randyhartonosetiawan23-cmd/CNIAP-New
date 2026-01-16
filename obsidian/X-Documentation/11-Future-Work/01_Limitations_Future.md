# Keterbatasan & Pekerjaan Masa Depan (Limitations & Future Work)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Author**: CNIAP Engineering Team

---

Dokumen transparansi yang mencatat batasan sistem saat ini dan peta jalan pengembangan (Roadmap) menuju 2027.

---

## 1. Keterbatasan Saat Ini (Known Limitations)

### A. Skalabilitas Horizontal Database
*   **Isu**: PostgreSQL saat ini berjalan sebagai instance *Single Primary*.
*   **Dampak**: Menulis (Write) data dalam skala ekstrem (> 50k TPS) mungkin menjadi bottleneck.
*   **Solusi Sementara**: Mengandalkan Redis buffer dan TimescaleDB hypertable.
*   **Rencana**: Implementasi Database Sharding atau Read Replicas di Q3 2026.

### B. Dukungan Vendor Perangkat
*   **Isu**: Fitur otamasi penuh (ZTP) baru terverifikasi stabil untuk **Cisco IOS** dan **Mikrotik RouterOS**.
*   **Dampak**: Perangkat HP ProCurve dan Ubiquiti EdgeSwitch masih memerlukan konfigurasi manual parsial.
*   **Rencana**: Menambah driver vendor (Huawei, Juniper) di Q2 2026.

### C. Ketergantungan Internet untuk Instalasi
*   **Isu**: Proses build Docker membutuhkan akses ke registry publik (PyPI, npm, crate.io).
*   **Dampak**: Instalasi di lingkungan *Air-Gapped* (tanpa internet) sulit dilakukan.
*   **Rencana**: Menyediakan paket "Offline Bundle" (tarbal images + vendored dependencies).

---

## 2. Peta Jalan Masa Depan (Vision 2027)

### Fase 1: AI-Driven Operations (AIOps)
*   Integrasi LLM lokal (Llama 3/Mistral) untuk asisten troubleshooting ("Mengapa Wi-Fi di Gedung B lambat?").
*   Prediksi kegagalan perangkat keras (Hardware Failure Prediction) berbasis tren S.M.A.R.T dan suhu.

### Fase 2: Cloud-Native Evolution
*   Migrasi penuh dari Docker Compose ke **Kubernetes (Helm Charts)** untuk orkestrasi skala masif.
*   Dukungan untuk *Serverless Functions* sebagai plugin kustom pengguna.

### Fase 3: Beyond Campus (Multi-Tenancy)
*   Memisahkan data secara logis untuk mendukung model **MSP (Managed Service Provider)**, di mana satu instance CNIAP bisa mengelola banyak kampus berbeda secara terisolasi.
