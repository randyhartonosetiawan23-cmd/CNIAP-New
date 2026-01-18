# Diagram Kasus Penggunaan (Use Case Diagrams)

Mendefinisikan interaksi antara aktor (pengguna/sistem) dengan fitur-fitur CNIAP Enterprise.

```mermaid
usecaseDiagram
    actor "Mahasiswa" as Student
    actor "Staf IT" as Admin
    actor "Keuangan" as Finance
    actor "Sistem Eksternal" as ExtSys

    package "CNIAP Enterprise Platform" {
        %% Layanan Mandiri
        usecase "Login Portal (SSO)" as UC1
        usecase "Beli Voucher Wi-Fi" as UC2
        usecase "Lihat Penggunaan Data" as UC3
        
        %% Manajemen Jaringan & Keamanan
        usecase "Monitor Jaringan (Dashboard)" as UC4
        usecase "Manajemen Perangkat (ZTP)" as UC5
        usecase "Audit Log Keamanan" as UC6
        usecase "Konfigurasi Kebijakan" as UC7
        usecase "Prediksi Trafik AI" as UC10
        usecase "Mitigasi DDoS (eBPF)" as UC11
        
        %% Manajemen Keuangan
        usecase "Generate Laporan Pendapatan" as UC8
        usecase "Rekonsiliasi Pembayaran" as UC9
    }

    %% Relasi Mahasiswa
    Student --> UC1
    Student --> UC2
    Student --> UC3
    
    %% Relasi Admin
    Admin --> UC1
    Admin --> UC4
    Admin --> UC5
    Admin --> UC6
    Admin --> UC7
    Admin --> UC10
    Admin --> UC11
    
    %% Relasi Keuangan
    Finance --> UC1
    Finance --> UC8
    Finance --> UC9
    
    %% Relasi Eksternal
    ExtSys --> UC2 : Payment Callback
    ExtSys --> UC5 : SNMP Trap
```

## Deskripsi Aktor

1.  **Mahasiswa/Staf (End User)**: Pengguna layanan jaringan. Fokus pada konektivitas dan layanan mandiri (self-service).
2.  **Staf IT (Administrator)**: Pengelola infrastruktur. Memiliki akses penuh ke telemetry, konfigurasi, dan keamanan.
3.  **Keuangan (Finance Officer)**: Memantau aspek monetisasi voucher. Hanya memiliki akses ke modul Billing & Report.
4.  **Sistem Eksternal**: Payment Gateway (Midtrans), Perangkat Jaringan, Server Direktori (LDAP).
