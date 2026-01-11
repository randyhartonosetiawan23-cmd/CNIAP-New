# CNIAP Enterprise Architecture v2.2 (Reference)

## 1. System Overview
The Campus Network Intelligence & Automation Platform (CNIAP) v2.2 is a Zero Trust-native system designed for enterprise network management. It decouples the Control Plane (Auth/Policy) from the Intelligence Plane (ML/Analytics) to ensure reliability.

## 2. Core Components

### A. Backend (Python/FastAPI)
- **Role**: Control Plane & API Gateway.
- **Dependencies**: `fastapi`, `sqlalchemy`, `pydantic`, `redis`, `celery` (via TaskIQ).
- **Security**: 
  - **Zero Trust**: Request ID (UUIDv4) propagation, IP/Geo-fencing, Strict Rate Limiting (Redis-backed).
  - **Auth**: JWT (Access/Refresh segregation), Argon2id Hashing, DB-backed Sessions `AdminSession`.
  - **Headers**: HSTS, CSP, X-Frame-Options (Hardened Middleware).
  - **SQL Injection**: Strictly typed SQLModel/SQLAlchemy ORM.
- **Observability**:
  - **Logging**: `structlog` with JSON output.
  - **Modularity**: Feature Flags (`FeatureGuard`) for enforcing module availability.
  - **Sentry**: Integrated for error tracking.
- **Performance**:
  - **Caching**: Redis-based caching (60s TTL) for high-traffic Dashboard endpoints.
  - **Search**: Optimized SQL `ILIKE` filtering for Config Search.

### B. Rust Engine (Policy & Accounting)
- **Role**: High-performance packet processing & policy enforcement.
- **Communication**: RabbitMQ `rust.policy.queue`.
- **Integration**:
  - **Sync**: Listens to RabbitMQ (`rust.policy.update`) for rule changes from Python.
  - **Failover**: Python Service (`_trigger_rust_sync`) handles sync failures gracefully (Log & Continue).

### C. Go Engine (Protocol Utilities)
- **Role**: Low-level protocol handling (SNMP, RADIUS CoA, DHCP).
- **Communication**: Private HTTP API (Internal).
- **Integration**: Accessed via internal API Gateway with `X-API-Key`.

### D. Frontend (Next.js)
- **Architecture**: App Router with `standard` output mode for Docker optimization.
- **Security**: Server-Side headers (CSP, HSTS) configured in `next.config.ts`.
- **UI/UX**: Enterprise Dashboard with real-time widgets (`Recharts`, `Framer Motion`).

## 3. Data Flow & Integration
- **Radius Profile Sync**:
  - `RadiusProfileService` acts as the source of truth.
  - Updates automatically sync to `radgroupcheck`/`radgroupreply` tables for FreeRADIUS consumption.
- **Automation**:
  - `AnsibleRunnerService` executes Playbooks stored in `backend/ansible/`.
  - TaskIQ handles async job distribution (Backups, Audits).
- **Observability Pipeline**:
  - Structlog -> Stdout -> Docker/K8s Logs -> Loki (Future).
  - Metrics -> Prometheus Endpoint -> Grafana.
  - Errors -> Sentry.

## 4. Operational Readiness
- **Health Checks**: `/health/deep` verifies DB, Redis, RabbitMQ, and Engines.
- **Configuration**: Strictly typed `config.py` with environment variable validation (OWASP ASVS consistent).
- **Monitoring**: Sentry SDK initialized in `main.py`.

## 5. Security & Compliance (Enterprise Hardening)
- **Rate Limiting**: Applied to all Auth endpoints.
- **Session Management**: Server-side session validation with JWT binding.
- **Secret Management**: `pydantic-settings` with `.env` isolation.

## 6. Known Constraints / Risks
- **Refresh Tokens**: Currently sent in JSON body. Recommendation: Migrate to `HttpOnly` cookies for Phase 3.
- **Full Text Search**: Config Search uses `ILIKE` (Index Scan). For >1M records, migrate to Postgres `tsvector` FTS.
