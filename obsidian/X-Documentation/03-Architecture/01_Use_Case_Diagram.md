# Diagram Kasus Penggunaan (Use Case Diagrams)

Mendefinisikan interaksi antara aktor (pengguna/sistem) dengan fitur-fitur CNIAP Enterprise.

```mermaid
UusecaseDiagram
    actor Mhs as "Mahasiswa"
    actor IT as "Staf IT"
    actor Keu as "Keuangan"
    actor Sys as "Sistem Eksternal"

    usecase "Login Portal (SSO)" as UC1
    usecase "Beli Voucher Wi-Fi" as UC2
    usecase "Lihat Data Usage" as UC3
    usecase "Monitor Dashboard" as UC4
    usecase "Manajemen Perangkat" as UC5
    usecase "Audit Log" as UC6
    usecase "Konfigurasi Kebijakan" as UC7
    usecase "Laporan Pendapatan" as UC8
    usecase "Rekonsiliasi Bayar" as UC9
    usecase "Prediksi AI" as UC10
    usecase "Anti-DDoS" as UC11

    Mhs --> UC1
    Mhs --> UC2
    Mhs --> UC3

    IT --> UC1
    IT --> UC4
    IT --> UC5
    IT --> UC6
    IT --> UC7
    IT --> UC10
    IT --> UC11

    Keu --> UC1
    Keu --> UC8
    Keu --> UC9

    Sys --> UC2
    Sys --> UC5

```

## Deskripsi Aktor

1.  **Mahasiswa/Staf (End User)**: Pengguna layanan jaringan. Fokus pada konektivitas dan layanan mandiri (self-service).
2.  **Staf IT (Administrator)**: Pengelola infrastruktur. Memiliki akses penuh ke telemetry, konfigurasi, dan keamanan.
3.  **Keuangan (Finance Officer)**: Memantau aspek monetisasi voucher. Hanya memiliki akses ke modul Billing & Report.
4.  **Sistem Eksternal**: Payment Gateway (Midtrans), Perangkat Jaringan, Server Direktori (LDAP).
