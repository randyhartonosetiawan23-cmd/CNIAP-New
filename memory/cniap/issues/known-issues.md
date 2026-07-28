# Known Issues & Blockers ? CNIAP Enterprise

> **Source**: Server investigation ? **Updated**: 2026-07-29

---

## ?? Critical Issues

### 1. ~~`device_status.last_seen` Stale (20 Days)~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Affected NAS** | 84, 156, 157, 159 |
| **Last Seen** | 2026-07-07 (20 days ago) |
| **Root Cause** | Two independent health systems: Rust pinger (Redis only) + Python TaskIQ (subprocess ping ? DB). Neither updated `last_seen`. Zabbix sync was the only writer. |
| **Fix Applied** | 2026-07-28: (1) Rust pinger `pinger.rs` now writes `last_seen=NOW()` in device_status upsert. (2) `nas_health_check_task` now sets `status_row.last_seen = now_utc` when device is online. |
| **Files Changed** | `rust_engine/src/services/pinger.rs:238-244`, `backend/app/tasks/maintenance_tasks.py:468-473` |
| **Validation** | Rebuild Rust container + wait 2 cycles (4 min) for DB to refresh |

**Sub-agent deep trace** (`integration-review-deepseek`):
| Pipeline Break | Location | Status |
|---|---|---|
| Rust pinger missing `last_seen` in DB write | `pinger.rs:231-244` | ? Fixed |
| `nas_health_check_task` reads but never writes `last_seen` | `maintenance_tasks.py:444-455` | ? Fixed |
| `monitoring_service.update_device_status` has zero production callers | `monitoring_service.py:345` | ?? Still unused |
| `nas_status_consumer` subscribes to `nas.status_changed.v1` (producer exists in Rust pinger) | `nas_status_consumer.py:30` | ? Working |

---

### 2. Host Node.js Version Too Old
| Detail | Value |
|--------|-------|
| **Current** | Node 18.19.1 |
| **Required** | Node 20.19+ (Vite 8, Vitest) |
| **Impact** | `vite build` fails, `vitest run` fails, ESLint fails |
| **Workaround** | All frontend validation must run in CI/server container |
| **Fix** | `nvm install 20.20.0 && nvm use 20.20.0` |

---

## ?? Medium Issues

### 3. DB SSL Required in Tests
| Detail | Value |
|--------|-------|
| **Error** | `asyncpg.exceptions.ProtocolViolationError: SSL required` |
| **Affected** | 2 DB-dependent tests consistently fail |
| **Tests** | Any test hitting TimescaleDB |
| **Cause** | Test DB requires SSL, test config doesn't provide it |
| **Workaround** | Tests marked `@pytest.mark.skipif` or run in container |

---

### 4. Git Push - No Upstream Credentials
| Detail | Value |
|--------|-------|
| **Branch** | `feat/vite-migration` |
| **Remote** | None configured (no GitHub creds) |
| **Impact** | Cannot push from local to GitHub |
| **Workaround** | Push directly to server via SSH if SSH key configured, or server pulls |
| **Current** | Local commits exist, server is authoritative |

---

### 5. Playwright E2E Tests Broken Locally
| Detail | Value |
|--------|-------|
| **Error** | `NEXT_DIST_DIR` residue from Next.js migration |
| **Impact** | Local Playwright runner fails |
| **CI Status** | Playwright NOT run in CI |
| **Workaround** | Manual testing only |

---

## ?? Security Findings (Sub-Agent: `security-reviewer`)

### 8. CRITICAL: Rust Engine Direct DB Bypass
| Detail | Value |
|--------|-------|
| **Severity** | CRITICAL |
| **Issue** | Rust engine writes to 6+ DB tables (`device_status`, `radacct`, `nas_interface_telemetry`, `traffic_netflow_logs`, `device_fingerprints`, `traffic_dns_logs`) directly, bypassing Backend API, RBAC, audit logging |
| **Tables** | `pinger.rs:238`, `batch_writer.rs:52-84`, `snmp/mod.rs:922`, `netflow/service.rs:617`, `syslog/service.rs:298` |
| **Impact** | No API-level validation, no RBAC enforcement, no structlog audit trail, no rate limiting, no idempotency keys |
| **Fix** | Medium-term: Route through NATS ? Backend consumer ? ORM. Short-term: Create restricted PostgreSQL role for Rust with INSERT-only permissions |

