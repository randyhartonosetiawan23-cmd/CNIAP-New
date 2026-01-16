# 📘 CNIAP Enterprise Documentation Hub
## Campus Network Intelligence & Access Platform

> **Version**: 2.2.0 (Production Release)  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready - All Systems Operational  
> **Standards**: Zero Trust Architecture, OWASP ASVS 5.0, ISO 27001

---

## 🎯 Tentang Dokumentasi Ini

Dokumentasi ini adalah **Single Source of Truth (SSOT)** untuk seluruh aspek teknis, operasional, dan manajerial platform CNIAP. Disusun secara terstruktur untuk memudahkan navigasi dari konsep strategis hingga detail implementasi.

### Prinsip Dokumentasi
1. **Lengkap & Detail** - Mencakup setiap komponen tanpa asumsi
2. **Berbasis Standar** - Mengacu pada referensi global (NIST, OWASP, ISO)
3. **Selalu Relevan** - Diperbarui seiring evolusi kode (Living Documentation)
4. **Konsisten** - Format dan terminologi seragam di seluruh dokumen

---

## 📊 System Status (17 Januari 2026)

| Komponen | Status | Version | Health |
|----------|--------|---------|--------|
| **Backend (Python)** | ✅ Running | 3.13.11 | 95 tests passing |
| **Frontend (Next.js)** | ✅ Running | 16.1.0 | 0 TypeScript errors |
| **Go Engine** | ✅ Running | 1.25.5 | 69+ tests passing |
| **Rust Engine** | ✅ Running | 1.92.0 | 54+ tests passing |
| **Database** | ✅ Running | TimescaleDB | 114 tables |
| **Containers** | ✅ Running | Docker | 13/13 healthy |

---

## 📚 Struktur Dokumentasi

### 🏛️ BAGIAN 1: Fondasi & Strategi

| # | Dokumen | Deskripsi |
|---|---------|-----------|
| 00 | [[00-Comprehensive-System-Analysis-2026]] | Analisis Sistem Mendalam |
| 00 | [[00-System-Feature-Audit-Jan2026]] | Audit Fitur Lengkap |
| 01 | [[01-Executive-Summary/01_Executive_Summary]] | Ringkasan Eksekutif & Business Value |
| 01 | [[01-Implementation-Status-and-Roadmap-Jan2026]] | Status Implementasi & Roadmap |
| 02 | [[02-Problem-Statement/01_Gap_Analysis]] | Analisis Kesenjangan & Solusi |

### 🏗️ BAGIAN 2: Arsitektur Sistem

| # | Dokumen | Deskripsi |
|---|---------|-----------|
| 03 | [[03-Architecture/00-Enterprise-Architecture-v2.2]] | Enterprise Architecture Overview |
| 03 | [[03-Architecture/01_Use_Case_Diagram]] | Use Case & Aktor Sistem |
| 03 | [[03-Architecture/02_System_Context_Diagram]] | Context & Boundary |
| 03 | [[03-Architecture/03_High_Level_Architecture]] | High-Level Architecture (C4) |
| 03 | [[03-Architecture/04_Deployment_Diagram]] | Deployment & Infrastructure |
| 03 | [[03-Architecture/05_Sequence_Diagrams]] | Sequence Diagrams |
| 04 | [[04-Data-Flow/01_Data_Flow]] | Alur Data End-to-End |
| 19 | [[19-DDD-Architecture]] | Domain-Driven Design Standards |

### ⚙️ BAGIAN 3: Backend Modules (Python 3.13)

| # | Dokumen | Domain Coverage |
|---|---------|-----------------|
| 14 | [[14-Backend-Modules/01_Overview]] | Arsitektur Backend Overview |
| 14 | [[14-Backend-Modules/02_Identity_Domain]] | Authentication, Users, RBAC |
| 14 | [[14-Backend-Modules/03_Radius_Domain]] | RADIUS AAA, NAS Management |
| 14 | [[14-Backend-Modules/04_Billing_Domain]] | Vouchers, Payments, Plans |
| 14 | [[14-Backend-Modules/05_Automation_Domain]] | Ansible, Nornir, AWX |

**17 Backend Domains:**
`academic`, `ai`, `analytics`, `auth`, `automation`, `billing`, `config`, `hotspot`, `identity`, `ipam`, `observability`, `policy`, `radius`, `security`, `system`, `topology`, `traffic`

