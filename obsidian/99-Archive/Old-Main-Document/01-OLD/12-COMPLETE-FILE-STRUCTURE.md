# 📁 Complete Project File Structure

## 1. Root Directory

```
/home/shin/deploy/campus-nms/
├── .git/                        # Git repository
├── .github/                     # GitHub Actions workflows
├── .vscode/                     # VS Code workspace settings
├── Makefile                     # Build & dev commands (18KB)
├── README.md                    # Project README (7KB)
├── campus-nms.code-workspace    # VS Code multi-root workspace
│
├── backend/                     # FastAPI Backend (Python)
├── frontend/                    # Next.js Frontend (TypeScript)
├── go_engine/                   # Go Automation Engine
├── rust_engine/                 # Rust Telemetry Engine
├── infrastructure/              # Docker Compose & Environments
├── docs/                        # Additional documentation
├── scripts/                     # Utility scripts
└── obsidian/                    # Knowledge base (this doc set)
```

---

## 2. Backend Structure (FastAPI - Python 3.12)

```
backend/
├── app/
│   ├── __init__.py
│   ├── main.py                        # FastAPI entry point (135 lines)
│   │
│   ├── api/
│   │   ├── __init__.py
│   │   └── v1/
│   │       ├── router.py              # Main router aggregator
│   │       ├── deps.py                # Dependency injection
│   │       └── endpoints/
│   │           ├── analytics.py       # Usage analytics
│   │           ├── auth.py            # JWT auth, MFA
│   │           ├── automation.py      # Config automation
│   │           ├── billing.py         # Vouchers, plans
│   │           ├── login.py           # Login flows
│   │           ├── policy.py          # Policy CRUD
│   │           ├── radius.py          # RADIUS/NAS
│   │           ├── roles.py           # Role management
│   │           ├── topology.py        # Topology viz
│   │           └── users.py           # User CRUD
│   │
│   ├── core/
│   │   ├── __init__.py                # Core exports (9KB)
│   │   ├── config.py                  # Settings (580 lines, 21KB)
│   │   ├── cache.py                   # Redis wrapper (5KB)
│   │   ├── taskiq_broker.py           # TaskIQ setup (8KB)
│   │   └── security_headers.py        # Security middleware (9KB)
│   │
│   ├── models/                        # SQLModel entities (17 files)
│   │   ├── __init__.py                # All exports (231 lines)
│   │   ├── analytics.py               # UserSessionEvent
│   │   ├── audit.py                   # AuditLog, AuthAttempt
│   │   ├── auth_types.py              # Permission enum
│   │   ├── automation.py              # ConfigTemplate, ConfigDeployment
│   │   ├── billing.py                 # InternetPlan, Voucher (7 entities)
│   │   ├── ipam.py                    # Subnet, Vlan, IPAddress
│   │   ├── location.py                # UserLocationHistory
│   │   ├── password.py                # PasswordHistory
│   │   ├── payment.py                 # PaymentTransaction
│   │   ├── policy.py                  # PolicyRule, PolicyScope
│   │   ├── radius.py                  # RadCheck, RadReply, NAS (25KB)
│   │   ├── radius_security.py         # AttributeSensitivity
│   │   ├── role.py                    # Role, RoleBase
│   │   ├── session.py                 # AdminSession
│   │   ├── topology.py                # Site, Room, Rack
│   │   └── user.py                    # AdminUser
│   │
│   ├── schemas/                       # Pydantic schemas (29 files)
│   │   ├── __init__.py
│   │   ├── analytics.py
│   │   ├── audit.py
│   │   ├── auth_flow.py               # Login/token schemas
│   │   ├── automation.py
│   │   ├── billing.py
│   │   ├── endpoint.py
│   │   ├── ipam.py
│   │   ├── location.py
│   │   ├── nas.py                     # NAS CRUD schemas (12KB)
│   │   ├── password.py
│   │   ├── payment.py
│   │   ├── policy.py
│   │   ├── policy_validation.py
│   │   ├── radius_*.py                # 7 RADIUS schema files
│   │   ├── role.py
│   │   ├── session.py
│   │   ├── token.py
│   │   ├── topology_*.py              # 4 Topology schema files
│   │   └── user.py
│   │
│   ├── services/                      # Business logic (23 files)
│   │   ├── __init__.py
│   │   ├── base.py                    # Base service class
│   │   ├── analytics_service.py
│   │   ├── auth_enhanced_service.py   # Auth logic (16KB)
│   │   ├── automation_service.py
│   │   ├── billing_service.py
│   │   ├── endpoint_service.py
│   │   ├── ipam_service.py
│   │   ├── location_service.py
│   │   ├── nas_service.py
│   │   ├── password_service.py        # Password handling (14KB)
│   │   ├── policy_service.py
│   │   ├── radius_coa_service.py
│   │   ├── radius_dimension_service.py
│   │   ├── radius_log_service.py
│   │   ├── radius_service.py          # Core RADIUS ops (20KB)
│   │   ├── role_service.py
│   │   ├── session_service.py         # Session management (12KB)
│   │   ├── topology_service.py
│   │   ├── topology_visual_service.py
│   │   ├── user_service.py
│   │   └── zabbix_service.py
│   │
│   ├── integrations/                  # Vendor adapters
│   │   ├── __init__.py
│   │   ├── core/                      # Base integration classes
│   │   ├── cisco/
│   │   ├── mikrotik/
│   │   ├── ruijie/
│   │   └── unifi/
│   │
│   ├── tasks/                         # Background jobs
│   │   ├── __init__.py
│   │   ├── broker.py
│   │   └── scheduled.py
│   │
│   ├── db/
│   │   ├── __init__.py
│   │   └── session.py                 # Async session factory
│   │
│   ├── security/
│   │   └── __init__.py
│   │
│   └── utils/
│       └── __init__.py
│
├── alembic/                           # Database migrations
│   ├── versions/
│   ├── env.py
│   └── alembic.ini
│
├── radius-config/                     # FreeRADIUS configuration
│   ├── radiusd.conf
│   ├── clients.conf
│   ├── mods-available/
│   ├── mods-enabled/
│   ├── sites-available/
│   └── certs/
│
├── tests/
│   ├── conftest.py
│   └── test_*.py
│
├── Dockerfile                         # Backend container
├── Dockerfile.radius                  # RADIUS container
├── pyproject.toml                     # Poetry dependencies (304 lines)
└── poetry.lock
```

