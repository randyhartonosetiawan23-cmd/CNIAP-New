# CNIAP Enterprise v0.9 — Master Project Plan

> **Campus Network Intelligence & Automation Platform**
> Dokumen ini adalah single source of truth untuk semua fase implementasi, dari infrastruktur dasar hingga production-ready deployment.
> Terakhir diperbarui: 22 Mei 2026 (Sprint 12 — NAS Rust Telemetry Cutover & Runtime Sync)

---

## Status Ringkasan

| Metrik | Nilai |
|--------|-------|
| Backend LoC | 94,624 (Python 3.14.5) |
| Frontend LoC | 61,009 (Next.js 16 / React 19) |
| Go Engine LoC | 9,006 (Go 1.26) |
| Rust Engine LoC | 6,342 (Rust 1.92.0) |
| Domain DDD | 16 bounded contexts |
| Tabel Database | 114 tabel + alembic_version (model_metrics_history added, 8 hypertables) |
| Docker Containers | 13 (semua healthy) |
| Test Suite | 2,379 backend + 250+ frontend tests passed · 0 failed |
| AI/ML Test Suite | 254 passed · 0 failed (96 AI + 58 ML + 2 pipeline integration) |
| Observability Tests | 141 passed · 0 failed (includes Zabbix observer) |
| ML Models Active | 4 (IsolationForest, LOF, TrafficLSTM, Autoencoder) |
| ML Stack | PyTorch 2.10.0 CPU, scikit-learn 1.8, ONNX 1.20+ORT 1.24+onnxscript 0.6 |
| ML E2E Verified | PyTorch → ONNX export → ORT inference ✅ |
| Zabbix API | v7.4.7 — observer auth + host/problem queries verified ✅ |
| Vendor Integration | MikroTik, Cisco, Ruijie, UniFi, Aruba, Juniper |

---

## State Saat Ini

- Rust adalah data-plane telemetry source of truth untuk SNMP, NetFlow/IPFIX, DNS telemetry, dan NAS flow summaries.
- Go tetap berada di control plane untuk CoA/POD, eBPF/XDP, topology discovery, dan push konfigurasi paralel.
- Zabbix dipertahankan sebagai observer/alerting compatibility layer, bukan backbone telemetry.
- DNS resolver tetap dedicated upstream cache/validator; Rust hanya menangani telemetry dan forensics.
- Workspace, Docker, dan CI dipin pada Python 3.14.5.

---
## Daftar Isi

