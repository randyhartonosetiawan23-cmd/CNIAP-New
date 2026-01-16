# Dokumentasi Fitur CNIAP - Master Index

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **System**: CNIAP Enterprise v2.2.0

Direktori ini berisi dokumentasi lengkap dan terperinci untuk setiap fitur utama sistem CNIAP. Setiap fitur dijelaskan secara komprehensif mencakup cara kerja, arsitektur, integrasi, dan alur data.

---

## Daftar Fitur (Terpisah per Dokumen)

### Domain Inti (Core Domains)

| No | Dokumen | Modul | Deskripsi |
| :--- | :--- | :--- | :--- |
| 01 | [Identity Management](./01_Identity_Management.md) | `identity` | Manajemen user, role, permission, RBAC/ABAC |
| 02 | [Authentication System](./02_Authentication_System.md) | `auth` | Login, JWT, Session, MFA, Account Lockout |
| 03 | [RADIUS Integration](./03_RADIUS_Integration.md) | `radius` | FreeRADIUS, RadAcct, CoA, Disconnect |
| 04 | [Policy Engine](./04_Policy_Engine.md) | `policy` | Network policy, Access policy, Rate limiting |
| 05 | [Billing & Voucher](./05_Billing_Voucher.md) | `billing` | Voucher generation, Payment, Transactions |
| 06 | [Hotspot Portal](./06_Hotspot_Portal.md) | `hotspot` | Captive portal, Guest auth, Bandwidth mgmt |

### Domain Infrastruktur (Infrastructure Domains)

| No | Dokumen | Modul | Deskripsi |
| :--- | :--- | :--- | :--- |
| 07 | [Network Topology](./07_Network_Topology.md) | `topology` | Device discovery, Mapping, Visualization |
| 08 | [IPAM (IP Address Management)](./08_IPAM.md) | `ipam` | Subnet management, DHCP, IP allocation |
| 09 | [Network Automation](./09_Network_Automation.md) | `automation` | Config push, Template, Scheduled tasks |
| 10 | [Traffic Analysis](./10_Traffic_Analysis.md) | `traffic` | NetFlow, Bandwidth monitoring, Usage stats |

### Domain Intelijen (Intelligence Domains)

| No | Dokumen | Modul | Deskripsi |
| :--- | :--- | :--- | :--- |
| 11 | [Analytics & Reporting](./11_Analytics_Reporting.md) | `analytics` | Dashboard, Reports, Data aggregation |
| 12 | [AI & Anomaly Detection](./12_AI_Anomaly_Detection.md) | `ai` | ML-based detection, Pattern analysis |
| 13 | [Observability](./13_Observability.md) | `observability` | Logging, Metrics, Tracing, Alerting |

### Domain Pendukung (Supporting Domains)

| No | Dokumen | Modul | Deskripsi |
| :--- | :--- | :--- | :--- |
| 14 | [System Configuration](./14_System_Configuration.md) | `system`, `config` | Settings, Preferences, System health |
| 15 | [Academic Integration](./15_Academic_Integration.md) | `academic` | Student/Staff sync, Academic calendar |
| 16 | [Security Features](./16_Security_Features.md) | `security` | Audit, Privacy controls, Compliance |

---

## Cara Membaca Dokumentasi

Setiap dokumen fitur memiliki struktur yang konsisten:

1.  **Overview**: Ringkasan fitur dan tujuan bisnis
2.  **Arsitektur**: Diagram komponen dan relasi antar-modul
3.  **Model Data**: Entity, tabel, dan relasi database
4.  **API Endpoints**: Daftar endpoint REST dengan request/response
5.  **Alur Kerja (Workflow)**: Sequence diagram untuk use case utama
6.  **Integrasi**: Bagaimana fitur terhubung dengan modul lain
7.  **Konfigurasi**: Environment variables dan settings
8.  **Troubleshooting**: Masalah umum dan solusinya

---

## Referensi Silang

*   [Engineering Reference](../99-Engineering-Reference/00_README.md) - Standar teknis
*   [Architecture Deep Dive](../51-Architecture-Deep-Dive/00_README.md) - Arsitektur sistem
*   [API Documentation](../../backend/docs/openapi.json) - OpenAPI Spec