---

## 3. Frontend Structure (Next.js 16 - TypeScript)

```
frontend/
├── src/
│   ├── app/                           # App Router
│   │   ├── layout.tsx                 # Root layout (2.4KB)
│   │   ├── page.tsx                   # Home page
│   │   ├── globals.css               # Global styles
│   │   ├── favicon.ico
│   │   │
│   │   ├── login/
│   │   │   └── page.tsx              # Login page
│   │   │
│   │   ├── dashboard/
│   │   │   └── page.tsx              # Main dashboard
│   │   │
│   │   ├── users/
│   │   │   └── page.tsx              # User management
│   │   │
│   │   ├── radius-users/
│   │   │   └── page.tsx              # RADIUS users
│   │   │
│   │   ├── nas/
│   │   │   └── page.tsx              # NAS devices
│   │   │
│   │   ├── profiles/
│   │   │   └── page.tsx              # Access profiles
│   │   │
│   │   └── plans/
│   │       └── page.tsx              # Internet plans
│   │
│   ├── components/
│   │   ├── AuthGuard.tsx             # Auth wrapper (2KB)
│   │   ├── Sidebar.tsx               # Navigation (7KB)
│   │   └── ui/
│   │       ├── ErrorBoundary.tsx
│   │       ├── Button.tsx
│   │       ├── Input.tsx
│   │       └── Modal.tsx
│   │
│   ├── context/
│   │   ├── AuthContext.tsx
│   │   ├── ThemeContext.tsx
│   │   └── index.ts
│   │
│   ├── types/
│   │   └── index.ts
│   │
│   ├── utils/
│   │   └── api.ts                    # API client (2.3KB)
│   │
│   └── middleware.ts                 # Auth middleware (2.3KB)
│
├── public/
│   ├── images/
│   └── icons/
│
├── Dockerfile
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── next.config.js
```

---

## 4. Go Engine Structure

```
go_engine/
├── cmd/
│   └── engine/
│       └── main.go                   # Entry point
│
├── internal/
│   └── health/
│       └── handler.go                # Health check endpoint
│
├── pkg/                              # Shared packages (future)
│
├── Dockerfile                        # Go container (1.9KB)
├── go.mod
└── go.sum
```

---

## 5. Rust Engine Structure

```
rust_engine/
├── src/
│   ├── main.rs                       # Actix-web server
│   ├── netflow.rs                    # NetFlow/IPFIX parser
│   └── models.rs                     # Data structures
│
├── target/                           # Build artifacts
├── Cargo.toml                        # Dependencies
├── Cargo.lock
├── Dockerfile                        # Rust container (2.1KB)
└── .dockerignore
```

---

## 6. Infrastructure Structure