### 9. ~~HIGH: Hardcoded DB Credentials in Rust Source~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | HIGH |
| **File** | `rust_engine/src/config.rs:162-168` |
| **Issue** | `unwrap_or_else(\|_\| "campus_nms".to_string())` for POSTGRES_USER/PASSWORD/DB |
| **Impact** | Any deployment missing env vars silently uses `campus_nms:campus_nms` |
| **Fix Applied** | 2026-07-28: POSTGRES_PASSWORD, RABBITMQ_USER, RABBITMQ_PASS all use `expect()` (fail closed) |
| **Commit** | `d6cee46c` on `feat/vite-migration` |

### 10. ~~HIGH: Dual-Writer Race on RADIUS Redis Key~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | HIGH |
| **Issue** | Both Rust (`receiver.rs:113-141`) and Backend (`radius_accounting_consumer.py:221`) write to `cniap:nas:{id}:radius` |
| **Impact** | Lost updates on `active_sessions` count, stale TTL confusion |
| **Fix Applied** | 2026-07-28: Removed `cache_client` from Rust `AccountingState`. Backend is sole Redis projection writer. Rust only publishes accounting events to RabbitMQ. |
| **Commit** | `d6cee46c` on `feat/vite-migration` |

### 11. ~~MEDIUM: Duplicate ICMP Ping Traffic~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | MEDIUM |
| **Issue** | Rust pinger + Python TaskIQ both ping same NAS devices every 2 min |
| **Impact** | 600+ redundant ICMP packets per cycle on 300+ NAS network |
| **Fix Applied** | 2026-07-28: `LEGACY_NAS_PING_ENABLED=False` by default. APScheduler NAS health job only registered when flag enabled. Rust pinger is sole ICMP source. |
| **Commit** | `d6cee46c` on `feat/vite-migration` |

---

## ?? Security Findings (Sub-Agent: `security-reviewer` ? 2026-07-28)

### 12. ~~HIGH: CORS Wildcard on Empty BACKEND_CORS_ORIGINS~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | HIGH |
| **File** | `backend/app/main.py:486`, `backend/app/core/config.py:95,1114` |
| **Issue** | `BACKEND_CORS_ORIGINS` defaults to `[]` (empty). `[] or ["*"]` evaluates to `["*"]`. Production validator only rejects explicit `"*"`, not empty list. |
| **Fix Applied** | 2026-07-28: CORS now uses `settings.resolved_cors_origins` property with bounded fallback (localhost only in dev, fails in prod). |
| **Commit** | `d6cee46c` on `feat/vite-migration` |

### 13. ~~HIGH: WebSocket Auth ? Token in URL + No verify_type + No Session Check~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | HIGH |
| **File** | `backend/app/api/v1/endpoints/ws.py:28-53,56-61` |
| **Issue** | (a) JWT in URL query string ? logged in proxy access logs. (b) `decode_token()` without `verify_type="access"` ? accepts refresh tokens (7-day expiry). (c) No AdminSession lookup, no jti verification, no token version check. |
| **Fix Applied** | 2026-07-28: (a) Legacy JWT query fallback gated behind `WS_ALLOW_LEGACY_QUERY_TOKEN=False`. (b) `decode_token()` now requires `verify_type="access"`. (c) Frontend removed JWT URL fallback, requires ticket. |
| **Commit** | `d6cee46c` on `feat/vite-migration` |

### 14. ~~MEDIUM: Empty RabbitMQ Password Default~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | MEDIUM |
| **File** | `backend/app/core/config.py:324-325` |
| **Issue** | `RABBITMQ_PASS: SecretStr = SecretStr("")` ? empty default. Production validator catches it, but non-prod environments start with weak creds. |
| **Fix Applied** | 2026-07-28: `RABBITMQ_USER: str` and `RABBITMQ_PASS: SecretStr` now required (no empty defaults). Rust `config.rs` also uses `expect()` for fail-closed. |
| **Commit** | `d6cee46c` on `feat/vite-migration` |

---

## ?? Database Findings (Sub-Agent: `database-reviewer` ? 2026-07-28)

### 15. ~~CRITICAL: RadAcct.acctstarttime Type Annotation Mismatch~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | CRITICAL |
| **File** | `backend/app/domains/radius/models/radius_models.py:643-646` |
| **Issue** | `acctstarttime: datetime \| None` contradicts `nullable=False` in DB. Python allows None, DB rejects it. |
| **Fix Applied** | 2026-07-28: Changed type to `datetime` (non-nullable). |
| **Commit** | `d6cee46c` on `feat/vite-migration` |

### 16. ~~HIGH: Health Check Overwrites `updated_at`, Conflating Sources~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | HIGH |
| **File** | `backend/app/tasks/maintenance_tasks.py:467-469` |
| **Issue** | Health check writes `updated_at = now_utc`, same field Rust pinger writes. Downstream cannot distinguish "last Rust pinger write" from "last Python fallback write". |
| **Fix Applied** | 2026-07-28: Health check no longer overwrites `updated_at`. Rust pinger is authoritative for device_status. |
| **Commit** | `5d8672cd` + `d6cee46c` on `feat/vite-migration` |

