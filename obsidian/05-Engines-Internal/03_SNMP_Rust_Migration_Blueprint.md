# Desain Arsitektur & Cetak Biru Migrasi: Pemindahan Penuh Subsistem SNMP ke Rust Engine

> [!WARNING]
> **DOKUMEN INI TELAH SUPERSEDED / DIBATALKAN**  
> Mengikuti evaluasi strategi pemisahan tugas skala NOC (*Separation of Concerns*), rencana pemindahan *polling* SNMP ke Rust Engine resmi dibatalkan pada 12 Mei 2026.  
> **Silakan merujuk ke dokumen keputusan baru yang sah**:  
> [03_SNMP_Asset_Heartbeat_Pivot_ADR.md](./03_SNMP_Asset_Heartbeat_Pivot_ADR.md)

---
*Catatan Historis: Seluruh fungsi kueri Throughput berkecepatan tinggi telah diserahkan sepenuhnya ke protokol **IPFIX (NetFlow v10)** di bawah kendali Rust Engine, sementara kelas SNMP di Go Engine diturunkan menjadi sekadar **Asset Heartbeat** pasif (interval 5-10 menit) untuk metrik statis perangkat keras.*
