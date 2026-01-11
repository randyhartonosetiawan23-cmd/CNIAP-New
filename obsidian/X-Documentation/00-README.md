# Binder Dokumentasi Enterprise (Enterprise Documentation Binder)
**Campus Network Intelligence & Access Platform (CNIAP)**

> **Status**: Sertifikasi Siap Produksi (Enterprise Edition v2.2.0)
> **Versi Dokumen**: 2.2.0 (Januari 2026)
> **Standar**: Enterprise Excellence (Zero Trust, eBPF Shield, Adaptive AI, OWASP ASVS 5.0)

---

## 📌 Pengantar (Introduction)

Dokumentasi ini adalah sumber kebenaran tunggal (*Single Source of Truth*) untuk seluruh aspek teknis, operasional, dan manajerial CNIAP. Disusun secara terstruktur untuk memudahkan navigasi dari konsep strategis hingga detail implementasi tingkat rendah.

**Prinsip Dokumentasi:**
1.  **Lengkap & Detail**: Mencakup setiap komponen tanpa asumsi.
2.  **Berbasis Standar**: Mengacu pada referensi global (NIST, OWASP, ISO).
3.  **Selalu Relevan**: Diperbarui seiring evolusi kode (Live Documentation).

---

## 📚 Daftar Isi (Table of Contents)

### 🧱 Bagian 1: Fondasi & Strategi
Dokumen strategis yang mendasari keputusan teknis.

| Dokumen | Deskripsi | Standar Terkait |
| :--- | :--- | :--- |
| **[[01-Executive-Summary/01_Executive_Summary]]** | Ringkasan Eksekutif & Business Value | ISO 27001 (Context) |
| **[[01-Executive-Summary/Competitive-Analysis]]** | **[BARU]** Analisis Kompetitif & ROI (Definitive) | Strategic Gap |
| **[[02-Problem-Statement/01_Gap_Analysis]]** | Analisis Kesenjangan & Solusi | - |
| **[[19-DDD-Architecture]]** | **[PENTING]** Standar Arsitektur & Rekayasa | DDD, CLEAN, SOLID |
| **[[20-Branding-Guidelines]]** | Sistem Desain & Identitas Visual | WCAG 2.2, UI/UX |

### 🛡️ Bagian 2: Keamanan & Kepatuhan (Security First)
Pilar utama CNIAP: Keamanan tanpa kompromi.

| Dokumen | Deskripsi | Standar Terkait |
| :--- | :--- | :--- |
| **[[07-Security/01_Security_Architecture]]** | Arsitektur Keamanan Zero Trust |nist SP 800-207, OWASP |
| **[[07-Security/02_Threat_Model_STRIDE]]** | Analisis Ancaman (Threat Modeling) | STRIDE, Risk Mgmt |
| **[[07-Security/03_ASVS_5.0.0_Compliance]]** | Verifikasi Kepatuhan Keamanan Aplikasi | OWASP ASVS 5.0 (2025) |
| **[[07-Security/04_Security_Testing]]** | Strategi Pengujian Keamanan (Pen-Test) | OSSTMM, PTES |

### 🏛️ Bagian 3: Arsitektur Sistem
Cetak biru teknis aplikasi dan infrastruktur.

| Dokumen | Deskripsi | Standar Terkait |
| :--- | :--- | :--- |
| **[[03-Architecture/01_Use_Case_Diagram]]** | Skenario Penggunaan Sistem | UML 2.5 |
| **[[03-Architecture/03_High_Level_Architecture]]** | Diagram Big Picture & Integrasi Komponen | C4 Model |
| **[[03-Architecture/04_Deployment_Diagram]]** | Topologi Infrastruktur Deployment | Docker, K8s |
| **[[15-Frontend-Architecture/01_Overview]]** | Arsitektur Frontend Next.js | React 19, a11y |

### ⚙️ Bagian 4: Mesin Backend (Backend Engines)
Detail implementasi layanan mikro dan logika bisnis.

| Dokumen | Deskripsi | Teknologi |
| :--- | :--- | :--- |
| **[[14-Backend-Modules/01_Overview]]** | Arsitektur Modul Python (FastAPI) | Python 3.13 |
| **[[16-Go-Engine/01_Overview]]** | High-Performance Network Engine (eBPF Shield) | Go 1.25.5 |
| **[[17-Rust-Engine/01_Overview]]** | Low-Level Packet Processing & Analytics | Rust 2024 |
| **[[05-Widget-Engine/01_Widget_Engine_Design]]** | Sistem Widget Dinamis | JSON Schema |

### 🔌 Bagian 5: Otomasi & Jaringan
Kontrol infrastruktur fisik dan virtual.

| Dokumen | Deskripsi | Standar Terkait |
| :--- | :--- | :--- |
| **[[21-Network-Automation]]** | Orkestrasi Perangkat & ZTP | NETCONF, YANG |
| **[[06-Integrations/01_Source_Integration]]** | Integrasi Pihak Ketiga (Radius, Payment) | REST, Webhook |

### 📈 Bagian 6: Manajemen Proyek & Operasional
Proses pengembangan dan pemeliharaan sistem.

| Dokumen | Deskripsi | Metodologi |
| :--- | :--- | :--- |
| **[[13-Project-Management/01_Methodology_SecureSDLC]]** | Metodologi Pengembangan Aman | Secure SDLC, Agile |
| **[[13-Project-Management/02_CI_CD_Pipeline]]** | Pipa DevOps & Otomasi Rilis | GitHub Actions |
| **[[10-Production/01_Production_Environment]]** | Panduan Setup Produksi | Linux Hardening |

### 📚 Bagian 7: Referensi & Arsip

| Dokumen | Deskripsi |
| :--- | :--- |
| **[[12-Appendix/01_Appendix]]** | Glosarium & Referensi API |
| **[[08-Database/01_Database_Design]]** | Skema Database & ERD |

---

> *"Excellence is an art won by training and habituation."* — Aristotle