- [State Saat Ini](#state-saat-ini)
- [Fase 0: Stabilisasi Infrastruktur Docker](#fase-0-stabilisasi-infrastruktur-docker)
- [Fase 1: Database & Model Layer](#fase-1-database--model-layer)
- [Fase 2: Service Layer & Business Logic](#fase-2-service-layer--business-logic)
- [Fase 3: API Layer & Contract Validation](#fase-3-api-layer--contract-validation)
- [Fase 4: Integrasi Antar-Service (Inter-Service)](#fase-4-integrasi-antar-service-inter-service)
- [Fase 5: Frontend — UI/UX Completeness](#fase-5-frontend--uiux-completeness)
- [Fase 6: Integrasi Perangkat Jaringan (MikroTik, Cisco, dll)](#fase-6-integrasi-perangkat-jaringan-mikrotik-cisco-dll)
- [Fase 7: Observability Bridge & Zabbix Observer](#fase-7-observability-bridge--zabbix-observer)
- [Fase 8: RADIUS & Hotspot Production](#fase-8-radius--hotspot-production)
- [Fase 9: AI/ML — Training & Anomaly Detection](#fase-9-aiml--training--anomaly-detection)
- [Fase 10: Keamanan & Hardening](#fase-10-keamanan--hardening)
- [Fase 11: Observability & Monitoring Production](#fase-11-observability--monitoring-production)
- [Fase 12: Deployment Production & Go-Live](#fase-12-deployment-production--go-live)

---

## Fase 0: Stabilisasi Infrastruktur Docker

**Tujuan:** Semua 13 container berjalan stabil, saling terkoneksi, dan health check 100%.

### 0.1 Container Orchestration
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 0.1.1 | Docker Compose dev — 13 container healthy | ✅ Selesai | Sprint 6 |
| 0.1.2 | Docker Compose prod — mirror dev topology | ✅ Selesai | Sprint 8 |
| 0.1.3 | Health check untuk semua service | ✅ Selesai | Sprint 10 |
| 0.1.4 | `depends_on` + `condition: service_healthy` lengkap | ✅ Selesai | Sprint 10 — Rust Engine ditambah Redis |
| 0.1.5 | Resource limits (CPU/Memory) per container | ✅ Selesai | Sprint 7 |
| 0.1.6 | Security: `no-new-privileges`, non-root users | ✅ Selesai | Sprint 7 |

### 0.2 Networking & Service Discovery
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 0.2.1 | Single Docker network `nms_bridge_2026` | ✅ Selesai | |
| 0.2.2 | RADIUS ports bind 127.0.0.1 (dev) | ✅ Selesai | Sprint 8 |
| 0.2.3 | Internal API key auth antar engine | ✅ Selesai | INTERNAL_API_KEY |
| 0.2.4 | Redis DB isolation (DB0/DB1/DB2) | ✅ Selesai | Sprint 10 |
| 0.2.5 | Traefik reverse proxy ke Frontend/Backend | ⬜ Belum | Konfigurasi label Traefik |
| 0.2.6 | TLS internal antar service (mTLS) | ✅ Selesai | Sprint 12 — Verified RabbitMQ/mTLS stabilization (dev relaxed) |

### 0.3 Data Layer
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 0.3.1 | TimescaleDB 2.24.0 + extension aktif | ✅ Selesai | |
| 0.3.2 | Hypertables: 8 total (netflow, dns, metrics, audit, radacct, flow_1min, flow_5min, user_session_events) | ✅ Selesai | Phase 1 Verify — 8 hypertables, 2 with compression (radacct, session_events) |
| 0.3.3 | Retention policies: 10 total (netflow=30d, dns=14d, metrics=90d, audit=365d, flow_1min=7d, flow_5min=30d, session_events=90d, radacct=7d, hourly_agg=6mo, daily_agg=5yr) | ✅ Selesai | Phase 1 Verify — 10 policies covering all 8 hypertables + 2 aggregates |
| 0.3.4 | Continuous Aggregates: analytics_hourly_usage, analytics_daily_usage | ✅ Selesai | Phase 1 Verify — 2 materialized views (NOT traffic_dns_hourly) |
| 0.3.5 | Backup script `deployment/scripts/backup.sh` | ✅ Selesai | Sprint 4: rewrite lengkap — environment-aware (dev/staging/prod), sha256 checksum, `pg_restore --list` integrity check, `--dry-run`/`--verify` modes, retention cleanup. `restore.sh` juga direwrite: checksum verify, drop+recreate DB, post-restore table count validation. Dry-run verified ✓ |
| 0.3.6 | Automated daily backup via cron/scheduler | ✅ Selesai | Sprint 6: `app/tasks/backup_task.py` — `@broker.task(schedule=[{"cron": "0 2 * * *"}])`, asyncio subprocess, 30-min timeout, registered di worker+scheduler dev+prod compose |

---

## Fase 1: Database & Model Layer

**Tujuan:** 45 model files + 113 tabel terverifikasi, migrasi Alembic terkontrol, seed data tersedia.

**Status:** ✅ Phase 1 Verified (2026-03-01) — 114 DB tables (113 + alembic_version), 8 hypertables, 2 continuous aggregates, 10 retention policies, 5 seed functions (99 records), 2365 tests passing.

### 1.1 Model Audit per Domain

| Domain | Model Files | Table Count | Schema Files | Status |
|--------|:-----------:|:-----------:|:------------:|:------:|
| **identity** | 6 | 6 | 9 | ✅ Lengkap |
| **radius** | 4 | 15 | 8 | ✅ Lengkap |
| **hotspot** | 1 | 7 | 1 | ✅ Lengkap |
| **billing** | 2 | 7 | 2 | ✅ Lengkap (has schemas) |
| **topology** | 5 | 9 | 7 | ✅ Lengkap |
| **ipam** | 1 | 4 | 1 | ✅ Lengkap |
| **analytics** | 4 | 26 | 4 | ✅ Lengkap (largest domain, 22 in single file) |
| **observability** | 3 | 9 | 2 | ✅ Lengkap |
| **automation** | 4 | 7 | 2 | ✅ Lengkap (1 model uses SQLAlchemy Base) |
| **policy** | 3 | 6 | 2 | ✅ Lengkap |
| **academic** | 5 | 9 | 4 | ✅ Lengkap |
| **ai** | 1 | 1 | 0 | 🔶 Perlu schema |
| **traffic** | 2 | 3 | 0 | 🔶 Perlu schema |
| **security** | 1 | 1 | 0 | 🔶 Perlu schema |
| **config** | 1 | 1 | 0 | 🔶 Perlu schema |
| **system** | 2 | 2 | 2 | ✅ Lengkap |
| **TOTAL** | **45** | **113** | **44** | **12/16 lengkap** |

### 1.2 Migrasi & Seed Data
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 1.2.1 | Alembic migration chain valid (8 revisions) + version stamped | ✅ Selesai | Phase 0 Verify — head `stabilize_db_fk_flow` |
| 1.2.2 | Seed data: default Role (super_admin, net_ops, helpdesk, auditor, viewer) | ✅ Selesai | Phase 1 — `init_seed_data.py` seed_roles() — 5 roles |
| 1.2.3 | Seed data: default FeatureFlag (20 features from FEATURE_REGISTRY) | ✅ Selesai | Phase 1 — seed_feature_flags() — 20 flags |
| 1.2.4 | Seed data: default RADIUS dictionary (RFC 2865/2866 + vendors) | ✅ Selesai | Phase 1 — seed_radius_dictionary() — 31 attrs + 21 values |
| 1.2.5 | Seed data: default InternetPlan + BandwidthProfile | ✅ Selesai | Phase 1 — seed_internet_plans() — 4 profiles + 4 plans |
| 1.2.6 | Seed data: default SystemSetting (SMTP, Zabbix, Notification, etc) | ✅ Selesai | Phase 1 — seed_system_settings() — 14 settings |
| 1.2.7 | Data migration test (backup → restore → verify) | ⬜ Belum | |

---

## Fase 2: Service Layer & Business Logic

**Tujuan:** Setiap domain punya service layer yang lengkap, bukan hanya router-level CRUD.

**Status:** ✅ Phase 2 Verified (2026-03-01) — 95 service files, 31,062 lines across 16 domains. 380 test files (168 domain tests). All 265 service imports use direct-path pattern.

### 2.1 Service Completeness per Domain

| Domain | Service Files | Lines | Key Services | Status |
|--------|:------------:|------:|--------------|:------:|
| **identity** | 9 | 2,957 | AuthService(720L), UserService, RoleService, SessionService, PasswordService(503L), MFAService, SAMLService, ImportService, AccountSecurityService | ✅ Lengkap |
| **radius** | 16 | 4,222 | RadiusService(861L), CoAService, ProfileService, NasService, EndpointService, DynamicNasService, DictionaryService, QoSService, Import, AlertingService, dll | ✅ Lengkap |
| **hotspot** | 3 | 1,249 | HotspotService(570L), VoucherService(565L: generate/redeem/void/batchPDF), EventService(114L) | ✅ Lengkap |
| **billing** | 4 | 1,188 | BillingService(436L), PaymentService(472L: methods/transactions/mark_paid/daily_summary), QuotaService, GatewayService(187L: multi-provider) | ✅ Lengkap |
| **topology** | 8 | 1,889 | TopologyService, DeviceAccessService(376L), DiscoveryService(354L), VisualService(387L), LocationService, CredentialService, BuildingService, RogueService | ✅ Lengkap |
| **ipam** | 2 | 556 | IpamService(419L), DHCPIntegrationService(137L) | ✅ Lengkap |
| **analytics** | 12 | 5,090 | WidgetDataService(1222L), AnalyticsService(1126L), DashboardService, ReportService, FlowService, ScoringService, AggregationService, ExportService, PDFService, EmailService, dll | ✅ Lengkap |
| **observability** | 6 | 3,630 | ZabbixService(1598L), CorrelationService(607L), AuditService(539L), MonitoringService(428L), MetricsAggregationService, NotificationService + ZabbixAlertConsumer | ✅ Lengkap |
| **automation** | 10 | 3,327 | NornirService(586L), AWXService(465L), ComplianceService(398L), EscalationService, AnsibleRunnerService, SchedulerService, RollbackService, BackupService, AutomationService, ZtpService | ✅ Lengkap |
| **policy** | 9 | 3,112 | PolicyService(585L), HistoryService(435L), MLRiskService(412L), RadiusContextService(346L), GeoIPService(336L), DLQService, TimeService, DeploymentService, RustPolicyService | ✅ Lengkap |
| **academic** | 7 | 1,227 | LdapSyncService(627L), ExamService(164L), AcademicService, GraduateService, ProfileService, CalendarService, OrganizationService | ✅ Lengkap |
| **ai** | 6 | 3,071 | AnomalyService(566L), RecommendationEngine(744L), Orchestrator(539L), ForecastingService(259L), ActionExecutor(212L), AnomalyConsumer(184L) + ReasoningEngine(216L) + Performance(497L) | ✅ Lengkap |
| **traffic** | 1 | 250 | AnalyticsService(250L: summary/top_domains/top_talkers/traffic_chart) | ✅ Lengkap |
| **security** | 2 | 679 | XDPService(424L: block/unblock/bulk_block), SpoofingService(255L: MAC spoof + impossible travel detection) | ✅ Lengkap |
| **config** | 2 | 398 | ConfigService(215L: pull/snapshot/dry_run), SearchService(183L: search/regex) | ✅ Lengkap |
| **system** | 2 | 322 | FeatureService(174L), SettingService(148L) | ✅ Lengkap |
| **TOTAL** | **95** | **31,062** | | **16/16 lengkap** |

### 2.2 Business Logic Critical Path
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 2.2.1 | RADIUS user lifecycle (create → activate → session → accounting → expire) | ✅ Lengkap | 16 service files, 4,222 lines |
| 2.2.2 | Hotspot voucher lifecycle (generate → print → redeem → expire) | ✅ Lengkap | VoucherService: generate_vouchers, redeem_voucher, void_voucher, get_batch_pdf — full workflow |
| 2.2.3 | Config deployment pipeline (template → render → deploy → verify → rollback) | ✅ Lengkap | AutomationService(create_job), RollbackService(273L), BackupService(258L), NornirService(586L: multi-vendor push) |
| 2.2.4 | Policy enforcement chain (rule → vendor template → push → verify) | ✅ Lengkap | PolicyService + DeploymentService + RustPolicyService + 5 vendor templates + GeoIPService + MLRiskService |
| 2.2.5 | Billing lifecycle (plan → subscribe → invoice → payment → renew/expire) | 🔶 Parsial | BillingService(CRUD plans/voucher), PaymentService(transactions/mark_paid), GatewayService(multi-provider) — auto-renewal belum |
| 2.2.6 | Academic calendar integration (semester → exam → holiday → auto-policy) | 🔶 Parsial | CRUD ada, LdapSyncService(627L), auto-policy trigger belum terhubung ke PolicyService |

---

## Fase 3: API Layer & Contract Validation

**Tujuan:** Setiap endpoint API terdokumentasi, ter-test, dan mengikuti kontrak yang konsisten.
> Diverifikasi: 2 Maret 2026 — OpenAPI bug diperbaiki (15 file), schema validated live.

### 3.1 API Statistics (Verified)
| Metrik | Nilai |
|--------|-------|
| Total Paths | 332 |
| Total Operations | 407 (224 GET, 126 POST, 32 DELETE, 19 PATCH, 6 PUT) |
| Router/Endpoint Files | 29 |
| Component Schemas | 252 |
| OpenAPI Spec Size | 588 KB (JSON) |
| OpenAPI Version | 3.1.0 |
| Auth: ScopeGuard Protected | 338 endpoints |
| Auth: Public (Intentional) | 30 endpoints |
| Auth: Unguarded (Review!) | 10 endpoints (termasuk 5 feature_flags) |
| Explicit Rate Limits | 2/407 (0.5%) — **GAP kritis** |

### 3.2 Endpoint Inventory (29 endpoint files → 407 operations)
| API Group | File | Endpoints | Test Coverage | Status |
|-----------|------|:---------:|:-------------:|:------:|
| Auth | `login.py` | Login, token refresh, logout | ✅ | ✅ |
| Auth Admin | `auth_admin.py` | Password reset, MFA setup | ✅ | ✅ |
| Users | `users.py` | CRUD, import, bulk actions | ✅ | ✅ |
| Roles | `roles.py` | CRUD, permission assignment | ✅ | ✅ |
| Profile | `profile_api.py` | Get/update profile | ✅ | ✅ |
| Dashboard | `dashboard.py` | Widget config, data aggregation | ✅ | ✅ |
| Analytics | `analytics.py` | Usage stats, trend, forecast | ✅ | 🔶 |
| Metrics | `metrics.py` | Real-time metrics, health | ✅ | ✅ |
| Monitoring | `monitoring.py` | Device status, alerts | ✅ | 🔶 |
| Audit | `audit.py` | Audit log query, export | ✅ | ✅ |
| RADIUS QoS | `radius_qos.py` | Bandwidth profiles, QoS rules | ✅ | ✅ |
| Dynamic NAS | `dynamic_nas_api.py` | NAS management | ✅ | ✅ |
| CoA | `coa_api.py` | Disconnect, CoA push | ✅ | 🔶 Perlu live test |
| Flow | `flow.py` | NetFlow stats, top talkers | ✅ | 🔶 |
| Infrastructure | `infrastructure.py` | Device CRUD, topology | ✅ | ✅ |
| Device Access | `device_access.py` | SSH/SNMP credential mgmt | ✅ | 🔶 |
| Zabbix | `zabbix.py` | Zabbix proxy API | ✅ | 🔶 Perlu live test |
| Export | `export.py` | CSV/PDF export | ✅ | ✅ |
| Features | `features.py` | Feature flags | ✅ | ✅ |
| Settings | `settings_privacy.py` | Privacy & system settings | ✅ | ✅ |
| Notifications | `notifications.py` | Push/email/telegram | ✅ | 🔶 |
| Organization | `organization_api.py` | Faculty/department CRUD | ✅ | ✅ |
| SAML | `saml_api.py` | SSO integration | ✅ | 🔶 |
| Usage | `usage_api.py` | Bandwidth usage per user | ✅ | ✅ |
| Proxy | `proxy.py` | General proxy | ✅ | ✅ |
| Rust Proxy | `rust_proxy.py` | Rust Engine proxy | ✅ | 🔶 |
| WebSocket | `ws.py` | Real-time events | ✅ | 🔶 |
| **Public** | `portal.py`, `sso.py` | Captive portal, SSO login | ✅ | ✅ |
| **Domain** | `automation/`, `billing/`, `hotspot/`, `ipam/`, `radius/`, `security/` | Domain-specific CRUD | ✅ | ✅ |

### 3.3 API Quality Tasks
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 3.3.1 | OpenAPI schema auto-generate dan valid | ✅ Selesai | Fixed: 15 file `from __future__ import annotations` dihapus → schema 332 paths, 252 schemas. Live endpoint `/api/v1/openapi.json` → 200 OK (588KB). `/docs` → 200 OK. |
| 3.3.2 | Pagination konsisten (limit/offset/cursor) | ✅ Selesai | Sprint 4: `app/core/pagination.py` — `PageParams` (Depends), `paginate()` helper. Diterapkan ke: users, roles, audit logs, radius_qos. Response shape: `{items, total, page, size, pages}`. |
| 3.3.3 | Error response format uniform (RFC 7807) | ✅ Selesai | DomainError handler, Sprint 9 |
| 3.3.4 | Rate limiting per endpoint | 🔶 Parsial | Sprint 3: rate limit ditambahkan ke 9 file (login, portal, users, features, monitoring, export×4, auth_admin, AI router×5, webhook) — perkiraan 30+/407 endpoint kini punya explicit limit |
| 3.3.5 | API versioning strategy documented | ⬜ Belum | Semua endpoint di `/api/v1/`, belum ada strategi v2 migration |
| 3.3.6 | Integration test semua endpoint (live DB) | 🔶 Parsial | 380 test files, 168 domain tests. Per-endpoint coverage map belum ada |
| 3.3.7 | Auth guard review: 10 unguarded endpoints | ✅ Selesai | Sprint 4: scan 407+ endpoint. 8 endpoint publik (intentional: login, SAML, password reset, proxy ForwardAuth, AWX webhook). 1 gap real ditutup: `GET /api/v1/ws/stats` ditambah `Depends(get_current_user)`. 0 unguarded API endpoint. |

### 3.4 Bugs Fixed (Phase 3 Verification)
| # | Issue | Fix | Files |
|---|-------|-----|-------|
| 3.4.1 | OpenAPI schema crash — `PydanticUserError` forward refs | Hapus `from __future__ import annotations` dari 15 file, pindah TYPE_CHECKING imports ke runtime | 15 router/API files |
| 3.4.2 | `api/deps.py` — `Permission` di TYPE_CHECKING | Pindah ke runtime import | `app/api/deps.py` |

---

## Fase 4: Integrasi Antar-Service (Inter-Service)

**Tujuan:** Backend ↔ Go Engine ↔ Rust Engine ↔ RabbitMQ ↔ Redis ↔ DB — semua path tervalidasi.
> Diverifikasi: 2 Maret 2026 — Phase 0 (queues, Redis, HTTP) + Phase 4 deep-verify.

### 4.1 Message Queue Integration (RabbitMQ)
| # | Queue | Producer | Consumer | Status |
|---|-------|----------|----------|:------:|
| 4.1.1 | `taskiq` | Backend Scheduler | TaskIQ Worker | ✅ |
| 4.1.2 | `go.coa.requests` | Backend → API | Go Engine | ✅ |
| 4.1.3 | `go.coa.mass` | Backend → bulk | Go Engine | ✅ |
| 4.1.4 | `go.coa.generic` | Backend | Go Engine | ✅ |
| 4.1.5 | `go.snmp.requests` | Backend | Go Engine | ✅ |
| 4.1.6 | `go.zabbix.sync` | Backend scheduler | Go Engine | ✅ |
| 4.1.7 | `go.ztp.boot_event` | DHCP hook | Go Engine (4 consumers) | ✅ |
| 4.1.8 | `go.xdp.block_ip` | Policy engine | Go Engine (XDP) | ✅ |
| 4.1.9 | `go.xdp.unblock_ip` | Policy engine | Go Engine (XDP) | ✅ |
| 4.1.10 | `go.xdp.metrics` | Go Engine | Backend | ✅ |
| 4.1.11 | `rust.policy.update` | Backend | Rust Engine | ✅ |
| 4.1.12 | `rust.flow.control` | Backend | Rust Engine | ✅ |
| 4.1.13 | `rust.flow.stats` | Rust Engine | Backend | ✅ |
| 4.1.14 | `go.zabbix.alerts` | Go Engine | Backend | ✅ |
| 4.1.15 | `ai_anomaly_processor` | Rust/Go Engine | AI Consumer (4) | ✅ |
| 4.1.16 | `taskiq.dead_letter` | Failed tasks | — (monitoring) | ✅ |

### 4.2 Redis Integration
| # | Database | Owner | Purpose | Status |
|---|:--------:|-------|---------|:------:|
| 4.2.1 | DB0 | Backend | Session cache, API cache, rate limiter | ✅ |
| 4.2.2 | DB1 | TaskIQ + Go Engine | Task results, Go Engine cache | ✅ |
| 4.2.3 | DB2 | Rust Engine | Flow cache, anomaly state | ✅ |

### 4.3 Database Integration
| # | Service | Connection | Status |
|---|---------|-----------|:------:|
| 4.3.1 | Backend → TimescaleDB (asyncpg) | 113 tables via SQLAlchemy 2.0 | ✅ |
| 4.3.2 | Rust Engine → TimescaleDB (sqlx) | flow_stats + DNS tables | ✅ |
| 4.3.3 | Go Engine → (via RabbitMQ only) | Tidak langsung ke DB | ✅ By design |
| 4.3.4 | RADIUS → TimescaleDB (rlm_sql) | rad* tables | ✅ |
| 4.3.5 | Zabbix → zabbix-db (PostgreSQL terpisah) | Internal Zabbix schema | ✅ |

### 4.4 HTTP Inter-Service
| # | Path | Auth Method | Status |
|---|------|-------------|:------:|
| 4.4.1 | Backend → Go Engine (:8091) | X-API-Key header | ✅ |
| 4.4.2 | Backend → Rust Engine (:8090) | X-API-Key header | ✅ |
| 4.4.3 | Frontend → Backend (:8000) | JWT Bearer token | ✅ |
| 4.4.4 | Go Engine → Zabbix Web (:8080) | JSON-RPC auth token | ✅ |
| 4.4.5 | Backend → Zabbix Web (:8080) | JSON-RPC auth token | ✅ Verified | `ZabbixClient` di `zabbix_service.py` — JSON-RPC 2.0 via httpx, retry + backoff, Zabbix 6.4+ Bearer auth |

### 4.5 Remaining Inter-Service Tasks
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 4.5.1 | Backend consume `go.zabbix.alerts` dari queue | ✅ Selesai | Phase 0 Verify — ZabbixAlertConsumer created, running as background service |
| 4.5.2 | Backend consume `rust.flow.stats` dari queue | ✅ Selesai | `FlowStatsConsumer` terdaftar di BackgroundServiceManager (item 4 start_all/stop_all) + broadcast ke WebSocket room 'dashboard' — verified Sprint 3 |
| 4.5.3 | WebSocket hub relay real-time events ke Frontend | ✅ Selesai | Sprint 3: `RealtimeContext.tsx` provider wraps full app — `useWebSocket` hook terhubung ke semua consumer events (flow_stats_update, anomaly_detected, new_alert, device_boot). Header shows live status dot. |
| 4.5.4 | TaskIQ dead letter monitoring + alert | ✅ Selesai | `DeadLetterQueueService` + Prometheus metrics (`policy_dlq_*`) + REST API `/dlq/stats|messages|retry|acknowledge` — scope: policy domain. In-memory storage (bukan persistent). |
| 4.5.5 | Circuit breaker antar service | ✅ Selesai | Sprint 4: `app/core/circuit_breaker.py` — pure asyncio, 3 state (CLOSED/OPEN/HALF_OPEN), asyncio.Lock. Pre-defined: `zabbix_breaker` (5 failures, 30s), `rust_engine_breaker` (3 failures, 20s), `radius_coa_breaker` (5 failures, 60s). Integrated ke ZabbixService._call() dan rust_proxy.proxy_request(). |

---

## Fase 5: Frontend — UI/UX Completeness

**Tujuan:** Semua halaman berfungsi, terhubung ke API, responsif, dan UX profesional.
> Diverifikasi: 2 Maret 2026 — 66 pages, 192 components, 61K LoC, 24 API services.

### 5.1 Frontend Statistics (Verified)
| Metrik | Nilai |
|--------|-------|
| Total Pages | 66 `page.tsx` files |
| Component Files | 192 (53 UI core, 139 features/widgets) |
| API Service Modules | 24 (hand-written, `apiFetch` wrapper) |
| Total LoC | 61,009 (330 files) |
| UI Framework | shadcn/ui (Radix UI + Tailwind CSS + Lucide icons) |
| State Management | React Query v5 + 9 React Contexts |
| Charts | Recharts v3 |
| Data Tables | @tanstack/react-table + react-virtual |
| E2E Tests | 3 Playwright specs |
| Unit Tests | 0 — **GAP kritis** |

### 5.2 Page Inventory (66 pages)
| Category | Pages | API Connected | Status |
|----------|-------|:-------------:|:------:|
| **Auth** | login, force-password-change | ✅ | ✅ |
| **Dashboard** | dashboard, sessions, config-demo, showcase, showcase/enhanced, widget-showcase | ✅ | ✅ |
| **User Mgmt** | users, users/import, radius-users, radius-users/[username] | ✅ | 🔶 |
| **Hotspot** | hotspot, plans, profiles, vouchers | 🔶 | 🔶 Perlu API wiring |
| **RADIUS** | nas, sessions, profiles | ✅ | 🔶 |
| **Infrastructure** | infrastructure, device-access, status, tools, zabbix | 🔶 | 🔶 |
| **Monitoring** | monitoring, router-bandwidth, alerts | 🔶 | 🔶 Perlu real-time data |
| **Analytics** | analytics, flows, reports | 🔶 | 🔶 |
| **Topology** | topology, network-map | 🔶 | 🔶 Perlu live topology |
| **Traffic** | traffic | 🔶 | 🔶 Perlu Rust Engine proxy |
| **Policy** | policy | 🔶 | 🔶 |
| **IPAM** | ipam, subnets/[id] | 🔶 | 🔶 |
| **Automation** | automation, ansible, compliance, templates, ztp | 🔶 | 🔶 |
| **AI** | ai | 🔶 | ⬜ Perlu training data dulu |
| **Academic** | academic | 🔶 | 🔶 |
| **Security** | security, credentials | 🔶 | 🔶 |
| **Billing** | plans, vouchers | ⬜ | ⬜ |
| **Settings** | settings/*, profile (7 pages) | ✅ | ✅ |
| **NOC** | noc, wallboard | 🔶 | 🔶 Perlu real-time feeds |
| **Executive** | executive | 🔶 | 🔶 |
| **Portal** | portal, register, reset | ✅ | ✅ |
| **Audit** | audit | ✅ | ✅ |
| **Discovery** | discovery | 🔶 | 🔶 |

### 5.3 Frontend Tasks
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 5.3.1 | API client auto-generated dari OpenAPI | ⬜ Belum | 24 hand-written service modules via `apiFetch` wrapper. Bisa pakai openapi-typescript-codegen. |
| 5.3.2 | Error boundary + loading states semua halaman | 🔶 Parsial | |
| 5.3.3 | Responsive design (mobile/tablet/desktop) | 🔶 Parsial | Tailwind responsive + MobileDashboardLayout ada |
| 5.3.4 | Dark mode | ✅ Selesai | `next-themes` v0.4.6 + ThemeSwitcher + design-system.ts + widget-themes.ts |
| 5.3.5 | Real-time dashboard via WebSocket | ✅ Selesai | Sprint 3: `RealtimeContext.tsx` + `RealtimeStatusDot` + `useRealtimeDashboard/useRealtimeAlerts` hooks. Provider di `ClientRootLayout`, status dot di Header. Supports: flow_stats_update, anomaly_detected, new_alert, device_boot events. |
| 5.3.6 | Playwright E2E test untuk critical paths | 🔶 Parsial | 5 specs total. testDir bug fixed (config covered `./tests/e2e` only, original `./e2e/` specs unreachable). Kini `testMatch: ['**/e2e/**/*.spec.ts', '**/tests/e2e/**/*.spec.ts']`. Perlu expand ke 20+ specs. |
| 5.3.7 | i18n (Bahasa Indonesia / English) | ⬜ Belum | Semua string hardcoded |
| 5.3.8 | PWA support (offline-capable) | ⬜ Belum | Tidak ada manifest.json, service worker |
| 5.3.9 | Accessibility (WCAG 2.1 AA) | 🔶 Parsial | Radix UI provides baseline ARIA. Tidak ada axe testing. |
| 5.3.10 | Unit testing (vitest/jest) | 🔶 Parsial | Sprint 7: 224 tests (9 files). New: `useDrillDown.test.ts` (34 — scope nav, goBack, reset, canDrillDown, setTimePreset, setTimeRange), `useResponsive.test.ts` (27 — BREAKPOINTS, useMediaQuery mock, useBreakpoint resize, useViewportSize, useOrientation, useResponsiveValue). Gap: komponen React, halaman, form belum. |

---

## Fase 6: Integrasi Perangkat Jaringan (MikroTik, Cisco, dll)

**Tujuan:** Platform bisa connect, monitor, dan manage perangkat real di jaringan kampus.

### 6.1 MikroTik Integration (Prioritas Utama)
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 6.1.1 | MikroTik API client library (`mikrotik_api.py`, 209 lines) | ✅ Ada | Perlu pengujian dengan perangkat real |
| 6.1.2 | SNMP polling MikroTik (via Rust Engine) | ✅ Handler ada | Perlu konfigurasi SNMP community |
| 6.1.3 | Enable SNMP di MikroTik (script `enable_mikrotik_snmp.py`) | ⬜ Belum dijalankan | Script ready 108 lines |
| 6.1.4 | RADIUS authentication via MikroTik NAS | ⬜ Belum | Perlu config di MikroTik + NAS entry |
| 6.1.5 | CoA (Change of Authorization) ke MikroTik | 🔶 Parsial | Go Engine handler ada, perlu test real |
| 6.1.6 | Hotspot integration (redirect → captive portal) | ⬜ Belum | MikroTik walled-garden config |
| 6.1.7 | Bandwidth management via Queue/Mangle | ⬜ Belum | Policy template MikroTik ada |
| 6.1.8 | Config backup MikroTik via API | 🔶 Parsial | ConfigBackup model ada |
| 6.1.9 | Firmware monitoring MikroTik | ⬜ Belum | |
| 6.1.10 | MikroTik NetFlow/sFlow export ke Rust Engine | ⬜ Belum | Perlu config traffic-flow di MikroTik |

### 6.2 Cisco Integration
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 6.2.1 | Cisco integration module | ⬜ Kosong | `integrations/cisco/__init__.py` empty |
| 6.2.2 | SNMP polling Cisco IOS/IOS-XE | ⬜ Belum | Rust Engine SNMP handler ready |
| 6.2.3 | Cisco ISE RADIUS integration | ⬜ Belum | |
| 6.2.4 | Policy template Cisco IOS | ✅ Ada | `vendor_templates/cisco_ios.py` |
| 6.2.5 | SSH config push via Netmiko/Napalm | ⬜ Belum | |

### 6.3 Ruijie Integration
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 6.3.1 | Ruijie integration module | ⬜ Kosong | `integrations/ruijie/__init__.py` empty |
| 6.3.2 | Ruijie SNMP support | ⬜ Belum | Standard MIB via Rust Engine |
| 6.3.3 | Ruijie RADIUS NAS | ⬜ Belum | |

### 6.4 UniFi Integration
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 6.4.1 | UniFi integration module | ⬜ Kosong | `integrations/unifi/__init__.py` empty |
| 6.4.2 | UniFi Controller API client | ⬜ Belum | |
| 6.4.3 | Ubiquiti policy template | ✅ Ada | `vendor_templates/ubiquiti.py` |

### 6.5 Multi-Vendor Tasks
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 6.5.1 | Auto-discovery (SNMP sweep) | 🔶 Parsial | Go Engine discovery module ada |
| 6.5.2 | Device credential vault (encrypted) | ✅ Ada | DeviceCredential model |
| 6.5.3 | Multi-vendor config template engine | ✅ Ada | 5 vendor templates |
| 6.5.4 | Topology auto-mapping (CDP/LLDP) | ⬜ Belum | Model TopologyLink ada |
| 6.5.5 | Firmware version tracking | ⬜ Belum | |

---

## Fase 7: Observability Bridge & Zabbix Observer

**Tujuan:** Zabbix sebagai observer/alerting bridge — host auto-discovery, alerting, dan dashboard kompatibilitas terintegrasi.

### 7.1 Zabbix Server Setup
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 7.1.1 | Zabbix Server container healthy | ✅ Selesai | cniap-v2-monitoring-server |
| 7.1.2 | Zabbix Web UI accessible | ✅ Selesai | cniap-v2-monitoring-web:8080 |
| 7.1.3 | Zabbix DB (PostgreSQL terpisah) | ✅ Selesai | cniap-v2-monitoring-db |
| 7.1.4 | Custom user `cniap_system` created | ✅ Selesai | Go Engine berhasil fetch alerts |
| 7.1.5 | API token untuk Backend | ⬜ Belum | Backend masih pakai user/pass |

### 7.2 Zabbix Host Management
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 7.2.1 | Script `create_zabbix_user.py` (92 lines) | ✅ Ada | Perlu verifikasi sudah dijalankan |
| 7.2.2 | Script `configure_zabbix_hosts.py` (154 lines) | ✅ Ada | Perlu dijalankan dengan inventory real |
| 7.2.3 | Script `add_mikrotik_to_zabbix.py` (106 lines) | ✅ Ada | Perlu IP MikroTik real |
| 7.2.4 | Auto-discovery rule untuk subnet kampus | ⬜ Belum | Script `zabbix_discovery.py` (58 lines) ada |
| 7.2.5 | SNMP template untuk MikroTik | ⬜ Belum | `update_mikrotik_snmp_zabbix.py` (104 lines) |
| 7.2.6 | SNMP template untuk Cisco | ⬜ Belum | |
| 7.2.7 | Custom dashboard Zabbix | ⬜ Belum | script `create_zabbix_dashboard.py` (210 lines) |

### 7.3 Zabbix ↔ CNIAP Integration
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 7.3.1 | Go Engine → Zabbix API (fetch alerts) | ✅ Berjalan | 3 alerts/menit terkirim |
| 7.3.2 | Go Engine → publish `go.zabbix.alerts` | ✅ Berjalan | |
| 7.3.3 | Backend consume Zabbix alerts | ✅ Selesai | Phase 0 Verify — ZabbixAlertConsumer persists MonitoringAlert records |
| 7.3.4 | Zabbix alert → CNIAP notification | ⬜ Belum | Trigger action di Zabbix |
| 7.3.5 | Zabbix alert → auto-remediation (CoA/XDP) | ⬜ Belum | |
| 7.3.6 | CNIAP UI proxy ke Zabbix dashboard | 🔶 Parsial | Endpoint `zabbix.py` ada |
| 7.3.7 | Verify script `verify_zabbix_integration.py` (170 lines) | ⬜ Belum dijalankan | |
| 7.3.8 | Enable Zabbix actions `enable_zabbix_actions.py` (75 lines) | ⬜ Belum dijalankan | |

---

## Fase 8: RADIUS & Hotspot Production

**Tujuan:** FreeRADIUS fully functional — user auth, accounting, CoA, captive portal working end-to-end.

### 8.1 FreeRADIUS Core
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 8.1.1 | FreeRADIUS container healthy | ✅ Selesai | cniap-v2-auth-radius |
| 8.1.2 | SQL module ke TimescaleDB | ✅ Selesai | rlm_sql_postgresql |
| 8.1.3 | radcheck/radreply/radusergroup tables | ✅ Selesai | 113 tables termasuk rad* |
| 8.1.4 | Test `radtest` dari localhost | ✅ Selesai | Perlu shared secret yang benar |
| 8.1.5 | NAS client configuration | ⬜ Belum | Perlu tambah MikroTik sebagai NAS |
| 8.1.6 | Accounting (RadAcct) logging | 🔶 Parsial | Tabel ada, perlu test real session |

### 8.2 RADIUS User Management
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 8.2.1 | Create user via API → radcheck entry | ✅ Lengkap | RadiusUserService |
| 8.2.2 | Assign profile → radreply/radgroupreply | ✅ Lengkap | RadiusProfileService |
| 8.2.3 | Dynamic NAS management | ✅ Lengkap | DynamicNasService |
| 8.2.4 | CoA disconnect user | ✅ Handler ada | Go Engine handler, perlu live test |
| 8.2.5 | Bandwidth profile enforcement | 🔶 Parsial | RadiusBandwidthProfile model + RadiusQoS API |
| 8.2.6 | Session timeout management | ⬜ Belum | |
| 8.2.7 | Simultaneous-Use limitation | ⬜ Belum | |
| 8.2.8 | IP pool assignment (RadIPPool) | ⬜ Belum | Model ada |
| 8.2.9 | MAC-based auth (MAB) | ⬜ Belum | MACAccessControl model ada |

### 8.3 Captive Portal (Hotspot)
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 8.3.1 | Portal login page (Frontend `/portal`) | ✅ Ada | |
| 8.3.2 | Portal register page (`/portal/register`) | ✅ Ada | |
| 8.3.3 | Portal password reset (`/portal/reset`) | ✅ Ada | |
| 8.3.4 | Portal API backend (`portal.py`, `sso.py`) | ✅ Ada | |
| 8.3.5 | MikroTik walled-garden → redirect ke portal | ⬜ Belum | Perlu MikroTik config |
| 8.3.6 | Portal OAuth (Google/SSO) | 🔶 Parsial | UserOAuthIdentity model, SAML endpoint ada |
| 8.3.7 | Voucher redemption flow | 🔶 Parsial | Model + service ada |
| 8.3.8 | Guest Wi-Fi self-registration | ⬜ Belum | EventGuest model ada |
| 8.3.9 | Time-based auto-disconnect | ⬜ Belum | PolicySchedule model ada |

---

## Fase 9: AI/ML — Training & Anomaly Detection

**Tujuan:** AI engine berfungsi nyata — detect anomaly, forecast capacity, dan auto-recommend.

### 9.1 Data Collection (Prerequisites)
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 9.1.1 | NetFlow data collection aktif (Rust Engine) | ✅ Berjalan | UDP 2055 listener aktif |
| 9.1.2 | SNMP metrics collection (Rust Engine) | ✅ Berjalan | Polling setiap 30s |
| 9.1.3 | RADIUS accounting data (session logs) | 🔶 Parsial | Perlu real user sessions |
| 9.1.4 | Zabbix alert history sync | ✅ Berjalan | Zabbix sync task aktif |
| 9.1.5 | DNS query logs (Syslog → Rust Engine) | ✅ Berjalan | UDP 5514 listener aktif |
| 9.1.6 | Minimum 7 hari data untuk training | ✅ Selesai | 90 hari synthetic data seeded, pipeline tested |
| 9.1.7 | Data normalization pipeline | ✅ Selesai | FeatureScaler (MinMax → JSON-serializable) |

### 9.2 AI Model Training
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 9.2.1 | Anomaly detection model (Isolation Forest + LOF) | ✅ Selesai | Tier 2: IsolationForest(n=200) + LOF, persistent `.joblib` |
| 9.2.2 | LSTM Traffic Forecasting | ✅ Selesai | Tier 3: TrafficLSTM(54K params), 7-day forecast, PyTorch CPU |
| 9.2.3 | LSTM Anomaly Autoencoder | ✅ Selesai | Tier 3: AnomalyAutoencoder(14K params), reconstruction-error based |
| 9.2.4 | Capacity forecasting model (Prophet/ARIMA) | 🔶 Parsial | ForecastingService (259 lines) — LSTM can replace |
| 9.2.5 | User behavior profiling | 🔶 Parsial | AnalyticsUserProfile model ada |
| 9.2.6 | AP health scoring | 🔶 Parsial | AnalyticsApScore model ada |
| 9.2.7 | Model registry (save/load/version) | ✅ Selesai | `ModelPersistenceManager` — joblib+torch save, DB registry, atomic promotion |
| 9.2.8 | Training scheduler (nightly cron) | ✅ Selesai | TaskIQ `ml_nightly_training` cron="0 0 * * *", max 4h budget |
| 9.2.9 | Model evaluation metrics | ✅ Selesai | JSONB metrics per job: loss, accuracy, anomaly_ratio, training_time |
| 9.2.10 | Resource guard (RAM/CPU protection) | ✅ Selesai | ResourceGuard: min 1024MB RAM, max 70% CPU, 2-thread PyTorch |

### 9.3 AI Runtime
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 9.3.1 | Real-time anomaly detection pipeline | ✅ Selesai | `detect_anomalies()` → persistent IF+LOF → stateless fallback |
| 9.3.2 | Deep anomaly detection (Autoencoder) | ✅ Selesai | `detect_deep_anomalies()` → reconstruction error → severity grading |
| 9.3.3 | Traffic forecasting inference | ✅ Selesai | `forecast_traffic()` → 7-day predicted bytes/MB |
| 9.3.4 | Recommendation engine (744 lines) | ✅ Ada | Perlu testing dengan data real |
| 9.3.5 | AI Orchestrator (decision fusion) | ✅ Selesai | 539 lines + LSTM forecast + ML status integration |
| 9.3.6 | Action executor (auto-remediation) | ✅ Ada | 212 lines |
| 9.3.7 | AI dashboard di Frontend (`/ai`) | 🔶 Parsial | Page ada |
| 9.3.8 | Alert correlation engine | 🔶 Parsial | AnalyticsEventCorrelations model |

### 9.4 AI Pipeline — End-to-End Validated
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 9.4.1 | Full training pipeline E2E test | ✅ Selesai | 5 phases, 6.91s total, all models saved |
| 9.4.2 | Model inference E2E test | ✅ Selesai | IF+LOF, LSTM forecast, Autoencoder — all working |
| 9.4.3 | Model persistence (disk + DB registry) | ✅ Selesai | 4 models active, 6 files in /app/models/ |
| 9.4.4 | Dockerfile updated for deeplearning deps | ✅ Selesai | `INSTALL_DEEPLEARNING=true` build arg |
| 9.4.5 | PyTorch CPU-only installed | ✅ Selesai | torch 2.10.0+cpu (~189MB), onnx 1.20.1, onnxruntime 1.24.2 |
| 9.4.6 | 254 AI+Analytics tests pass | ✅ Selesai | 0 failures, 67s runtime |
| 9.4.7 | Monitor false positive rate | ⬜ Belum | Perlu production data |
| 9.4.8 | Tune hyperparameters dengan real data | ⬜ Belum | Setelah production deployment |

---

## Fase 10: Keamanan & Hardening

**Tujuan:** Zero-Trust compliant, OWASP Top-10 mitigated, audit trail lengkap.

### 10.1 Authentication & Authorization
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 10.1.1 | JWT + refresh token | ✅ Selesai | |
| 10.1.2 | RBAC (Role-Based Access Control) | ✅ Selesai | 4 roles: superadmin, admin, operator, viewer |
| 10.1.3 | MFA/2FA (TOTP) | ✅ Selesai | MFAService, opsional |
| 10.1.4 | SAML SSO | ✅ Ada | SAMLService + endpoint |
| 10.1.5 | Session management (concurrent limit) | ✅ Selesai | AdminSession model |
| 10.1.6 | Password policy enforcement | ✅ Selesai | PasswordHistory, complexity rules |
| 10.1.7 | IP access control (allowlist/blocklist) | ✅ Selesai | IPAccessControl model |
| 10.1.8 | Account lockout after failed attempts | ✅ Selesai | AuthService rate limit |
| 10.1.9 | Force password change on first login | ✅ Selesai | Frontend page ada |

### 10.2 Network Security
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 10.2.1 | TLS everywhere (prod) | 🔶 Parsial | Certs generated, Traefik belum configured |
| 10.2.2 | Internal mTLS antar service | ⬜ Belum | Certs ada di `certs/` |
| 10.2.3 | XDP-based IP blocking (eBPF) | ✅ Ada | Go Engine XDPService |
| 10.2.4 | RADIUS port binding 127.0.0.1 (dev) | ✅ Selesai | Sprint 8 |
| 10.2.5 | Firewall rules script | ✅ Ada | `setup_firewall.sh` |
| 10.2.6 | VPN access (Headscale) | ✅ Berjalan | Container headscale-controller up |

### 10.3 Application Security
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 10.3.1 | SQL injection protection | ✅ Selesai | SQLAlchemy parameterized queries |
| 10.3.2 | XSS protection | ✅ Selesai | React auto-escaping, CSP headers |
| 10.3.3 | CSRF protection | ✅ Selesai | SameSite cookies, CSRF token |
| 10.3.4 | Secret management (no hardcoded secrets) | 🔶 Parsial | Env files, perlu Vault integration |
| 10.3.5 | Audit logging semua admin action | ✅ Selesai | AuditLog + AuthAttempt |
| 10.3.6 | Data privacy compliance (consent tracking) | ✅ Ada | ConsentTracking model |
| 10.3.7 | Security test suite | ✅ Ada | test_security_core_suite + test_security_owasp_suite |
| 10.3.8 | Dependency vulnerability scanning | ⬜ Belum | Perlu setup dependabot / snyk |
| 10.3.9 | Container image scanning | ⬜ Belum | Trivy / Grype |

---

## Fase 11: Observability & Monitoring Production

**Tujuan:** Full visibility — metrics, logs, traces, alerting untuk semua komponen.

### 11.1 Metrics & Monitoring
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 11.1.1 | Zabbix observer monitoring semua host | 🔶 Parsial | Server up, perlu host config |
| 11.1.2 | Node Exporter (system metrics) | ✅ Berjalan | Container node-exporter |
| 11.1.3 | Backend health endpoint | ✅ Selesai | `/health` returning v0.9 |
| 11.1.4 | Custom metrics endpoint | 🔶 Parsial | `/api/v1/metrics` ada |
| 11.1.5 | Container health monitoring | ✅ Selesai | Docker healthcheck semua container |
| 11.1.6 | Database metrics (pg_stat) | ⬜ Belum | |
| 11.1.7 | RabbitMQ management dashboard | ✅ Selesai | Port 15672 |
| 11.1.8 | Redis metrics (INFO) | ⬜ Belum | |

### 11.2 Logging
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 11.2.1 | Structured JSON logging (Backend) | ✅ Selesai | structlog |
| 11.2.2 | Structured JSON logging (Go Engine) | ✅ Selesai | slog |
| 11.2.3 | Structured logging (Rust Engine) | ✅ Selesai | env_logger |
| 11.2.4 | Log aggregation (Vector) | ✅ Berjalan | cniap-vpn-vector container |
| 11.2.5 | Centralized log storage | ⬜ Belum | Perlu Loki atau Elasticsearch |
| 11.2.6 | Log rotation policy | ⬜ Belum | |

### 11.3 Alerting
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 11.3.1 | Telegram notification bot | ✅ Ada | TelegramService |
| 11.3.2 | Email notification | ⬜ Belum | Template ada, SMTP belum |
| 11.3.3 | Webhook notification | ✅ Ada | WebhookService |
| 11.3.4 | Alert escalation rules | ✅ Model ada | AlertEscalation + EscalationRule |
| 11.3.5 | On-call schedule | ⬜ Belum | |
| 11.3.6 | PagerDuty/Opsgenie integration | ⬜ Belum | |

---

## Fase 12: Deployment Production & Go-Live

**Tujuan:** Sistem siap production — scalable, resilient, documented, dan staff terlatih.

### 12.1 Infrastructure Production
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 12.1.1 | Docker Compose Production (`docker-compose.prod.yml`) | ✅ Selesai | |
| 12.1.2 | Helm Chart Kubernetes (`deployment/charts/`) | ✅ Ada | v0.9 |
| 12.1.3 | Redis HA (Sentinel) | ✅ Config ada | `docker-compose.redis-ha.yml` |
| 12.1.4 | Database backup automation | ✅ Selesai | Script ada (`backup.sh`). Sprint 6: `backup_task.py` TaskIQ cron 02:00 UTC terdaftar di worker+scheduler |
| 12.1.5 | Blue-green deployment guide | ✅ Doc ada | `docs/operations/blue-green-deployment.md` |
| 12.1.6 | Rollback procedures | ✅ Doc ada | `docs/operations/rollback-procedures.md` |
| 12.1.7 | Capacity planning | ✅ Doc ada | `docs/operations/capacity-planning.md` |
| 12.1.8 | SSL certificates (Let's Encrypt / internal CA) | 🔶 Parsial | Internal CA ada, Let's Encrypt belum |
| 12.1.9 | Domain & DNS configuration | ⬜ Belum | |

### 12.2 CI/CD Pipeline
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 12.2.1 | GitHub Actions — backend tests | ✅ Selesai | |
| 12.2.2 | GitHub Actions — frontend build | ✅ Selesai | |
| 12.2.3 | GitHub Actions — Go/Rust build | ✅ Selesai | |
| 12.2.4 | Auto-deploy ke staging | ⬜ Belum | |
| 12.2.5 | Auto-deploy ke production (manual approval) | ⬜ Belum | |
| 12.2.6 | Container registry (GHCR / Harbor) | ⬜ Belum | |

### 12.3 Documentation
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 12.3.1 | API documentation (OpenAPI/Swagger) | ✅ Selesai | Auto-generated |
| 12.3.2 | Architecture documentation | ✅ Ada | `docs/architecture/` |
| 12.3.3 | Operations runbook | 🔶 Parsial | `docs/operations/` — 4 docs |
| 12.3.4 | Troubleshooting guide | ⬜ Belum | |
| 12.3.5 | User manual (admin) | ⬜ Belum | |
| 12.3.6 | User manual (operator) | ⬜ Belum | |
| 12.3.7 | Network engineer onboarding guide | ⬜ Belum | |

### 12.4 Training & Knowledge Transfer
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 12.4.1 | Admin training material (UI walkthrough) | ⬜ Belum | |
| 12.4.2 | Network operator training (RADIUS, CoA, QoS) | ⬜ Belum | |
| 12.4.3 | NOC operator training (monitoring, alerting) | ⬜ Belum | |
| 12.4.4 | Developer onboarding (architecture, coding standards) | 🔶 Parsial | ADR docs ada |
| 12.4.5 | Disaster recovery drill | ⬜ Belum | |
| 12.4.6 | UAT (User Acceptance Testing) | ⬜ Belum | `docs/testing/UAT_GUIDE.md` ada |

### 12.5 Go-Live Checklist
| # | Task | Status | Catatan |
|---|------|--------|---------|
| 12.5.1 | Semua container healthy ≥ 24 jam | ⬜ Belum | |
| 12.5.2 | Test suite 100% pass | ✅ 2379/2379 | Sprint 4 — 2379 pass, 0 fail (fixed 6 regressions from pagination + auth guard changes) |
| 12.5.3 | Load test (100+ concurrent users) | ⬜ Belum | |
| 12.5.4 | Penetration test | ⬜ Belum | |
| 12.5.5 | Backup & restore verified | ✅ Selesai | Sprint 4: backup.sh + restore.sh rewrite + dry-run validation ✓ |
| 12.5.6 | Monitoring & alerting active | 🔶 Parsial | |
| 12.5.7 | Runbook reviewed by ops team | ⬜ Belum | |
| 12.5.8 | Stakeholder sign-off | ⬜ Belum | |
| 12.5.9 | Cutover plan documented | ⬜ Belum | |
| 12.5.10 | Rollback plan tested | ⬜ Belum | |

---

## Prioritas Eksekusi (Recommended Order)

```
Sprint 11-12: Fase 1 (Seed Data) + Fase 2 (Service gaps)
Sprint 13-14: Fase 6 (MikroTik real device) + Fase 7 (Zabbix observer & alerting)
Sprint 15-16: Fase 8 (RADIUS + Hotspot production)
Sprint 17-18: Fase 5 (Frontend completion) + Fase 3 (API polish)
Sprint 19-20: Fase 9 (AI training setelah ada data 7+ hari)
Sprint 21-22: Fase 10 (Security hardening) + Fase 11 (Observability)
Sprint 23-24: Fase 12 (Production deployment + Go-Live)
```

---

## Sprint 8 — Zabbix Polish & Frontend UI Unit Tests (9 Maret 2026)

### Zabbix Observability Hardening
| Item | Detail |
|------|--------|
| Zabbix Clean Dashboard | Eliminasi "TopHosts" PHP warnings, 100% 0 active problems, 0 unsupported items across all 6 production hosts. |
| Container Monitoring Architecture | Migrasi dari Zabbix Agent (passive) ke TCP/HTTP checks initiated from server untuk TimescaleDB, Redis, RabbitMQ. |

### Frontend
| Item | Detail |
|------|--------|
| UI Core Component Hardening | 11 komponen kritikal kini diuji menggunakan Vitest & RTL: `Button`, `Badge`, `Card`, `Input`, `Checkbox`, `Switch`, `Spinner`, `Alert`, `Table`, `Tabs`, `Tooltip`. |

### Test Results
- **Before sprint:** 2,395 backend · 224 frontend
- **After sprint:** 2,395 backend · **250+ frontend** · 0 regressions

---

## Sprint 7 — Backend + Frontend Test Hardening (4 Maret 2026)

### Backend
| Item | Detail |
|------|--------|
| `backup_task` unit tests | `tests/tasks/test_backup_task.py` — 10 tests: path depth verify, happy path (exec+env), nonzero exit, timeout (mock wait_for), script missing, OSError |
| MidtransGateway capability flags | `gateway/midtrans.py`: `supports_cancel = True`, `supports_refund = True` — aligns declared capability with actual implementation |
| Gateway flag tests | `test_gateways.py`: +3 tests (`test_name`, `test_supports_cancel_true`, `test_supports_refund_true`); `test_xendit_gateway.py`: +3 tests (`test_name`, `test_supports_cancel_false`, `test_supports_refund_false`) |

### Frontend
| Item | Detail |
|------|--------|
| `useDrillDown.test.ts` | 34 tests — initial state, drillDown(), goBack(), reset(), canDrillDown(), setTimePreset() (all 7 presets + timestamp bounds), setTimeRange() |
| `useResponsive.test.ts` | 27 tests — BREAKPOINTS ascending order, useMediaQuery mock toggle, all 6 breakpoints via resize, useViewportSize update, portrait/landscape orientation, useResponsiveValue fallback |
| Playwright testDir bug | `playwright.config.ts`: `testDir: './tests/e2e'` → `testDir: '.'` + `testMatch: ['**/e2e/**/*.spec.ts', '**/tests/e2e/**/*.spec.ts']` — now discovers all 5 specs |

### Test Results
- **Before sprint:** 2,379 backend · 163 frontend
- **After sprint:** **2,395 backend (+16)** · **224 frontend (+61)** · 0 regressions

---

## Sprint 6 — Automation & Test Hardening (3 Maret 2026)

### Backend
| Item | Detail |
|------|--------|
| Backup cron | `app/tasks/backup_task.py` — `@broker.task(schedule=[{"cron": "0 2 * * *"}])`, asyncio subprocess → `deployment/scripts/backup.sh`, 30-min timeout, structured log. Registered in worker+scheduler `docker-compose.dev.yml` + `docker-compose.prod.yml` |
| Payment capability flags | `billing/gateway/base.py`: `supports_cancel` + `supports_refund` `@property` (default `False`), subclass override pattern — replaces `NotImplementedError` guessing |
| Startup config log | `main.py` lifespan: `logger.info("startup.config", postgres_host=..., redis_host=..., rabbitmq_host=..., ssl_mode=..., debug=..., rate_limit=..., secret_key_len=...)` — operator visibility without container shell |

### Frontend
| Item | Detail |
|------|--------|
| `secure-utils.test.ts` | 66 tests — `encodeHTML`, `decodeHTML`, `sanitizeInput`, `isValidEmail`, `isValidUsername`, `isSafeUrl`, `sanitizeRedirectUrl`, `checkPasswordStrength`, `checkRateLimit` |
| `cn.test.ts` | 14 tests — empty/single/multi class, falsy filtering, Tailwind conflict resolution (twMerge), array/object inputs, hover: variant merge |

### Test Results
- **Before sprint:** 2,379 backend · 83 frontend (5 files)
- **After sprint:** 2,379 backend · **163 frontend (7 files, +80 tests)** · 0 regressions

---

## Sprint 5 — Full Audit & Observability Hardening (3 Maret 2026)

### Audit Findings Fixed

| Severity | Endpoint | Old Behavior | Fix |
|----------|----------|-------------|-----|
| **Critical** | `POST /flow/control/start` + `stop` | `except Exception` → HTTP 200 `{"status":"error"}`, **zero logging** | Now: `logger.exception()` + **HTTP 503** |
| **High** | `GET /organization/faculties` + `/departments` | `except Exception` → `return []`, zero logging | Now: `logger.exception()` before safe return |
| **High** | `POST /dynamic-nas/adopt` | `except Exception` → `{"status":"error"}`, zero logging | Now: `logger.exception()` before error return |
| **Medium** | `GET /portal/status` | `except Exception` → `authorized=False`, zero logging | Now: `logger.exception()` before safe return |
| **Medium** | `GET /billing/methods` | `except Exception` → `{"data":[]}`, zero logging | Now: `logger.exception()` before safe return |
| **Low** | `POST /monitoring/webhook` | `except Exception` → error dict, zero logging | Now: `logger.exception()` before error return |

**Positive findings:**
- `ws.py:157` bare `except Exception: break` — intentional (dead WebSocket send → exit loop)
- `billing/gateway/base.py` — correct `@abstractmethod` + `NotImplementedError` pattern
- `portal.py /password-reset` — correct OWASP A07 email enumeration prevention (intentional masking)
- `zabbix.py:222` — already had `logger.exception()` pattern ✅
- All 5 reviewed frontend pages (executive, NOC, academic, plans, assets) connect to real APIs ✅
- All domains have test directories ✅
- Billing domain fully implemented (Midtrans + Xendit concrete gateways) ✅

### Infrastructure
| Item | Detail |
|------|--------|
| DB migration | `add_model_metrics_history` was unapplied — applied to `db_cniap` ✅ |
| Frontend service | `organizationApi.ts` created — wraps `GET/POST /organization/faculties` and `/departments` |

### Test Results
- **Before sprint:** 2,379 passed · 0 failed
- **Regressions introduced:** 2 (flow.py HTTP status change — test expected 200, now 503)
- **After sprint:** 2,379 passed · 0 failed (full suite 444s) ✓

---

## Sprint 4 — Production Hardening II (3 Maret 2026)

### API Quality
| Item | Detail |
|------|--------|
| Pagination abstraction | `app/core/pagination.py`: `PageParams` + `paginate()`. Diterapkan ke users, roles, audit, radius_qos. Response: `{items, total, page, size, pages}` |
| Auth guard closure | Scan 407+ endpoint. `GET /ws/stats` ditutup dengan `Depends(get_current_user)`. 0 unguarded non-public endpoint. |

### Infrastructure & Resilience
| Item | Detail |
|------|--------|
| Circuit breaker | `app/core/circuit_breaker.py` — asyncio CLOSED/OPEN/HALF_OPEN. Integrated: ZabbixService, RustProxy |
| Backup/restore rewrite | `deployment/scripts/backup.sh` + `restore.sh` — environment-aware, sha256 checksum, integrity verify, retention |

### Frontend Testing
| Item | Detail |
|------|--------|
| Vitest unit tests | 13 → 83 tests (+70). New: `RealtimeContext.test.ts` (27), `format.test.ts` (17), `sanitize.test.ts` (26) |

### Test Results
- **Before sprint:** 2,379 passed · 0 failed  
- **Regressions introduced:** 6 (pagination response shape change + ws auth guard)  
- **After sprint:** 2,379 passed · 0 failed (all 6 regressions fixed)

---

## Sprint 3 — Production Hardening (3 Maret 2026)

### Critical Security Fixes
| Item | File | Fix |
|------|------|-----|
| MFA bypass gap | `login.py` | `mfa_enabled=True` + `mfa_secret=None` sekarang raise HTTP 500 (deny login) |
| Webhook stub | `integrations/router.py` | Full HMAC-SHA256 + Zabbix/RADIUS dispatch (was silent `pass`) |
| Silent excepts | 7 files | `except SAError: pass` → structured `logger.warning(...)` |
| report_service | `report_service.py` | `NotImplementedError` → `ValueError` (422 bukan 500) |

### Quality Improvements
| Item | Detail |
|------|--------|
| AI endpoint tests | 14 new tests — `tests/domains/ai/routers/test_ai_new_endpoints.py` |
| model_metrics_history | Alembic migration + ORM + training hook per model |
| Daily anomaly digest | `tasks/anomaly_digest.py` — cron 07:00 UTC via Telegram + Email |
| CSP headers | `next.config.ts` — env-aware connect-src, `object-src 'none'`, `worker-src` |
| Rate limiting | 9+ files — AI router ×5, export ×4, auth_admin, webhook integration |
| FlowStats consumer | Verified wired in BackgroundServiceManager (status corrected: was wrongly marked GAP) |
| **Frontend WebSocket** | `RealtimeContext.tsx` + `RealtimeStatusDot` — live status dot in Header, `useRealtimeDashboard/useRealtimeAlerts` hooks, `RealtimeProvider` in ClientRootLayout |
| train_offline.py | New script: offline GPU/high-RAM training + deploy instructions |

### Test Results
- **Before sprint:** 2,365 passed · 0 failed  
- **After sprint:** 2,379 passed · 0 failed (+14 AI endpoint tests)  
- **Migration:** `add_model_metrics_history` applied at head ✓

---

## Dependency Upgrade Log (2 Maret 2026)

### Python Backend (v0.9)
| Package | Old | New | Notes |
|---------|-----|-----|-------|
| fastapi | 0.131.0 | 0.135.1 | Locked |
| sqlalchemy | 2.0.46 | 2.0.47 | Locked |
| sqlmodel | 0.0.31 | 0.0.37 | |
| redis | 7.1.0 | 7.2.1 | Verified compatible with Redis 8.6.1 |
| taskiq-redis | 1.2.1 | 1.2.2 | |
| taskiq-aio-pika | 0.5.0 | 0.6.0 | |
| sentry-sdk | 2.8.0 | 2.53.0 | |
| pydantic-settings | 2.12.0 | 2.13.1 | |
| pyjwt | 2.10.1 | 2.11.0 | |
| alembic | 1.17.2 | 1.18.4 | |
| certifi | 2026.1.4 | 2026.2.25 | Security |
| cryptography | 46.0.3 | 46.0.5 | Security force-patch |
| scipy | 1.16.3 | 1.17.1 | |
| numpy | 2.4.1 | 2.4.2 | |
| polars | 1.37.1 | 1.38.1 | |
| ruff | 0.14.10 | 0.15.4 | |
| black | 25.12.0 | 26.1.0 | |
| + 15 more patches | | | See pyproject.toml |

**Breaking change RESOLVED:** fastapi-limiter 0.2.0 migrated successfully:
- Removed `FastAPILimiter.init(redis)` from `main.py` lifespan
- Refactored `login.py` + `identity_api.py` to use `pyrate_limiter.Limiter(Rate(N, Duration.MINUTE))`
- Added `pyrate-limiter>=4.0.0` as new dependency
- Added `onnxscript>=0.6.0` for PyTorch 2.10 ONNX exporter
- RabbitMQ `taskiq` exchange: recreated as durable (taskiq-aio-pika 0.6.0 requirement)
**Constraint noted:** izulu must stay ==0.50.0 (pinned by taskiq==0.12.1)
**Security:** cryptography force-patched to 46.0.5 after each `uv sync` (uv resolves 46.0.3)

### Frontend (v0.9)
| Package | Old | New |
|---------|-----|-----|
| react | 19.2.3 | 19.2.4 |
| react-dom | 19.2.3 | 19.2.4 |
| tailwindcss | 4.1.18 | 4.2.1 |
| @tailwindcss/postcss | 4.1.18 | 4.2.1 |
| eslint-config-next | 16.1.1 | 16.1.6 |
| @next/bundle-analyzer | 16.1.1 | 16.1.6 |
| @types/react | 19.2.7 | 19.2.14 |
| @types/node | 25.0.9 | 25.3.3 |
| tailwind-merge | 3.4.0 | 3.5.0 |
| + 4 more patches | | |

**Skipped:** eslint 9.39.2 → 10.0.2 (MAJOR breaking, perlu migrasi khusus)

### Docker Memory Limits (dev)
| Container | Old | New | Reason |
|-----------|-----|-----|--------|
| backend | 2048M | 4G | Was at 90% usage |
| frontend | 1536M | 4G | OOM on pnpm install |
| worker | 512M | 1G | Was at 94% usage |
```

---

## Metrik Progress

| Fase | Total Tasks | ✅ Selesai | 🔶 Parsial | ⬜ Belum | Progress |
|------|:-----------:|:----------:|:----------:|:--------:|:--------:|
| 0. Docker | 18 | 14 | 0 | 4 | 78% |
| 1. Database | 7 | 6 | 0 | 1 | 86% |
| 2. Service | 6 | 4 | 2 | 0 | 83% |
| 3. API | 7 | 2 | 4 | 1 | 57% |
| 4. Inter-Service | 34 | 33 | 1 | 0 | 99% |
| 5. Frontend | 10 | 2 | 4 | 4 | 40% |
| 6. Network Devices | 26 | 6 | 3 | 17 | 29% |
| 7. Zabbix | 20 | 10 | 1 | 9 | 53% |
| 8. RADIUS/Hotspot | 24 | 12 | 4 | 8 | 58% |
| 9. AI/ML | 25 | 8 | 8 | 9 | 48% |
| 10. Security | 24 | 19 | 2 | 3 | 83% |
| 11. Observability | 20 | 11 | 2 | 7 | 60% |
| 12. Production | 38 | 12 | 4 | 22 | 37% |
| **TOTAL** | **259** | **139** | **33** | **87** | **60%** |

---

## Legend

| Simbol | Arti |
|--------|------|
| ✅ | Selesai dan terverifikasi |
| 🔶 | Implementasi parsial — kode ada tapi belum complete/tested |
| ⬜ | Belum dimulai |
| 🔴 | Blocked — ada dependency yang harus diselesaikan dulu |

---

> **Catatan:** Dokumen ini adalah living document. Update status setiap selesai sprint.
> Setiap perubahan status harus disertai tanggal dan referensi sprint.
