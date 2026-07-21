# Master Engineering Reference (Referensi Teknis Utama)

<!-- 2026-07-20 / Update frontend references / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

> **Version**: 4.0.0  
> **Last Updated**: 20 Juli 2026  
> **Status**: ✅ Single Source of Truth  
> **Direktori**: `X-Documentation/99-Engineering-Reference/`

Direktori ini adalah **ensiklopedia teknis** definitif untuk seluruh proyek CNIAP Enterprise. Setiap file dalam direktori ini merupakan referensi yang lengkap, mendalam, dan dapat dieksekusi (*actionable*), mencakup versi teknologi, konfigurasi, pola desain, kode contoh, dan aturan wajib (*mandatory rules*).

---

## Tujuan & Ruang Lingkup

1.  **Single Source of Truth**: Menghilangkan pengetahuan lisan (*tribal knowledge*). Semua standar harus tertulis di sini.
2.  **Onboarding Accelerator**: Anggota tim baru dapat memahami seluruh stack teknologi hanya dengan membaca direktori ini.
3.  **Audit & Compliance Ready**: Dokumentasi lengkap untuk memenuhi pertanyaan auditor keamanan atau kualitas.
4.  **Living Document**: Diperbarui setiap kali ada upgrade versi, penambahan library, atau perubahan kebijakan.

---

## Struktur Direktori & Navigasi

Direktori ini dibagi menjadi **7 Bagian (Parts)** yang mencakup seluruh ekosistem teknologi.

### Part 1: Backend (Python FastAPI)
Referensi lengkap untuk runtime Python, framework FastAPI, ORM SQLAlchemy, dan tooling backend.

| Dokumen | Cakupan |
| :--- | :--- |
| [[01_Python_Runtime_Environment]] | Versi Python, Virtual Env (`uv`), Struktur `pyproject.toml`, Type Hinting Rules. |
| [[02_FastAPI_Framework_Deep_Dive]] | Routing, Dependency Injection, Middleware, Lifecycle Hooks, Request/Response Model. |
| [[03_SQLAlchemy_ORM_Patterns]] | Model Definition, Session Management, Query Patterns, Relationship, Migration (Alembic). |
| [[04_Dependency_Management_UV]] | Lock File, Adding/Removing Deps, Security Audit, Dependency Tree. |
| [[05_Testing_Strategy_Pytest]] | Unit Test, Integration Test, Fixtures, Mocking, Coverage Target. |

---

### Part 2: High-Performance Engines (Rust & Go)
Referensi untuk service yang ditulis dalam bahasa kompilasi untuk performa tinggi.

| Dokumen | Cakupan |
| :--- | :--- |
| [[06_Rust_Toolchain_Reference]] | Cargo, Crate Structure, Ownership/Borrowing, Async (Tokio), Error Handling, Build Config. |
| [[07_Go_Toolchain_Reference]] | Go Modules, Project Layout, Goroutines/Channels, Context, HTTP/GRPC Clients. |
| [[08_Inter_Service_Communication]] | RabbitMQ Messaging, Payload Schema, Routing Keys, Retry Policies. |

---

### Part 3: Frontend (Vite & React)
Referensi untuk aplikasi web sisi klien dan server.

| Dokumen | Cakupan |
| :--- | :--- |
| [[09_Vite_React_Architecture]] | Single Page Application (SPA), Client-Side Routing, Query Caching, Data Fetching. |
| [[10_React_Component_Standards]] | Functional Components, Hooks Rules, Props Interface, Composition Patterns. |
| [[11_State_Styling_Accessibility]] | Zustand/Context, Tailwind CSS Config, WCAG 2.2 Checklist, ARIA Best Practices. |

---

### Part 4: Infrastructure (Docker & Deployment)
Referensi untuk containerisasi dan orkestrasi.

| Dokumen | Cakupan |
| :--- | :--- |
| [[12_Docker_Containerization]] | Dockerfile Best Practices, Multi-Stage Build, Image Security, Runtime Args. |
| [[13_Deployment_Orchestration]] | Docker Compose, Environment Separation, Secrets Mounting, Health Checks. |

---

### Part 5: Security & Governance
Referensi untuk kontrol akses, kebijakan, dan kepatuhan.

| Dokumen | Cakupan |
| :--- | :--- |
| [[14_RBAC_Policy_Engine]] | Role Definition, Permission Model, ScopeGuard Implementation, Policy Enforcement. |
| [[15_Secrets_Audit_Compliance]] | Secret Storage, Key Rotation, Audit Log Structure, NIST/OWASP Mapping. |

---

### Part 6: Tooling & Workflow
Referensi untuk alur kerja pengembangan dan otomasi.

| Dokumen | Cakupan |
| :--- | :--- |
| [[16_CI_CD_DevOps_Tooling]] | GitHub Actions Jobs, Quality Gates, Scanner Configs, Artifact Management. |
| [[17_Versioning_Branching_Strategy]] | SemVer, Trunk-Based Dev, Commit Message Convention, Release Process. |

---

### Part 7: Master Glossary
Kamus istilah teknis A-Z yang digunakan di seluruh proyek.

| Dokumen | Cakupan |
| :--- | :--- |
| [[18_Master_Glossary_AZ]] | Definisi 200+ istilah teknis (AAA, CoA, DI, JWT, ORM, RBAC, ZTP, dll). |

---

## Konvensi Penulisan Dokumen

Setiap dokumen dalam direktori ini **WAJIB** mengikuti format standar berikut:

1.  **Header Metadata**: Versi teknologi, tanggal update terakhir, penulis.
2.  **Penjelasan Konsep**: Teori dasar yang mendasari teknologi.
3.  **Konfigurasi & Versi**: Spesifikasi eksak yang digunakan di proyek.
4.  **Aturan & Constraint**: Daftar "WAJIB" dan "DILARANG" yang harus diikuti.
5.  **Contoh Kode**: Snippet kode yang dapat langsung di-copy-paste dan dijalankan.
6.  **Referensi Eksternal**: Link ke dokumentasi resmi atau RFC.

---

> *"Documentation is not a luxury, it is a necessity for any system that aims to outlive its original developers."*