### ⚛️ BAGIAN 4: Frontend Architecture (Next.js 16)

| # | Dokumen | Deskripsi |
|---|---------|-----------|
| 15 | [[15-Frontend-Architecture/01_Overview]] | React 19 + Next.js 16 Architecture |
| 15 | [[Frontend-Architecture-Governance]] | Component Standards & Guidelines |
| 15 | [[Frontend-Feature-Checklist-Complete]] | Feature Completion Checklist |

**Frontend Stats:**
- 59 Pages (App Router)
- 169 Components
- 4 Theme System (Midnight, Dawn, Abyss, Slate)
- Enterprise Design System v2.0

### 🔵 BAGIAN 5: Go Engine (High-Performance)

| # | Dokumen | Deskripsi |
|---|---------|-----------|
| 16 | [[16-Go-Engine/01_Overview]] | Go Engine Architecture |

**Go Engine Capabilities:**
- SNMP Poller (500+ devices < 10s)
- RADIUS CoA (Disconnect/Bandwidth Change)
- SNMP Trap Receiver (UDP 162)
- Zabbix Integration (Host Sync, Alerts)
- Device Discovery (Auto-fingerprint)
- eBPF/XDP Shield (Kernel-level DDoS protection)

### 🦀 BAGIAN 6: Rust Engine (Analytics Core)

| # | Dokumen | Deskripsi |
|---|---------|-----------|
| 17 | [[17-Rust-Engine/01_Overview]] | Rust Engine Architecture |

**Rust Engine Capabilities:**
- NetFlow v5/v9 Collector (100k+ flows/sec)
- sFlow v5 Collector
- IPFIX (NetFlow v10) Collector
- Prometheus Metrics Export
- Anomaly Detection (EWMA, DDoS)
- Zero-Copy Parsing

### 🔌 BAGIAN 7: Widget Engine & Integrations

| # | Dokumen | Deskripsi |
|---|---------|-----------|
| 05 | [[05-Widget-Engine/01_Widget_Engine_Design]] | Dynamic Widget System |
| 05 | [[05-Enterprise-Implementation-Roadmap]] | Implementation Roadmap |
| 06 | [[06-Integrations/01_Source_Integration]] | Third-Party Integrations |
| 21 | [[21-Network-Automation]] | Network Automation (NETCONF/YANG) |

### 🛡️ BAGIAN 8: Security & Compliance

| # | Dokumen | Standard |
|---|---------|----------|
| 07 | [[07-Security/01_Security_Architecture]] | Zero Trust Architecture |
| 07 | [[07-Security/02_Threat_Model_STRIDE]] | STRIDE Threat Modeling |
| 07 | [[07-Security/03_ASVS_5.0.0_Compliance]] | OWASP ASVS 5.0 Compliance |
| 07 | [[07-Security/04_Security_Testing]] | Security Testing Strategy |

### 💾 BAGIAN 9: Database & Testing

| # | Dokumen | Deskripsi |
|---|---------|-----------|
| 08 | [[08-Database/01_Database_Design]] | Database Schema & ERD |
| 09 | [[09-Testing/01_Testing_Strategy]] | Testing Strategy |

**Database Stats:**
- TimescaleDB (PostgreSQL 16 + Time-series)
- 114 Tables
- 94% Compression Rate
- Immutable Audit Ledger

### 🚀 BAGIAN 10: Production & DevOps

| # | Dokumen | Deskripsi |
|---|---------|-----------|
| 10 | [[10-Production/01_Production_Environment]] | Production Setup Guide |
| 10 | [[10-Production/02_CICD_Pipeline]] | CI/CD Pipeline v2.0 |
| 13 | [[13-Project-Management/01_Methodology_SecureSDLC]] | Secure SDLC |
| 13 | [[13-Project-Management/02_CI_CD_Pipeline]] | DevOps Automation |

**CI/CD Pipeline:**
- GitHub Actions (Multi-language)
- Smart Change Detection (paths-filter)
- SAST/DAST/SCA Security Scans
- Docker Build & Push
- Automated Security Summary

### 📖 BAGIAN 11: Reference & Appendix

| # | Dokumen | Deskripsi |
|---|---------|-----------|
| 11 | [[11-Future-Work/01_Limitations_Future]] | Limitations & Future Work |
| 12 | [[12-Appendix/01_Appendix]] | Glossary & API Reference |
| 20 | [[20-Branding-Guidelines]] | Design System & Branding |

