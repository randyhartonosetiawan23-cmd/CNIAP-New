# Diagram Alur Data (Data Flow Diagrams)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Author**: CNIAP Architecture Team

---

Menelusuri pergerakan data dari input hingga penyimpanan di seluruh sistem CNIAP.

## DFD Level 0 (Context Diagram)

Lihat [[02_System_Context_Diagram]] untuk level tertinggi.

## DFD Level 1 (Proses Utama)

```mermaid
graph LR
    User[User/Admin]
    Sensors[Network Assets (APs/SW/RT)]
    
    P1(1.0 Auth & Hotspot)
    P2(2.0 Data Collection & Sniffing)
    P3(3.0 Predictive Analytics AI)
    P4(4.0 eBPF Shield Filter)
    P5(5.0 Report Generation)
    
    DS1[(Identity DB)]
    DS2[(Telemetry Hypertable)]
    DS3[(Immutable Audit Logs)]
    
    User -->|Login / Hotspot| P1
    P1 -->|Verify & CoA| DS1
    P1 -->|Log Action| DS3
    
    Sensors -->|NetFlow / SNMP / Trap| P2
    P2 -->|Raw Data| P3
    P3 -->|Forecast & Anomaly| DS2
    
    Sensors -->|Packet Streams| P4
    P4 -->|Pass / Drop| Sensors
    
    User -->|Request Analytics| P5
    P5 -->|Fetch Stats| DS2
    P5 -->|PDF/CSV| User
```

## Kamus Data (Data Dictionary)

### Entitas Utama

1.  **User**: Pengguna sistem (Mahasiswa/Staf). Atribut: `id`, `username`, `password_hash`, `role`, `quota_limit`.
2.  **Device**: Aset jaringan. Atribut: `ip_address`, `mac_address`, `vendor`, `status`, `config_hash`.
3.  **FlowRecord**: Data trafik. Atribut: `src_ip`, `dst_ip`, `src_port`, `dst_port`, `protocol`, `bytes`, `timestamp`.
4.  **Alert**: Kejadian anomali. Atribut: `severity`, `source`, `message`, `status` (Open/Resolved).

---

## Retensi & Siklus Hidup Data

*   **Hot Data (Redis)**: Sesi aktif, metrik realtime (5 menit terakhir).
*   **Warm Data (Postgres)**: Transaksi aktif, log 90 hari terakhir.
*   **Cold Data (Archive)**: Log audit > 1 tahun, dipindahkan ke penyimpanan S3/Glacier terkompresi.
