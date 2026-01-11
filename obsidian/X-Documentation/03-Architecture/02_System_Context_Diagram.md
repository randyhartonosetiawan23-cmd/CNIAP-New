# Diagram Konteks Sistem (System Context - C4 Level 1)

Memberikan gambaran besar tentang bagaimana CNIAP berinteraksi dengan dunia luar.

```mermaid
C4Context
    title Diagram Konteks Sistem - CNIAP Enterprise (2026)
    
    Person(admin, "Administrator IT", "Mengelola infrastruktur dan kebijakan keamanan.")
    Person(user, "User Kampus", "Mengakses internet dan portal layanan mandiri.")
    
    System(cniap, "CNIAP System", "Platform Manajemen Jaringan Terpadu.\nMenangani Auth, Monitoring, Billing, dan Otomasi.")
    
    System_Ext(net_dev, "Perangkat Jaringan", "Switch, Access Point, Router (Cisco/HPE/Mikrotik).")
    System_Ext(payment, "Payment Gateway", "Midtrans/Xendit untuk pembayaran voucher.")
    System_Ext(email, "Email Service", "SMTP Relay untuk notifikasi dan OTP.")
    System_Ext(identity, "Identity Provider", "LDAP/AD Eksternal (Opsional).")

    Rel(admin, cniap, "Konfigurasi & Monitoring", "HTTPS")
    Rel(user, cniap, "Login & Beli Voucher", "HTTPS")
    
    Rel(cniap, net_dev, "Otomasi & Telemetry", "SSH, SNMP, NETCONF")
    Rel(cniap, payment, "Proses Transaksi", "REST API")
    Rel(cniap, email, "Kirim Notifikasi", "SMTP")
    Rel(cniap, identity, "Sinkronisasi User", "LDAPS")

    UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
```

## Batasan Sistem (System Boundaries)
*   **Internal**: Seluruh logika bisnis, database, dan mesin analitik berada di dalam batas CNIAP.
*   **Eksternal**: Perangkat keras jaringan dan layanan pihak ketiga (Pembayaran, Email) diperlakukan sebagai dependensi eksternal yang tidak dipercaya penuh (Zero Trust).
