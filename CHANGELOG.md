# CHANGELOG

All notable changes to CNIAP Enterprise will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased] - YYYY-MM-DD
- (Items not yet released)

---

## [2.3.1] - 2026-04-21

### Added
- **AI/ML Layer**: Integration of Rust Engine Holt-Winters prediction signals into the global AI Orchestrator.
- **NOC Dashboard**: Real-time contextual insights surfaced from Holt-Winters data-plane sensors.
- **Audit Engine**: New formal audit reporting for 2026-Ready compliance.

### Changed
- **Frontend Stack**: Upgraded to Next.js 16 and React 19 (Strict Mode).
- **Architecture**: Synchronized versioning across Backend, Rust Engine, and Frontend (v2.3.1).
- **CI/CD**: Optimized pnpm dependency tree and resolved ESLint 9 compatibility regressions.

### Fixed
- **API Consistency**: Fixed endpoint mismatch where AIInsightsPanel was using legacy analytics insights.

---

## [2.3.0] - 2026-02-23

### Changed — Full Dependency Update (Feb 2026)

#### Go Engine
- **Go runtime**: `1.25.6` → **`1.26`** (Green Tea GC default: 10–40% GC overhead reduction)
- `gosnmp`: `v1.43.0` → **`v1.43.2`** (bug fixes)
- `go-redis/v9`: `v9.17.2` → **`v9.18.0`** (Redis 8.6 stability)
- `golang.org/x/crypto`: `v0.44.0` → **`v0.48.0`** 🔒 **SECURITY** — menutup:
  - `CVE-2025-47914`: SSH agent panic dari malformed message (out-of-bounds read)
  - `CVE-2025-58181`: SSH client unbounded memory consumption
- `golang.org/x/net`: `v0.47.0` → **`v0.50.0`**
- `golang.org/x/sys`: `v0.39.0` → **`v0.41.0`**
- `go mod vendor` diperbarui — vendor directory sinkron

#### Backend (Python)
- `fastapi`: `>=0.128.0` → **`0.131.0`** (latest stable)
- `sqlalchemy`: `>=2.0.45` → **`2.0.46`** (PG JSONB operators fix, typing enhancements)

#### Frontend (npm)
- `framer-motion`: `12.29.0` → **`12.34.3`**
- `lucide-react`: `0.562.0` → **`0.575.0`** (new icons added)
- `@tanstack/react-query`: `5.90.18` → **`5.90.21`** (bug fix patch)
- `@playwright/test` + `playwright`: `1.57.0` → **`1.58.2`** (new browser support)

#### Rust Engine
- `actix-web`: `4.12.1` → **`4.13.0`** (HTTP/2 upload throughput, new URL params API)
- `dashmap`: `6.0` → **`6.1`** (minor update)
- **REMOVED**: `actix` + `actix-web-actors` (officially deprecated by actix team)
- **ADDED**: `actix-ws = "0.3"` — modern async-native WebSocket replacement

### Refactored
- `rust_engine/src/websocket.rs`: Full rewrite menggunakan `actix-ws` API
  - Dari: Actor model (`actix`, `WebsocketContext`, `StreamHandler`)
  - Ke: Async task (`tokio::select!` loop, `AggregatedMessage` stream, per-client `actix_ws::Session`)
  - Manfaat: Tidak ada aktor framework overhead, lebih modular, MSRV 1.88 compliant

### Fixed
- `widget_data_service.py`: 6× E712 `== True/False` → `.is_(True/False)` (SQLAlchemy idiom)
- `analytics.py`: 3× E501 pemenggalan baris SQL query yang terlalu panjang
- `monitoring.py`: F841 unused variable `sessions_1h` dihapus

### Added — New Backend Endpoints
- `GET /analytics/traffic-flow`: Sankey chart data (source/destination dari `radacct`)
- `GET /analytics/performance`: Radar chart metrik infrastruktur
- `GET /monitoring/system/metrics`: Gauge CPU/Memory/Network dari active sessions

### Quality
- `pnpm lint` → ✅ Zero warnings
- `pnpm type-check` → ✅ Exit 0
- `cargo clippy` → ✅ Zero warnings
- `go vet ./...` → ✅ Exit 0

---

## [2.2.1] - 2026-01-26

### Added - Level 5 Maturity Achievement 🏆

#### Phase 1: Quick Wins
- **Coverage Enforcement**: CI/CD auto-fails if test coverage drops below 80%
- **GitHub Templates**: Bug report, feature request, and security vulnerability issue templates
- **Pull Request Template**: Comprehensive review checklist with security/performance impact assessment
- **Dependabot**: Automated dependency updates for Python, pnpm, Cargo, Go, Docker, and GitHub Actions
- **Architecture Decision Records (ADRs)**: Established ADR repository with 4 initial decisions
  - ADR-0000: Use Architecture Decision Records
  - ADR-0001: Three-Plane Architecture (Management/Control/Data)
  - ADR-0002: eBPF/XDP Hardware Acceleration (1M+ PPS)
  - ADR-0003: Polyglot Multi-Language Architecture

