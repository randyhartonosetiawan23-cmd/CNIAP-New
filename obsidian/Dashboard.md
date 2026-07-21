# 🧠 CNIAP Enterprise: Second Brain

Welcome to the structured knowledge base for the **Campus Network Intelligence & Access Platform (CNIAP)**.

> [!IMPORTANT]
> **Status:** Production Ready (July 2026)  
> **Version:** v1.0.0-RC1 (Enterprise Hardened)  
> **Last Updated:** 2026-07-20  
> **Audit Status:** Certified & Passed (Zero-Gap NOC Parity Baseline)

---

## 🚀 Quick Access

| Resource | Description |
|----------|-------------|
| [[04-Frontend-Internal/07_NAS_Enterprise_Audit_2026|🛡️ May 2026 NAS Enterprise Audit]] | Comprehensive NOC-grade dashboard hardening & persistence SSOT |
| [[06-Network-AAA/10_RADIUS_Secret_Rotation|🔑 May 2026 RADIUS Secret Rotation]] | Enterprise Shared Secret synchronization & BlastRADIUS resilience |
| [[00-Executive-Reports/Audit_Report_Apr_2026|📊 April 2026 Audit Report]] | Previous system validation & remediation report |
| [[00-Executive-Reports/01_Deep_Audit_March_2026|📊 March 2026 Deep Audit]] | Core system validation report |
| [[00-Executive-Reports/00_Deep_Audit_Feb_2026|📊 Feb 2026 Deep Audit]] | Q1 2026 system validation report |
| [[00-Executive-Reports/Deep_Audit_Feb_2026/00_Table_of_Contents|📖 Feb 2026 Audit Chapters]] | Detailed thesis/audit chapters index |
| [[09-Operations-Ops/07_Production_Readiness_Statement|✅ Production Readiness]] | Deployment certification |
| [[09-Operations-Ops/03_Deployment_Guide|🛠️ Deployment Guide]] | How to deploy to production |
| [[01-Project-Charter/Kanban|📌 Kanban Board]] | Current active tasks |

---

## 📂 01. Project Overview (Charter)
The Strategic Foundation.

- **Status & Roadmap**:
    - [[00-Executive-Reports/Audit_Report_Apr_2026|Current Status (April 2026)]]
    - [[01-Project-Charter/06_Vision_and_Scope|Vision, Scope & KPIs]]
    - [[01-Project-Charter/04_Roadmap_Milestones|Roadmap & Phase Timeline]]
- **Analysis**:
    - [[01-Project-Charter/05_Stakeholder_Matrix|Stakeholders & User Personas]]
    - [[01-Project-Charter/07_Risk_Register|Risk Register (Mitigation)]]
    - [[01-Project-Charter/08_Domain_Glossary|Glossary]]
- **Reference**:
    - [[01-Project-Charter/03_Project_History_Log|Project History & Logs]]
    - [[01-Project-Charter/01_Methodology_SecureSDLC|Methodology (Secure SDLC)]]
    - [[01-Project-Charter/Makefile-Reference|Makefile Commands]]
    - [[01-Project-Charter/09_Changelog/|System Changelog (Folders)]]

---

## 🏛️ 02. Architecture & Design
The Blueprints and System Structure.

- **System Design**:
    - [[02-Architecture/02_System_Context_Diagram|System Context (C4 L1 & L2)]]
    - [[02-Architecture/01_Use_Case_Diagram|Use Cases & Activity Flows]]
    - [[02-Architecture/03_Component_Diagram|Backend Components (C4 L3)]]
    - [[02-Architecture/CNIAP-Master-Blueprint|Master Blueprint (v2.3)]]
    - [[02-Architecture/13_System_Analysis/01_Architecture_Analysis|Detailed Architecture Analysis]]
- **Infrastructure**:
    - [[02-Architecture/04_Deployment_View|Deployment & Volumes]]
    - [[02-Architecture/07_Network_Topology|Network Topology & VLANs]]
    - [[02-Architecture/11_TaskIQ_Queue_Architecture|TaskIQ/Queue Architecture]]
- **Data & Models**: 
    - [[02-Architecture/09_Domain_Model|Domain Model]] 
    - [[08-Database-Infra/01_Database_Master_Design_Schema|ERD & Database Design]]
- **Feature Specs**:
    - [[02-Architecture/Feature-Specs/|Individual Feature Specifications]]

---

## ⚙️ 03. Internal Implementation
Deep dive into code and engines.

- **Backend**: [[03-Backend-Internal/01_Overview|Backend Overview]] & [[03-Backend-Internal/02_Identity_Domain|Domain Details]]
- **Frontend**: [[04-Frontend-Internal/01_Overview|Frontend Overview]] & [[04-Frontend-Internal/02_Frontend_Architecture_Governance|Governance]]
- **Engines**: [[05-Engines-Internal/01_Overview|Go & Rust Engines]]
- **Network/AAA**: [[06-Network-AAA/02_Hotspot_Complete_Specification|RADIUS & Hotspot Spec]]

---

## 🔒 04. Security & Zero Trust
Secure SDLC Implementation.

- [[07-Security-ZTA/01_Security_Architecture|Zero Trust Architecture]]
- [[07-Security-ZTA/03_ASVS_5.0.0_Compliance|OWASP ASVS Mapping]]
- [[07-Security-ZTA/02_Threat_Model_STRIDE|Threat Model (STRIDE)]]
- [[07-Security-ZTA/05_VPN_Architecture_Analysis_2026|VPN Architecture Analysis (Headscale)]]
- [[07-Security-ZTA/06_ASVS_Mapping|Detailed ASVS 5.0.0 Traceability]]

---

## 🎓 05. Engineering Reference
The Encyclopedia of our Stack.

- **Coding Standard**: [[10-Engineering-Ref/19_Coding_Standards|Standard Operating Procedures]]
- **Technologies**: [[10-Engineering-Ref/20_Technology_Stack|Platform Stack]]
- **Deep Dives**: [[10-Engineering-Ref/02_FastAPI_Framework_Deep_Dive|FastAPI]] & [[10-Engineering-Ref/09_Vite_React_Architecture|Vite & React]]
- **Glossary**: [[10-Engineering-Ref/18_Master_Glossary_AZ|Master Glossary A-Z]]

---

## 🚀 06. Production & Operations

- [[09-Operations-Ops/07_Production_Readiness_Statement|Production Readiness Statement]]
- [[00-Executive-Reports/Audit_Report_Apr_2026|April 2026 System Audit]]
- [[09-Operations-Ops/03_Deployment_Guide|Deployment Guide]]
- [[09-Operations-Ops/04_Runbook_NOC|NOC Operator Runbook]]
- [[00-Executive-Reports/05_Remediation_Summary_v0.9|v0.9 Remediation Summary]]
- [[09-Operations-Ops/10_SLO_and_Runbooks/|SLOs & Incident Response]]
- [[00-Executive-Reports/06_Production_Audit_Reports/|Performance & Audit Reports]]

---

## 📝 99. Archive

- **Archive**: [[99-Archive/|Legacy Documents (2026 Archive)]]

---

## 🔗 External Links

- [GitHub Repository](https://github.com/randyhartonosetiawan23-cmd/Campus-Network-Management-System)
- [API Documentation (Swagger)](http://localhost:8000/docs)
- [NOC Monitoring (Zabbix)](http://localhost:8081)
- [Message Broker (RabbitMQ)](http://localhost:15672)

---

*Last synchronized: 2026-05-06*
*Authored by: Antigravity AI*