```
infrastructure/
├── docker-compose.dev.yml            # Development (507 lines, 13KB)
├── docker-compose.prod.yml           # Production (5.7KB)
│
├── environments/
│   └── backend.dev.env               # Environment variables
│
└── secrets/
    └── .gitkeep                      # Gitignored secrets
```

---

## 7. Obsidian Knowledge Base

```
obsidian/
├── Dashboard.md                       # Central navigation hub
├── x-AI.md                           # AI context summary (850 lines)
│
├── 00-AI-Studio-Context/             # THIS DOCUMENTATION SET (12 files)
│
├── 01-Architecture/
│   └── campus-nms-architecture-analysis.md
│
├── 01-Project-Overview/
│   ├── Vision_and_Scope.md
│   ├── Roadmap_Milestones.md
│   ├── Stakeholder_Matrix.md
│   ├── Risk_Register.md
│   ├── Domain_Glossary.md
│   ├── Project_History.md
│   ├── Methodology.md
│   ├── Kanban.md
│   └── CNIAP-Implementation-Roadmap.md
│
├── 02-Architecture/
│   ├── CNIAP-Master-Blueprint.md     # Master doc (980 lines)
│   ├── CNIAP-Architecture-Role-Separation-v2.1.md
│   ├── CNIAP-Implementation-Roadmap-v3.md
│   ├── CNIAP-Implementation-Status-2025-12-09.md
│   ├── CNIAP-TaskIQ-Architecture.md
│   ├── Context_Diagrams.md
│   ├── Component_Diagram.md
│   ├── Database_Schema.md
│   ├── Deployment_View.md
│   ├── Domain_Model.md
│   ├── Network_Topology.md
│   ├── Sequence_Diagrams.md
│   └── Use_Case_Diagrams.md
│
├── 03-Security/
│   ├── ASVS_Mapping.md
│   ├── Zero_Trust_Log.md
│   ├── Threat_Model_Data_Flow.md
│   ├── Secure_SDLC_Workflow.md
│   └── Security_Compliance_Report_2025.md
│
├── 04-Backend/
│   ├── API_Design_Guidelines.md
│   ├── Backend_Patterns.md
│   ├── Frontend_Patterns.md
│   └── Feature_Inventory.md
│
├── 05-Network/
│   ├── Hotspot-Complete-Specification.md
│   ├── Hotspot-Database-Schema.md    # Detailed schema (1066 lines)
│   ├── Networking_Concepts.md
│   ├── RADIUS_Configuration_Hardening.md
│   ├── mikrotik_setup_guide.md
│   ├── ruijie_ap_config.md
│   ├── radius_dictionary_reference.md
│   └── coa_troubleshooting_manual.md
│
├── 06-Learning/
│   ├── 01_Technologies/
│   │   ├── python_ecosystem.md
│   │   ├── nextjs_react_deep_dive.md
│   │   ├── redis_deep_dive.md
│   │   ├── postgresql_timescaledb.md
│   │   ├── docker_cicd_mastery.md
│   │   ├── alembic_migrations_guide.md
│   │   └── rust_engine_internals.md
│   ├── 02_Coding_Guidelines/
│   │   ├── Clean_Code_Principles.md
│   │   └── testing_strategies.md
│   ├── 03_Tooling_and_Standards/
│   │   └── Ruff_and_Typing_Standards.md
│   └── 04_Library_Reference/
│       ├── pydantic_v2_validation.md
│       ├── tenacity_retry_patterns.md
│       ├── security_essentials.md
│       └── logging_best_practices.md
│
├── 07-Reference/
│   ├── Technology_Stack.md
│   ├── Coding_Standards.md
│   └── Walkthrough_Kanban_Sync.md
│
└── 99-Templates/
    ├── tmpl-feature-design.md
    └── tmpl-ADR.md
```

---

## 8. Statistics Summary

| Component           | Files | Lines of Code | Size   |
| ------------------- | ----- | ------------- | ------ |
| Backend Models      | 17    | ~3,500        | 85KB   |
| Backend Schemas     | 29    | ~4,200        | 118KB  |
| Backend Services    | 23    | ~6,000        | 180KB  |
| Backend API         | 11    | ~2,000        | 55KB   |
| Backend Core        | 5     | ~1,200        | 52KB   |
| Frontend Components | 6     | ~800          | 18KB   |
| Frontend Pages      | 7     | ~1,500        | 35KB   |
| Obsidian Docs       | 87    | ~15,000+      | 400KB+ |
| Docker Configs      | 4     | ~800          | 25KB   |
| **TOTAL**           | 190+  | ~35,000+      | 970KB+ |

---

_This document provides complete visibility into the project structure for AI Studio context loading._
