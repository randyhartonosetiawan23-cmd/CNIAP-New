# 🧠 Campus NMS: Second Brain

Welcome to the structured knowledge base for the **Campus Network Management System (CNIAP)**.

> **Status:** Production Ready (December 2025)
> **Version:** vNext-1.0.0
> **Last Updated:** 2025-12-25

---

## 🚀 Quick Access

| Resource | Description |
|----------|-------------|
| [[01-Project-Overview/CNIAP-Status-Report-2025-12-25\|📊 Status Report]] | Latest project progress |
| [[08-Production/Production-Readiness-Statement\|✅ Production Readiness]] | Deployment certification |
| [[08-Production/Deployment-Guide\|🛠️ Deployment Guide]] | How to deploy to production |
| [[01-Project-Overview/Kanban\|📌 Kanban Board]] | Current tasks |

---

## 📂 01. Project Overview (Charter)
The Strategic Foundation.

- **Status & Roadmap**:
    - [[01-Project-Overview/CNIAP-Status-Report-2025-12-25|Current Status Report]]
    - [[01-Project-Overview/Vision_and_Scope|Vision, Scope & KPIs]]
    - [[01-Project-Overview/Roadmap_Milestones|Roadmap & Phase Timeline]]
- **Analysis**:
    - [[01-Project-Overview/Stakeholder_Matrix|Stakeholders & User Personas]]
    - [[01-Project-Overview/Risk_Register|Risk Register (Mitigation)]]
    - [[01-Project-Overview/Domain_Glossary|Glossary]]
- **Reference**:
    - [[01-Project-Overview/Project_History|Project History]]
    - [[01-Project-Overview/Methodology|Methodology (Agile/Kanban)]]
    - [[01-Project-Overview/Makefile-Reference|Makefile Commands]]

---

## 🏛️ 02. Architecture (NMS)
The Blueprints.

- **System Design**:
    - [[02-Architecture/Context_Diagrams|System Context (C4 L1)]]
    - [[02-Architecture/Component_Diagram|Backend Components (L3)]]
    - [[02-Architecture/CNIAP-Master-Blueprint|Master Blueprint]]
    - [[02-Architecture/CNIAP-Architecture-Role-Separation-v2.1|Role Separation]]
- **Infrastructure**:
    - [[02-Architecture/Deployment_View|Deployment & Volumes]]
    - [[02-Architecture/Network_Topology|Network Topology & VLANs]]
    - [[02-Architecture/CNIAP-TaskIQ-Architecture|TaskIQ/Queue Architecture]]
- **Data**: 
    - [[02-Architecture/Domain_Model|Domain Model]] 
    - [[02-Architecture/Database_Schema|ERD & Indexes]]
- **Behavior**: 
    - [[02-Architecture/Use_Case_Diagrams|Use Cases]] 
    - [[02-Architecture/Sequence_Diagrams|Sequences]]

---

## 🔒 03. Security & Zero Trust
Secure SDLC Implementation.

- [[03-Security/ASVS_Mapping|OWASP ASVS Mapping]]
- [[03-Security/Zero_Trust_Log|Zero Trust Implementation Log]]
- [[03-Security/Threat_Model_Data_Flow|Threat Model (DFD)]]
- [[03-Security/Secure_SDLC_Workflow|Secure SDLC Workflow]]

---

## ⚙️ 04. Backend Logic
Code patterns and rules.

- **Guidelines**: [[04-Backend/API_Design_Guidelines|API Design & Error Standards]]
- **Patterns**:
    - [[04-Backend/Backend_Patterns|Backend Patterns (Services, CRUD)]]
    - [[04-Backend/Frontend_Patterns|Frontend Patterns]]
- **Inventory**: [[04-Backend/Feature_Inventory|Feature Matrix]]

---

## 📡 05. Network Integration (Hardware)
Bridging Software and Hardware.

- **Concepts**: [[05-Network/Networking_Concepts|Networking Deep Dive]]
- **Device Guides**:
    - [[05-Network/mikrotik_setup_guide|Mikrotik Setup]]
    - [[05-Network/ruijie_ap_config|Ruijie AP Config]]
- **Operations**:
    - [[05-Network/radius_dictionary_reference|RADIUS Dictionary (VSAs)]]
    - [[05-Network/coa_troubleshooting_manual|CoA Troubleshooting]]

---

## 🎓 06. Learning Hub
The Encyclopedia of our Stack.

- **Technologies**:
    - [[06-Learning/01_Technologies/python_ecosystem|Python Ecosystem]]
    - [[06-Learning/01_Technologies/nextjs_react_deep_dive|Next.js & React]]
    - [[06-Learning/01_Technologies/redis_deep_dive|Redis]]
    - [[06-Learning/01_Technologies/postgresql_timescaledb|PostgreSQL/TimescaleDB]]
    - [[06-Learning/01_Technologies/docker_cicd_mastery|Docker & CI/CD]]
    - [[06-Learning/01_Technologies/alembic_migrations_guide|Alembic Migrations]]
    - [[06-Learning/01_Technologies/rust_engine_internals|Rust Engine]]
- **Coding Guidelines**:
    - [[06-Learning/02_Coding_Guidelines/Clean_Code_Principles|Clean, Robust & Secure Code]]
    - [[06-Learning/02_Coding_Guidelines/testing_strategies|Testing (Pytest & Mocking)]]
- **Tooling & Standards**:
    - [[06-Learning/03_Tooling_and_Standards/Ruff_and_Typing_Standards|Ruff & Mypy Rules]]
- **Library Reference (Cheatsheets)**:
    - [[06-Learning/04_Library_Reference/pydantic_v2_validation|Pydantic V2]]
    - [[06-Learning/04_Library_Reference/tenacity_retry_patterns|Tenacity (Retries)]]
    - [[06-Learning/04_Library_Reference/security_essentials|Security (Passlib/JWT)]]
    - [[06-Learning/04_Library_Reference/logging_best_practices|Logging]]

---

## 📚 07. Reference
- [[07-Reference/Technology_Stack|Technology Stack]]
- [[07-Reference/Coding_Standards|Coding Standards]]
- **Archived Walkthroughs**:
    - [[07-Reference/Walkthrough_Kanban_Sync|Kanban Synchronization]]

---

## 🚀 08. Production & Operations

- [[08-Production/Production-Readiness-Statement|Production Readiness Statement]]
- [[08-Production/Deployment-Guide|Deployment Guide]]
- [[08-Production/Runbook-NOC|NOC Operator Runbook]]
- [[08-Production/Secret-Rotation|Secret Rotation Procedures]]
- [[08-Production/Disaster-Recovery|Disaster Recovery]]

---

## 📝 99. Templates, Changelog & Archive

- **Templates**:
    - [[99-Templates/tmpl-feature-design|Feature Design Template]]
    - [[99-Templates/tmpl-ADR|ADR (Architecture Decision Record)]]
- **Changelog**: [[99-CHANGELOG/|Release Notes]]
- **Archive**: [[99-Archive/|Legacy Documents]]

---

## 🔗 External Links

- [GitHub Repository](https://github.com/randyhartonosetiawan23-cmd/Campus-Network-Management-System)
- [API Documentation](http://localhost:8000/docs)
- [RabbitMQ Management](http://localhost:15672)

---

*Last synchronized: 2025-12-25*