### 17. ~~HIGH: Pinger Uses f32 for DOUBLE PRECISION Column~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | HIGH |
| **File** | `rust_engine/src/services/pinger.rs:243` |
| **Issue** | `.bind(latency_ms.map(\|value\| value as f32))` ? f32 loses precision vs f64 DOUBLE PRECISION column |
| **Fix Applied** | 2026-07-28: Changed to `f64` matching DOUBLE PRECISION. |
| **Commit** | `5d8672cd` on `feat/vite-migration` |

---

## ?? Documentation Findings (Sub-Agent: `paper-review-deepseek` ? 2026-07-28)

### 18. Architecture Documentation Score: 68/100
| Detail | Value |
|--------|-------|
| **Issue** | README claims ~55 files across 12 directories; only 18 actually exist. ~20 files are aspirational, not created. |
| **Schema Contradictions** | `device_status` table defined differently in `schema.md` vs `key-tables.md` (PK type, status column, extra columns) |
| **Domain Count** | Three different numbers: README says 17, domain-map.md says 19, directory listing shows 16 |
| **SNMP Traps** | `triad-l7.md` diagram shows under Rust Engine, but port 1162 is Go Engine |
| **Fix** | Reconcile schema.md and key-tables.md; pick single domain count; fix SNMP ownership in diagram |
| **Status** | ?? Open ? documentation-only, no runtime impact |

---

## ?? Rust Quality Gates ? 2026-07-28

### 21. ~~Rust Clippy Warnings (8 pre-existing)~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | MEDIUM |
| **Files** | `aggregator/mod.rs`, `anomaly.rs`, `api.rs`, `ipfix/mod.rs`, `security/base.rs`, `services/netflow/service.rs`, `services/pinger.rs`, `snmp/mod.rs` |
| **Fix Applied** | 2026-07-28: All 8 clippy warnings fixed. `cargo clippy -- -D warnings` clean. `cargo fmt` applied across 23 files. |
| **Commit** | `4d1bc5c2` on `feat/vite-migration` |
| **Validation** | 386/386 tests pass, clippy clean, fmt clean, container rebuilt + stability verified |

### 22. ~~Migration Repair for device_status Telemetry Columns~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | LOW |
| **File** | `backend/alembic/versions/2026_07_28_0100-repair_device_status_telemetry_columns.py` |
| **Fix Applied** | 2026-07-28: Additive `ADD COLUMN IF NOT EXISTS` for `latency_ms`, `packet_loss`, `availability_pct`, `traffic_in_bps`, `traffic_out_bps`. Non-destructive (downgrade is no-op). |
| **Commit** | `d6cee46c` on `feat/vite-migration` |

---

## ?? Infrastructure Optimizations (2026-07-29)

### 23. ~~DB max_connections 400 (only 24 used)~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | MEDIUM |
| **Issue** | PostgreSQL `max_connections=400` via docker-compose `-N 400`. Only 11-12 connections typically used. Wastes ~300 MB shared memory. |
| **Fix Applied** | Changed `-N 400` ? `-N 100` in `deployment/docker-compose.dev.yml`. Force-recreated DB container. |
| **Impact** | DB memory dropped from 60.89% (1.2 GB) ? 2.52% (103 MiB) |
| **Commit** | `f265623a` on `feat/vite-migration` |
| **Validation** | `SHOW max_connections` = 100, all 18 containers healthy, backend HTTP 200 |

### 24. ~~anomaly_events 2.4M rows, no retention~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | MEDIUM |
| **Issue** | `anomaly_events` table 2.8 GB, 2.4M rows, no retention policy. Not a hypertable. pg_cron not available. |
| **Fix Applied** | (1) Created `cleanup_old_anomaly_events()` PL/pgSQL function (90-day retention). (2) Added APScheduler job `cleanup_anomaly_events` (daily 02:30 UTC) in `scheduler_service.py`. |
| **Impact** | Automated cleanup prevents unbounded table growth |
| **Commit** | `f265623a` on `feat/vite-migration` |
| **Validation** | Function created, scheduler job registered + implemented, 39/39 tests pass |

### 25. ~~Redis orphan brace-key~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | LOW |
| **Issue** | `cniap:nas:{84}:radius` (TTL -1, stale from old Rust dual-writer) |
| **Fix Applied** | Deleted via `redis-cli DEL` |
| **Validation** | `KEYS "cniap:nas:{*"` returns `(empty array)` |