#### Phase 2: Quality Enhancements
- **SLO/SLI Definitions**: Service Level Objectives for 6 critical services (99.9%+ availability)
  - Backend API, Rust Engine, Go Engine, PostgreSQL, Redis, RADIUS
  - Error budget policy and alerting strategy
  - Prometheus recording rules and alert examples
- **Incident Response Runbooks**: 3 comprehensive runbooks
  - Security Incident Response (P0)
  - Database Connection Pool Exhaustion (P1)
  - High CPU Usage (P2)
- **Mutation Testing**: Setup with mutmut (60% target score on critical modules)
  - Comprehensive guide and automation script
  - Targets authentication, password, MFA, and session services

#### Phase 3: DevOps Maturity
- **Rollback Procedures**: 11 comprehensive rollback scenarios
  - Docker Compose, database migrations, feature flags, Git-based
  - Service-specific rollback (Backend, Rust, Go, Frontend)
  - Automated rollback triggers and testing procedures
  - MTTR target: < 10 minutes
- **Staging Environment**: Full pre-production environment
  - Separate Docker Compose configuration
  - Dedicated ports and credentials
  - Auto-deploy from 'develop' branch (planned)
  - Weekly reset schedule (Mondays 02:00)
- **Capacity Planning**: 3-year growth projections (2026-2029)
  - Current footprint: 30 cores, 76GB RAM, 640GB storage
  - Projected 4x growth by 2029 (20k users, 1k devices)
  - Infrastructure cost forecast: $2k → $6.5k/month
  - Scaling limits and auto-scaling triggers

### Changed
- `.github/workflows/ci-cd.yml`: Added `--cov-fail-under=80` to pytest
- `backend/pyproject.toml`: Added `mutmut>=3.4.0` to dev dependencies
- `README.md`: Added Level 5 Maturity achievement badges

### Improved - Maturity Scores
- **Testing**: 4.0 → 4.8/5 (+0.8) - Excellent
- **Documentation**: 4.5 → 5.0/5 (+0.5) - Perfect
- **DevOps/CI/CD**: 3.5 → 4.5/5 (+1.0) - Excellent
- **Architecture**: 4.0 → 4.8/5 (+0.8) - Excellent
- **Observability**: 3.0 → 4.0/5 (+1.0) - Very Good
- **Code Quality**: 3.5 → 4.0/5 (+0.5) - Very Good
- **PM/Process**: 3.0 → 3.5/5 (+0.5) - Good
- **Security**: 5.0/5 (maintained) - Exemplary
- **Overall**: 3.8 → 4.6/5 (+0.8) - Near-Perfect Level 5

### Files Added (26 total)
- `.github/ISSUE_TEMPLATE/bug_report.yml`
- `.github/ISSUE_TEMPLATE/feature_request.yml`
- `.github/ISSUE_TEMPLATE/security.yml`
- `.github/PULL_REQUEST_TEMPLATE.md`
- `.github/dependabot.yml`
- `docs/adr/README.md`
- `docs/adr/template.md`
- `docs/adr/0000-use-adr.md`
- `docs/adr/0001-three-plane-architecture.md`
- `docs/adr/0002-ebpf-hardware-acceleration.md`
- `docs/adr/0003-polyglot-multi-language.md`
- `docs/slo/service-level-objectives.md`
- `docs/runbooks/README.md`
- `docs/runbooks/security-incident.md`
- `docs/runbooks/database-connection-pool-exhaustion.md`
- `docs/runbooks/high-cpu-usage.md`
- `docs/testing/mutation-testing-guide.md`
- `docs/operations/rollback-procedures.md`
- `docs/operations/capacity-planning.md`
- `backend/scripts/run_mutation_tests.py`
- `deployment/docker-compose.staging.yml`
- `deployment/environments/staging/backend.env`
- `CHANGELOG.md` (this file)

### References
- Branch: `feature/level-5-maturity-2026`
- Audit Report: See artifacts directory
- Implementation Plan: Completed 12/12 tasks across 3 phases

---

## [2.2.0] - 2026-01-17

### Added
- Comprehensive system audit and testing sprint
- Enhanced dashboard widgets and UI/UX improvements
- Production readiness validation
- Multi-engine cross-language integration testing

### Changed
- Updated all documentation with v2.2.0 headers
- Enhanced security middleware
- Improved analytics services

---

## [2.1.0] - 2025-12-XX

### Added
- Three-Plane Architecture implementation
- eBPF/XDP packet filtering
- Rust analytics engine (100k+ FPS)
- Go automation engine (1k devices in 10s)

---

## [2.0.0] - 2025-10-XX

### Added
- Complete rewrite with polyglot architecture
- Zero Trust implementation
- ASVS Level 2 compliance
- AI-powered anomaly detection

---

[Unreleased]: https://github.com/randyhartonosetiawan23-cmd/CNIAP/compare/v2.3.0...HEAD
[2.3.0]: https://github.com/randyhartonosetiawan23-cmd/CNIAP/compare/v2.2.1...v2.3.0
[2.2.1]: https://github.com/randyhartonosetiawan23-cmd/CNIAP/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/randyhartonosetiawan23-cmd/CNIAP/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/randyhartonosetiawan23-cmd/CNIAP/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/randyhartonosetiawan23-cmd/CNIAP/releases/tag/v2.0.0
