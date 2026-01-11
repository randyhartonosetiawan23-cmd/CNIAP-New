# Refactoring History & Architecture

> **Status:** COMPLETED
> **Target:** v2.6.0 (Current)
> **Executed:** December 2025

---

## Architecture Overview

The backend has successfully migrated to a **Domain-Driven Design (DDD)** structure. This refactoring was completed ahead of schedule to improve scalability and maintainability.

### Current Domain Structure

```
backend/app/
├── domains/                    # Domain modules
│   ├── analytics/              # Network intelligence & Reporting
│   ├── automation/             # Engine orchestration (Go/Rust)
│   ├── billing/                # Vouchers, Plans, Invoices
│   ├── hotspot/                # Captive Portal & OAuth
│   ├── identity/               # User management
│   ├── ipam/                   # IP Address Management
│   ├── observability/          # Monitoring & Logging
│   ├── policy/                 # Network Policies
│   ├── radius/                 # RADIUS Core (AAA)
│   └── topology/               # Network Topology (Sites, Buildings)
├── core/                       # Shared core (Config, Events, Logging)
├── shared/                     # Shared utilities
└── main.py                     # Application Entrypoint
```

---

## Migration History

### Phase 1: Preparation (Done)
- [x] Created `domains/` folder structure
- [x] Decoupled circular dependencies
- [x] Established `core` shared libraries

### Phase 2: Domain Migration (Done)
- [x] **RADIUS Domain**: Moved RadCheck/Reply/Acct models and services
- [x] **Billing Domain**: Moved Voucher/Plan logic
- [x] **Hotspot Domain**: Moved Portal/OAuth logic
- [x] **Topology Domain**: Standardized Site/Building hierarchy
- [x] **Analytics Domain**: Integrated NetFlow data services

### Phase 3: Cleanup (Done)
- [x] Removed flat `models/` and `services/` folders (deprecated)
- [x] Updated API routers to import from domains
- [x] Verified Integration Tests

---

## Benefits Realized

1. **Modularity**: Each domain is self-contained with its own models, schemas, and services.
2. **Scalability**: Easier to split domains into microservices if needed in the future.
3. **Clarity**: "What code belongs where" is now obvious based on business context.

---

_Document Version: 2.0_
_Updated: 2025-12-17_
_Status: COMPLETED_