### 🔬 BAGIAN 12: Engineering Reference

| # | Dokumen | Deskripsi |
|---|---------|-----------|
| 99 | [[99-Engineering-Reference/00_README]] | Engineering Reference Index |
| 99 | [[99-Engineering-Reference/01_Python_Runtime_Environment]] | Python 3.13 Environment |
| 99 | [[99-Engineering-Reference/02_FastAPI_Framework_Deep_Dive]] | FastAPI Patterns |
| 99 | [[99-Engineering-Reference/03_SQLAlchemy_ORM_Patterns]] | ORM Best Practices |
| 99 | [[99-Engineering-Reference/06_Rust_Toolchain_Reference]] | Rust Toolchain |
| 99 | [[99-Engineering-Reference/07_Go_Toolchain_Reference]] | Go Toolchain |
| 99 | [[99-Engineering-Reference/18_Master_Glossary_AZ]] | Master Glossary A-Z |

### 📋 BAGIAN 13: Feature Documentation

| # | Dokumen | Domain |
|---|---------|--------|
| 50 | [[50-Features/01_Identity_Management]] | User & Role Management |
| 50 | [[50-Features/02_Authentication_System]] | Login, MFA, Sessions |
| 50 | [[50-Features/03_RADIUS_Integration]] | 802.1X, AAA |
| 50 | [[50-Features/04_Policy_Engine]] | Policy Management |
| 50 | [[50-Features/05_Billing_Voucher]] | Voucher & Billing |
| 50 | [[50-Features/07_Network_Topology]] | Topology Visualization |
| 50 | [[50-Features/11_Analytics_Reporting]] | Analytics & Reports |

---

## 🏭 Container Architecture (13 Services)

```
┌─────────────────────────────────────────────────────────────────┐
│                     CNIAP Enterprise v2.2.0                      │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │  Frontend   │  │   Backend   │  │   Worker    │              │
│  │  (Next.js)  │  │  (FastAPI)  │  │  (TaskIQ)   │              │
│  │    :3000    │  │    :8000    │  │             │              │
│  └─────────────┘  └─────────────┘  └─────────────┘              │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │  Go Engine  │  │ Rust Engine │  │   RADIUS    │              │
│  │   (SNMP)    │  │  (NetFlow)  │  │ (FreeRADIUS)│              │
│  │    :8080    │  │    :9090    │  │  :1812/1813 │              │
│  └─────────────┘  └─────────────┘  └─────────────┘              │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │ TimescaleDB │  │    Redis    │  │  RabbitMQ   │              │
│  │    :5432    │  │    :6379    │  │    :5672    │              │
│  └─────────────┘  └─────────────┘  └─────────────┘              │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │   Zabbix    │  │  Zabbix DB  │  │  Scheduler  │              │
│  │  (Monitor)  │  │  (Postgres) │  │  (Cron)     │              │
│  │    :8081    │  │    :5433    │  │             │              │
│  └─────────────┘  └─────────────┘  └─────────────┘              │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔗 Quick Links

### Development
- [Backend API Docs](http://localhost:8000/docs) - Swagger UI
- [Frontend](http://localhost:3000) - Web Interface
- [Zabbix](http://localhost:8081) - Monitoring
- [RabbitMQ](http://localhost:15672) - Message Broker

### Source Code
- `/backend/` - Python FastAPI
- `/frontend/` - Next.js React
- `/go_engine/` - Go SNMP/CoA
- `/rust_engine/` - Rust Analytics
- `/deployment/` - Docker Compose

### Documentation
- `/docs/` - Technical Docs
- `/obsidian/` - Knowledge Base

---

## 📝 Document Changelog

| Date | Version | Changes |
|------|---------|---------|
| 2026-01-17 | 2.2.0 | Restructured documentation, updated all dates |
| 2026-01-10 | 2.1.0 | Production readiness audit |
| 2025-12-25 | 2.0.0 | CI/CD Pipeline v2.0 |
| 2025-12-01 | 1.5.0 | Go/Rust Engine integration |

---

> *"Documentation is a love letter to your future self."* — Damian Conway

**Maintained by**: CNIAP Engineering Team  
**Last Updated**: 17 Januari 2026