---

## ?? Open Infrastructure Issues

### 26. Redis Keyspace Miss Ratio 54.4%
| Detail | Value |
|--------|-------|
| **Severity** | MEDIUM |
| **Metric** | 2.6M misses vs 2.2M hits (54.4% miss ratio) |
| **Likely Cause** | Large taskiq key count (2817 keys, 93.7% of total). Backend cache layer may be looking up keys that don't exist (e.g. NAS IPs not in cache). |
| **Impact** | Increased Redis latency for misses vs hits. Currently only 4.41 MB / 2 GB RAM. |
| **Fix Plan** | Investigate `KEYS *` patterns, check if `cache.get()` MISS rate is acceptable for taskiq task lookups |

### 27. Redis Fragmentation Ratio 2.74
| Detail | Value |
|--------|-------|
| **Severity** | LOW |
| **Metric** | `mem_fragmentation_ratio: 2.74` |
| **Likely Cause** | Many small keys with varying TTLs (ICMP 293s, SNMP 762s, radius no-TTL). Redis allocator fragmentation. |
| **Impact** | Memory overhead only (4.41 MB actual / ~1.6 MB RSS). Negligible. |

### 28. Architecture-Level: Rust Engine Direct DB Bypass
| Detail | Value |
|--------|-------|
| **Severity** | CRITICAL (carried from #8) |
| **Issue** | Rust engine writes to 6+ DB tables directly, bypassing Backend API/RBAC/audit |
| **Status** | Open ? requires architectural redesign (NATS ? Backend consumer) |
| **Risk** | No API-level validation, no RBAC enforcement, no audit trail |

---

## ?? Low Priority / Tracking

### 19. ~~Frontend Zero-Warning Blocker: `useWebSocket` Hook Dependency~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | MEDIUM |
| **File** | `frontend/src/hooks/useWebSocket.ts:242` |
| **Fix Applied** | 2026-07-28: Added `requestTicket` to `connect` useCallback deps array. `requestTicket` is defined with empty deps `[]`, so adding it causes no re-renders. |
| **Commit** | `92261acb` on `feat/vite-migration` |
| **Validation** | ESLint clean in isolated Node 24 Docker container: zero errors |

### 20. ~~Rust Zero-Warning Blocker~~ ? FIXED
| Detail | Value |
|--------|-------|
| **Severity** | MEDIUM |
| **Fix Applied** | 2026-07-28: (1) `main.rs`: removed unused `use serde_json::json` (used fully-qualified). (2) `rabbitmq.rs`: `#[allow(dead_code)]` on `create_rustls_config` and `close` (reserved for future RabbitMQ TLS). (3) `tls.rs`: `#[allow(dead_code)]` on `load_certs` and `load_private_key`. (4) `metrics.rs`: `#[allow(dead_code)]` on `ENV_TEST_MUTEX` and `TEST_LOCK`. |
| **Commit** | `54726106` on `feat/vite-migration` |
| **Validation** | `cargo test` ? 0 warnings, 5/5 tests pass |

### 6. NasDetailModal Network Tab Coupled
| Detail | Value |
|--------|-------|
| **File** | `frontend/src/components/features/radius/nas/NasDetailModal.tsx` |
| **Lines** | ~147 lines of inline network logic |
| **Issue** | Deeply coupled to parent state, hard to extract |
| **Plan** | Extract after other tabs stable |

### 7. Missing SSH Key in Local .opencode
| Detail | Value |
|--------|-------|
| **Expected** | `D:\PKL\My Lifesaver\.opencode\ssh\id_ed25519` |
| **Actual** | Not present |
| **Impact** | Must use system SSH (works) |
| **Fix** | Copy key or generate new |

---

## ?? Issue Tracking Format

```markdown
### ISSUE-XXX: Short Title
| Field | Value |
|-------|-------|
| Severity | Critical/High/Medium/Low |
| Component | backend/rust/go/frontend/infra |
| File | path/to/file.py:line |
| Root Cause | One sentence |
| Evidence | Query/log output |
| Fix Plan | Steps |
| Blocker | What's preventing fix |
```

---

## ?? Related Files

| Issue | Related Files |
|-------|---------------|
| Stale device_status | `backend/app/domains/observability/services/nas_outage_service.py:881` |
| Node version | `frontend/package.json` (engines), `Dockerfile` |
| DB SSL tests | `backend/tests/conftest.py`, `backend/app/core/db.py` |
| Git push | `git remote -v`, `.git/config` |
| Playwright | `frontend/playwright.config.ts`, `frontend/e2e/` |

---

*Part of CNIAP Memory System*

