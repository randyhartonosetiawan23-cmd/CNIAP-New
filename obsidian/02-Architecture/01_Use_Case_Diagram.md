# Diagram Kasus Penggunaan (Use Case Diagrams)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Author**: CNIAP Architecture Team

---

Mendefinisikan interaksi antara aktor (pengguna/sistem) dengan fitur-fitur CNIAP Enterprise.

```mermaid
%% Theme Neutral Styling (Light/Dark Mode Safe)
usecaseDiagram
    actor "Mahasiswa" as Student
    actor "Staf IT" as Admin
    actor "Keuangan" as Finance
    actor "Sistem Eksternal" as ExtSys

    package "CNIAP Enterprise Platform" {
        usecase "Login Portal (SSO)" as UC1
        usecase "Beli Voucher Wi-Fi" as UC2
        usecase "Lihat Penggunaan Data" as UC3
        
        usecase "Monitor Jaringan (Dashboard)" as UC4
        usecase "Manajemen Perangkat (ZTP)" as UC5
        usecase "Audit Log Keamanan" as UC6
        usecase "Konfigurasi Kebijakan" as UC7
        usecase "Prediksi Trafik AI" as UC10
        usecase "Mitigasi DDoS (eBPF)" as UC11
        
        usecase "Generate Laporan Pendapatan" as UC8
        usecase "Rekonsiliasi Pembayaran" as UC9
    }

    Student --> UC1
    Student --> UC2
    Student --> UC3
    
    Admin --> UC1
    Admin --> UC4
    Admin --> UC5
    Admin --> UC6
    Admin --> UC7
    Admin --> UC10
    Admin --> UC11
    
    Finance --> UC1
    Finance --> UC8
    Finance --> UC9
    
    ExtSys --> UC2 : Payment Callback
    ExtSys --> UC5 : SNMP Trap
```

## Deskripsi Aktor

1.  **Mahasiswa/Staf (End User)**: Pengguna layanan jaringan. Fokus pada konektivitas dan layanan mandiri (self-service).
2.  **Staf IT (Administrator)**: Pengelola infrastruktur. Memiliki akses penuh ke telemetry, konfigurasi, dan keamanan.
3.  **Keuangan (Finance Officer)**: Memantau aspek monetisasi voucher. Hanya memiliki akses ke modul Billing & Report.
4.  **Sistem Eksternal**: Payment Gateway (Midtrans), Perangkat Jaringan, Server Direktori (LDAP).

---

## Alur Aktivitas Kritis (Critical Activity Flows)

### Flow A: Admin Login (Secure RBAC)
```mermaid
flowchart TD
    Start([Start]) --> Input[Admin enters Creds]
    Input --> Auth{Credentials Valid?}
    
    Auth -- No --> Err[Show Error] --> Input
    Auth -- Yes --> MFA{MFA Enabled?}
    
    MFA -- Yes --> InputMFA[Enter TOTP]
    InputMFA --> VerifyMFA{MFA Valid?}
    VerifyMFA -- No --> Err
    
    MFA -- No --> GenToken[Generate JWT]
    VerifyMFA -- Yes --> GenToken
    
    GenToken --> RBAC[Check Role Permissions]
    RBAC --> Dashboard[Redirect to Dashboard]
    Dashboard --> End([End])
```

### Flow B: Policy Enforcement (Zero Trust)
```mermaid
flowchart TD
    Start([Packet Arrives at NAS]) --> RadiusReq[RADIUS Access-Request]
    RadiusReq --> Rust[Rust Engine Processing]
    
    Rust --> CheckCache{User in Redis?}
    
    CheckCache -- No --> DbLookup[Query DB]
    DbLookup --> UpdateCache[Update Redis]
    
    CheckCache -- Yes --> CheckQuota{Quota > 0?}
    UpdateCache --> CheckQuota
    
    CheckQuota -- No --> Reject[Send Access-Reject]
    Reject --> End
    
    CheckQuota -- Yes --> Policy[Apply QoS Attributes]
    Policy --> Accept[Send Access-Accept]
    Accept --> End
```
