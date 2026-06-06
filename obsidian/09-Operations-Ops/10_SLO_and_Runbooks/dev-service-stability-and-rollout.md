# CNIAP DEV Service Stability and Rollout Runbook

<!--
[2026-06-06] Codex
CHANGE  : Document the current DEV stabilization baseline, contract rules, hourly flow optimization, and phased SNMP interface rollout.
REASON  : The optimization wave needs a single operator-facing reference for service ownership, failure signals, rollback, and validation.
IMPACT  : DEV operations only; no schema or API change.
REF     : docs/architecture/inter_service_contracts.md, deployment/docker-compose.dev.yml, backend/alembic/versions/2026_06_06_0900-add_flow_stats_hourly_aggregate.py
-->

## Purpose

This runbook defines the current DEV stability baseline for the CNIAP stack and the rollout rules for the next optimization wave.
It is the operator reference for service ownership, runtime controls, failure signals, and rollback.

## Service Ownership

| Service | Role | Primary responsibility | Do not use it for |
| --- | --- | --- | --- |
| `db` / `pgbouncer` | Persistence layer | Canonical PostgreSQL/TimescaleDB writes and read-path pooling | Device control or browser-facing logic |
| `redis` | Short-lived canonical state | Hot runtime state, freshness, cached snapshots, task lookup | Long-term analytics storage |
| `rabbitmq` | Durable command/event broker | Cross-service commands and selected events | Frontend fan-out or telemetry history |
| `nats` | High-rate telemetry fan-out | Telemetry/security/topology subjects | Auth or persistent storage |
| `zabbix-*` | Observer compatibility | Legacy observer bridge and alert visibility | Source of truth for live NAS telemetry |
| `radius` | AAA boundary | Authentication, authorization, accounting boundary | UI state or telemetry write hot path |
| `rust_engine` | Telemetry data plane | SNMP, NetFlow/IPFIX, DNS telemetry, predictions, anomaly signals | RBAC, UI ownership, or direct browser access |
| `go_engine` | Execution/control plane | CoA/POD, topology crawl, selected control actions | Primary telemetry storage |
| `backend` | Control gateway | Auth, RBAC, normalized read models, API proxying | Raw telemetry ingestion |
| `frontend` | Operator surface | Browser UI consuming backend read models only | Direct calls to Rust/Go/Redis/RabbitMQ/NATS |
| `taskiq_worker` / `taskiq_scheduler` | Background jobs | Async maintenance, periodic jobs, reporting | Telemetry hot path |
| `keycloak` | Identity provider | Authentication and token issuance | Runtime telemetry or DB writes |

## Current Runtime Controls

| Control | Current DEV value | Purpose |
| --- | --- | --- |
| `TOKIO_WORKER_THREADS` | `4` | Give Rust enough scheduler headroom under DEV CPU pressure |
| Rust CPU quota | `2.0` | Keep UDP collectors, SQLx, and HTTP futures responsive |
| `SNMP_POLLER_ENABLED` | `true` | Active telemetry poller gate |
| `SNMP_INTERFACE_POLLER_ENABLED` | `true` | Per-interface telemetry rollout gate |
| `SNMP_REQUEST_TIMEOUT_MS` | `5000` | Avoid false timeout noise on slower SNMP devices |
| `SNMP_REQUEST_RETRIES` | `1` | Keep retry loops bounded |
| `SNMP_MAX_CONCURRENT_TARGETS` | `2` | Constrain burst pressure during rollout |
| `SNMP_INTERFACE_OIDS_PER_REQUEST` | `16` | Keep interface PDU size smaller so slower NAS targets are less likely to hit timeout noise |
| `SNMP_HEARTBEAT_OIDS_PER_REQUEST` | `4` | Split heartbeat polls into smaller requests so slow NAS targets are less likely to timeout on one oversized UDP packet |
| `PING_INTERVAL_SECS` | `120` | Keep ICMP polling conservative |
| `PING_MAX_CONCURRENT_TARGETS` | `2` | Keep latency writer pressure low |
| `SECRET_KEY_FILE` support | enabled | Allow file-backed secrets without logging secret values |

## Flow Optimization Rule

- `GET /api/v1/predictions` must prefer the internal `flow_stats_hourly` continuous aggregate for the full hourly buckets.
- The leading partial bucket must still be sourced from raw `flow_stats_5min` so the 24h result remains exact.
- If the aggregate is missing, the reader may fall back to `flow_stats_5min` so DEV still boots safely.
- The hourly aggregate is internal only; it does not change the public API shape.
- Any further DB tuning must go through migration files, not ad hoc SQL at runtime.

## SNMP Interface Rollout Rule

- Activate `nas_interface_monitoring` only for one NAS first.
- Verify the NAS has a real interface target and that Rust logs remain clean for at least one soak window.
- Add the next NAS only after the first one is stable.
- The Rust interface-target cache refreshes within about 120 seconds, so new rows should appear without a restart once the cache TTL expires.
- Interface pollers currently batch up to 16 OIDs per request to keep slower devices from timing out on large PDUs.
- Roll back by disabling the poller flag or reducing concurrency, not by changing code.

## Log Classification

### Fail immediately
- `fatal`, `critical`, `panic`, `exception`
- OOM or container exit
- `unhealthy` service state
- DB/TLS handshake or certificate failure
- repeated broker disconnects
- migration failure
- restart loop

### Warning only unless repeated
- `warn`
- timeout once or twice during bootstrap
- retry messages that stop on their own
- parser drop or queue drop that does not persist

### Info
- expected startup warnings for disabled paths
- dependency warm-up messages
- one-time bootstrap notices

## Validation Commands

```bash
docker compose -f deployment/docker-compose.dev.yml config -q
docker compose -f deployment/docker-compose.dev.yml ps
docker stats --no-stream
curl -fsS http://127.0.0.1:8000/health
curl -fsS http://127.0.0.1:8000/metrics
curl -fsS http://127.0.0.1:3000/
```

For Rust internal checks, use the same `X-API-Key` secret that the backend already injects into engine requests.

## Rollback Matrix

| Change | Safe rollback |
| --- | --- |
| Rust scheduler/CPU tuning | Revert compose env and recreate only `rust_engine` |
| SNMP interface rollout | Set `SNMP_INTERFACE_POLLER_ENABLED=false` |
| SNMP poller pressure | Set `SNMP_POLLER_ENABLED=false` or reduce concurrency |
| Hourly flow aggregate | Downgrade the Alembic migration and fall back to raw `flow_stats_5min` |
| Docs only | Revert the doc file |

## References

- `docs/architecture/inter_service_contracts.md`
- `docs/operations/NAS_RUST_TELEMETRY_CUTOVER.md`
- `obsidian/08-Database-Infra/03_Timescale_Flow_Stats_DEV_Cleanup_Runbook.md`
- `backend/alembic/versions/2026_06_06_0900-add_flow_stats_hourly_aggregate.py`
