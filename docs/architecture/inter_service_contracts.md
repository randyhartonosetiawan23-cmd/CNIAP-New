# Inter-Service Contracts

<!--
DATE   : 2026-05-22
CHANGE : Added a canonical inter-service contract reference covering HTTP, WebSocket, RabbitMQ, NATS, Redis, DB, and external bridges.
REASON : The project now runs parallel active paths across Rust, Go, Backend, RabbitMQ, and NATS, while older documents still describe superseded boundaries.
IMPACT : Architecture documentation, debugging, integration reviews, and future implementation work.
REF    : README.md, backend/app/common/schemas/messages_schema.py, backend/app/core/messaging.py, backend/app/core/websocket.py, backend/app/core/background_services.py, rust_engine/src/queue/rabbitmq.rs, rust_engine/src/queue/nats.rs, go_engine/cmd/main.go

DATE   : 2026-09-21
CHANGE : Corrected the NAS secret lookup contract to document header-only authentication.
REASON : Runtime and ADR-0004 reject query-string credentials, while stale text still described dual acceptance.
IMPACT : FreeRADIUS-to-Backend security contract documentation.
REF    : NAS-LOOKUP-HEADER-AUTH-2026-09-21
-->

## Purpose

This document is the canonical runtime reference for service-to-service contracts in CNIAP. It describes who owns each boundary, which transports are active, how messages are authenticated, and which contracts are active, legacy, or planned.

### Current runtime precedence

1. Runtime wiring in `deployment/docker-compose*.yml`, engine entrypoints, and background service startup.
2. Typed schemas and envelopes in Python, Rust, and Go.
3. This document.
4. Historical architecture notes and superseded blueprints for context only.

### Status labels

| Label | Meaning |
| --- | --- |
| `active` | Wired in current runtime and should be treated as a supported contract. |
| `legacy` | Still present in code or schema, but no longer the preferred or complete runtime path. Remove it instead of extending it when a full migration has already completed. |
| `planned` | Declared or partially scaffolded, but not fully wired end-to-end in current runtime. |

<!--
[DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
CHANGE  : Document the selected-NAS historical flow trend read contract.
REASON  : NAS drilldowns must read Rust-owned flow telemetry without scanning the raw flow hypertable or silently changing generic accounting charts.
IMPACT  : FastAPI radius trends, TimescaleDB flow projections, Rust flow direction semantics, and NAS frontend charts.
REF     : NAS-FLOW-TREND-SOURCE-2026-08-29
-->

<!--
[DATE: 2026-08-30] [randyhartonosetiawan23@mhs.politala.ac.id]
CHANGE : Document IPFIX forwarding and exporter-based NAS attribution alongside the selected-NAS flow contract.
REASON : UDP/4739 records must reach the existing Rust aggregation path with stable device identity before historical flow reads can be populated.
IMPACT : Rust IPFIX/sFlow collectors, TimescaleDB flow aggregates, and FastAPI NAS trend reads.
REF    : CNIAP-IPFIX-FLOW-FIX-2026-08-30
-->

## Contract Discipline

<!--
[2026-05-31] Codex
CHANGE  : Added contract discipline rules for ownership, compatibility, and polling cadence.
REASON  : Stable modern contracts need explicit evolution rules so frontend, backend, Rust, Go, and observer paths do not drift back into mixed ownership.
IMPACT  : Documentation only; clarifies canonical ownership and deprecation expectations before broader contract cleanup.
REF     : backend/app/api/v1/endpoints/nas_interface_api.py, backend/app/domains/radius/router.py
-->

Rules:
- One owner per data class: Rust owns live telemetry and channel freshness, Backend owns normalized read models and authorization, Go owns execution-side control actions, and Zabbix remains an observer compatibility path rather than the source of truth for live NAS telemetry.
- Browser traffic stays backend-only: frontend consumes typed backend models and must not call Rust, Go, Redis, RabbitMQ, or NATS directly.
- Contract evolution is additive first: introduce new fields or envelopes before removing legacy ones, mark fallback paths explicitly, and deprecate mixed ownership rather than silently replacing it.
- Polling cadence must match the data class: live telemetry uses short cadences, historical analytics use coarse cadences, and inventory discovery runs on change or slow schedules.
- Cross-service writes must stay explicit: services may cache or mirror another plane's state for read performance, but they must not overwrite the canonical owner without a documented contract.

## Role Allocation

| Component | Primary role | Owns | Must not own | Main contract surfaces |
| --- | --- | --- | --- | --- |
| Frontend | Operator surface | UI state, user interactions, room subscriptions, NAS drilldown views | Direct engine access, queue access, DB access | Backend REST, backend WebSocket |
| Backend | Control plane and gateway | Auth, RBAC, typed read models, policy orchestration, queue publishing, consumer startup | High-rate telemetry collection, direct device control loops | REST, WebSocket, RabbitMQ, NATS subscription, Rust/Go internal HTTP |
| Rust Engine | Telemetry data plane | SNMP polling and traps, NetFlow/IPFIX/sFlow ingestion, DNS telemetry, real-time anomaly detection, Holt-Winters forecasting, telemetry fan-out, telemetry persistence, telemetry health counters | User auth, RBAC, UI ownership, session control decisions | UDP collectors, internal HTTP, RabbitMQ publish/consume, NATS publish, TimescaleDB, Redis |
| Go Engine | Execution and control plane | CoA/POD, XDP actions, topology crawl, Zabbix observer integration, selected NATS publishing | Primary telemetry storage, frontend read models | RabbitMQ consume/publish, NATS publish, internal HTTP health, device protocols |
| TaskIQ Worker and Scheduler | Background execution | Python async jobs, periodic maintenance, reporting, sync jobs | Telemetry hot path, device control loops | RabbitMQ broker, Redis result backend |
| RabbitMQ | Command and event broker | Durable cross-service commands and selected events | Frontend fan-out, long-term storage | `cniap.direct`, service queues |
| NATS | High-rate telemetry and security event fan-out | Lightweight telemetry/security/topology subjects | Auth, persistence, user-facing API contracts | Subjects under `telemetry.*` and selected `go.*` |
| Redis | Cache and short-lived state | API cache, rate limit state, task result lookup, selected engine state | Canonical long-term analytics storage | DB0/DB1 and engine-specific logical DB usage |
| TimescaleDB / Postgres | Canonical persistence | RADIUS accounting, flow aggregates, telemetry history, read-path joins | Device control loops, raw UDP collection | SQL, ORM, engine writers |
| FreeRADIUS | AAA boundary | Authentication, authorization, accounting emission, NAS lookup bridge consumption | Application UI, telemetry analytics, WebSocket fan-out | UDP RADIUS, internal REST bridges |
| Zabbix | Observer and alert compatibility layer | Host observer state, problem polling, alert bridge | Primary telemetry ownership | JSON-RPC, trapper push |
| DNS resolver | Upstream DNS service | Client resolution path and resolver behavior | Telemetry analytics and NAS state ownership | DNS transport, not application messaging |

## Runtime Contract Map

| Source | Target | Transport | Purpose | Status |
| --- | --- | --- | --- | --- |
| Frontend | Backend | HTTPS REST | Operator API, typed NAS and analytics reads | `active` |
| Frontend | Backend | WebSocket | Real-time dashboard, monitoring, alerts, topology | `active` |
| Backend | Rust Engine | Internal HTTP with `X-API-Key` | Telemetry proxy, cache stats, collector status, interface discovery | `active` |
| Backend | Go Engine | Internal HTTP with `X-API-Key` | Health and infrastructure visibility | `active` |
| Backend | Go Engine | RabbitMQ | CoA/POD, XDP, Zabbix sync, topology crawl | `active` |
| Backend | Rust Engine | RabbitMQ | Flow control, policy update | `active` |
| Rust Engine | Backend | RabbitMQ | Flow stats, telemetry updates, anomaly events | `active` |
| Rust Engine | Backend | NATS | NAS telemetry, security, selected telemetry fan-out | `active` |
| Go Engine | Backend | NATS | Threat and topology fan-out, selected metrics | `active` |
| FreeRADIUS | Rust Engine | Internal HTTP | RADIUS accounting relay | `active` |
| FreeRADIUS | Backend | Internal HTTP | NAS secret lookup and admin accounting bridge | `active` |
| Backend | Zabbix | HTTPS JSON-RPC | Observer sync and problem queries | `active` |
| Rust Engine | Zabbix | Zabbix Trapper | Metric push during SNMP polling | `active` |

## HTTP and WebSocket Contracts

### Active HTTP contracts

| Source | Target | Auth | Contract | Notes |
| --- | --- | --- | --- | --- |
| Frontend | Backend | JWT / session | `/api/v1/*` | Backend is the only browser-facing API surface. |
| Frontend | Backend | JWT / session | `/api/v1/radius/stats/network/trends` | Selected-NAS reads prefer the indexed Rust flow projection; generic and unavailable-flow reads retain the accounting fallback. |
| Frontend | Backend | JWT token query param | `/ws?token=<jwt>&rooms=...` | Room-based fan-out for `dashboard`, `monitoring`, `alerts`, `topology`, and `global`. |
| Backend | Rust Engine | `X-API-Key` | `GET /health`, `GET /api/v1/collectors/status`, `GET /api/v1/cache/stats`, `GET /api/v1/flows`, `GET /api/v1/predictions`, `GET /api/v1/anomalies/recent`, `POST /api/v1/snmp/nas/{nas_id}/interfaces/discover` | Access is mediated by the backend proxy layer, not the browser. `GET /api/v1/predictions` prefers the internal `flow_stats_hourly` aggregate for full hourly buckets and uses raw `flow_stats_5min` only for the leading partial bucket so the 24h result stays exact; it still falls back to `flow_stats_5min` during bootstrap if the aggregate is absent. Rust SNMP interface polling also uses a bounded in-memory cache for `nas_interface_monitoring` rows, so DEV rollout additions are observed automatically without a service restart once the cache TTL expires. NAS port stats are served from Redis live hashes first (`cniap:nas:{nas_id}:interfaces`) and fall back to TimescaleDB only when a live sample is missing. |
| Backend | Go Engine | `X-API-Key` | `GET /health` and infrastructure checks | Current synchronous use is operational visibility, not the primary command plane. |
| FreeRADIUS | Rust Engine | Internal network boundary | `POST /api/v1/radius/accounting` | Accepts raw JSON bytes because `rlm_rest` does not reliably send a strict content type. |
| FreeRADIUS | Backend | `X-RADIUS-Lookup-Token: <RADIUS_SECRET>` header only. Query-string credentials are rejected with `403`. | `GET /api/v1/radius/nas-lookup` | Returns the NAS shared secret as plain text for internal NAS lookup only. The header prevents credentials from entering URLs, access logs, proxies, and traces. |
| FreeRADIUS | Backend | Internal trusted call | `POST /api/v1/radius/admin-accounting` | Inserts or updates admin-device accounting into `radacct`. |
| Backend | Zabbix | Zabbix credentials or token | JSON-RPC over HTTP(S) | Observer path only. |

### Selected-NAS historical flow trends

The NAS detail chart sends the selected NAS primary address as `nas_ip` to
`/api/v1/radius/stats/network/trends`. The backend resolves that address to the
stable `Nas.id` and reads `flow_stats_nas_hourly`, a TimescaleDB continuous
aggregate grouped by `(device_id, hour_bucket)`. The projection stores the Rust
direction contract:

- `upload_bytes`: private source to public destination, plus ambiguous traffic;
- `download_bytes`: public source to private destination;
- `total_bytes`, `total_packets`, and `total_flows`: aggregate counters;
- `sessions`: `0` for flow-derived rows because flow records have no RADIUS
  session identity.

For sFlow input, Rust resolves `Nas.id` from the sFlow agent address first and
the UDP peer address second through `NasIpCache`. Unmapped packets remain
explicitly unattributed (`device_id=0`) and cannot appear in a selected-NAS
trend until the exporter identity mapping is corrected.

For IPv4 IPFIX input on UDP/4739, Rust uses the exporter UDP peer address for
the same `NasIpCache` lookup and forwards decoded `ParsedFlow` batches through
the existing `FlowAggregator` path. An unmapped exporter is retained as
`nas_id=None` rather than dropped. IPv6 exporters are rejected explicitly
because the current `ParsedFlow` and template-cache contracts are IPv4-only.

Configure each exporter on exactly one IPFIX ingress. The existing NetFlow
service accepts IPFIX on UDP/2055, while the dedicated collector accepts it on
UDP/4739; sending the same exporter stream to both paths can double-count
telemetry because the flow writer has no cross-collector deduplication key.

The existing global `flow_stats_hourly` relation remains unchanged because it
is a prediction-read aggregate without `device_id`. If the per-NAS projection
is absent, empty, or unavailable, FastAPI falls back to its existing accounting
queries and emits a structured source/fallback log. The projection is
materialized-only and refreshed by a five-minute Timescale policy; this avoids
falling through to an unbounded raw-table scan during initial backfill. The
fallback is a compatibility path, not a second owner of Rust telemetry.

### Backend WebSocket envelope

All backend-originated WebSocket messages use the same envelope:

```json
{
  "event": "metric.update",
  "data": {
    "nas_id": "12",
    "traffic_in_bps": 1024
  },
  "timestamp": "2026-05-22T08:00:00+00:00"
}
```

Rules:
- `event` identifies the frontend event type.
- `data` is event-specific payload.
- `timestamp` is generated server-side if omitted.
- Unauthorized WebSocket connections are closed with policy violation `1008`.

For NAS realtime telemetry events (`metric.update`, `host.status_change`), the additive payload metadata contract is:
- `source`: producer identity such as `rust_engine` or `go_engine`.
- `channel`: telemetry lane such as `snmp` or `trap`.
- `contract_version`: backend fan-out version string, currently `nas.telemetry.v1`.
- `subject`: upstream queue or NATS subject when the backend fan-out path has it.

### Backend to Rust proxy behavior

The backend `rust_proxy` contract does more than simple forwarding:

- Injects `X-API-Key` from backend settings.
- Propagates `X-Request-ID` and `traceparent` when available.
- Converts Rust `5xx` responses into backend `502 Rust Engine Unavailable`.
- Converts request errors and open-circuit conditions into backend `503`.
- Passes Rust `4xx` responses through to the caller after logging.

## AI / ML Runtime Map

<!--
[2026-05-31 Codex]
CHANGE  : Added the AI/ML runtime map so the canonical contract document shows ownership across Rust, Backend, and Python fallback utilities.
REASON  : The contract already lists Rust prediction/anomaly endpoints, but it did not make the active ML source-of-truth versus fallback layers explicit.
IMPACT  : Documentation only; no runtime behavior change.
REF     : backend/app/domains/ai/services/anomaly_service.py, backend/app/domains/ai/ml/inference_service.py, rust_engine/src/anomaly.rs, rust_engine/src/prediction.rs
-->

| Layer | Owner | Active responsibilities | Status |
| --- | --- | --- | --- |
| Rust Engine | Data plane | Real-time anomaly detection, Holt-Winters forecasting, anomaly publication, prediction state | `active` |
| Backend AI services | Control / read plane | Consume Rust signals, persistent ML inference, forensic reasoning, dashboard/report read models | `active` |
| Python ML utilities | Support / fallback | `adaptive_forecast`, `profiling_service`, `fingerprinting`, clustering/growth helpers | `fallback` / `support` |

Rules:
- Rust is the hot path for telemetry-derived signals.
- Backend owns policy, read models, and persistent model inference.
- Python utilities stay support-only unless they are explicitly wired into the active path.

## RabbitMQ Contracts

### Common RabbitMQ envelope

Python and Rust both standardize on a JSON envelope for cross-engine messages:

```json
{
  "message_id": "uuid",
  "source": "fastapi",
  "destination": "go_engine",
  "message_type": "CoARequest",
  "timestamp": "2026-05-22T08:00:00+00:00",
  "payload": {},
  "correlation_id": "optional-uuid"
}
```

Notes:
- Python publishes through the direct exchange `cniap.direct`.
- Rust also publishes to `cniap.direct`.
- Several backend consumers still declare older exchange names in comments; runtime wiring is the source of truth.

### Active command and control queues

| Queue / Routing key | Producer | Consumer | Contract purpose | Status |
| --- | --- | --- | --- | --- |
| `go.coa.requests` | Backend | Go Engine | Standard disconnect / reauth requests | `active` |
| `go.pod.requests` | Backend | Go Engine | Packet of Disconnect requests | `active` |
| `go.coa.mass` | Backend | Go Engine | Mass disconnect orchestration | `active` |
| `go.coa.generic` | Backend | Go Engine | Generic CoA attribute push | `active` |
| `go.coa.results` | Go Engine | Backend | CoA result delivery, later read through Redis task result lookup | `active` |
| `go.xdp.block_ip` | Backend | Go Engine | Kernel-level block request | `active` |
| `go.xdp.unblock_ip` | Backend | Go Engine | Kernel-level unblock request | `active` |
| `go.zabbix.sync` | Backend | Go Engine | Observer synchronization trigger | `active` |
| `go.topology.crawl` | Backend | Go Engine | Trigger topology crawl / LLDP discovery | `active` |
| `rust.flow.control` | Backend | Rust Engine | Start / stop / restart flow collectors | `active` |
| `rust.policy.update` | Backend | Rust Engine | Push policy rule set updates | `active` |

### Active event queues

| Queue / Routing key | Producer | Consumer | Runtime payload | Status |
| --- | --- | --- | --- | --- |
| `go.zabbix.alerts` | Go Engine | Backend Zabbix alert consumer | Observer alert envelope | `active` |
| `rust.flow.stats` | Rust Engine | Backend flow stats consumer | Rust envelope with aggregate payload | `active` |
| `rust.anomaly.detected` | Rust Engine | Backend anomaly consumer | Rust envelope with anomaly payload | `active` |

### Legacy or planned RabbitMQ contracts

| Queue / Routing key | Reason | Status |
| --- | --- | --- |
| `go.snmp.requests` | Backend discovery code still publishes here, but current `go_engine/cmd/main.go` does not register a matching SNMP request handler. | `legacy` |
| `go.snmp.results` | Schema still exists, but no current end-to-end request / response path is wired. | `legacy` |
| `rust.toptalkers` | Schema and cache consumer logic exist, but runtime publication is not confirmed in the current Rust entrypoint. | `planned` |
| `go.topology.results` | Go topology handler publishes it, but a backend consumer path is not currently canonicalized in the same way as telemetry or CoA. | `planned` |

### Critical payloads

#### `go.coa.requests`

Payload model: `CoARequest`

```json
{
  "task_id": "uuid",
  "action": "disconnect",
  "session_id": 123,
  "nas_ip": "192.0.2.10",
  "username": "user@example.com",
  "acct_session_id": "acct-123",
  "secret": "radius-shared-secret",
  "nas_port": 3799,
  "framed_ip": "198.51.100.10",
  "calling_station_id": "AA-BB-CC-DD-EE-FF"
}
```

#### `go.coa.generic`

Payload model: `CoAGenericRequest`

```json
{
  "task_id": "uuid",
  "nas_ip": "192.0.2.10",
  "secret": "radius-shared-secret",
  "nas_port": 3799,
  "attributes": {
    "Mikrotik-Rate-Limit": "10M/10M"
  }
}
```

#### `go.coa.results`

Payload model: `CoAResponse`

```json
{
  "task_id": "uuid",
  "success": true,
  "latency_ms": 12.4,
  "error": null,
  "timestamp": "2026-05-22T08:00:00+00:00"
}
```

Result handling notes:
- Backend waits for completion by polling `taskiq:result:{task_id}` in Redis DB `1`.
- The queue name identifies the logical result channel, but the actual synchronous wait path is Redis-backed.

#### `telemetry.flow.stats`

Payload model: `FlowStatsMessage`

```json
{
  "timestamp": "2026-05-22T08:00:00+00:00",
  "flows_per_second": 1234.5,
  "bytes_per_second": 5678.25,
  "active_exporters": 3,
  "dropped_packets": 0,
  "window_seconds": 300
}
```

Rust publishes this payload from each configured flow window. Rates are derived
from raw flow-record and byte totals divided by `window_seconds`; they may be
fractional when the window is sparse or not evenly divisible.

#### `telemetry.flow.toptalkers`

Payload model: `TopTalkersMessage`

```json
{
  "timestamp": "2026-05-22T08:00:00+00:00",
  "window_seconds": 300,
  "talkers": [
    {
      "ip": "192.0.2.10",
      "bytes": 123456,
      "packets": 1200,
      "flows": 34,
      "rank": 1
    }
  ],
  "total_unique_ips": 1,
  "collector": "netflow"
}
```

FastAPI stores one bounded snapshot per collector, merges the source snapshots,
and mirrors the result under `flow:toptalkers:latest` for existing clients.

## NATS Contracts

### Active subjects

<!--
[DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
CHANGE : Activate the Rust top-talker subject and document its complete read-model path.
REASON : Rust aggregation and FastAPI cache logic existed without a runtime publisher/consumer bridge.
IMPACT : Rust aggregation result, NATS JetStream TELEMETRY stream, FastAPI cache, and NetFlow Browser.
REF    : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
-->

| Subject or pattern | Publisher | Subscriber | Purpose | Status |
| --- | --- | --- | --- | --- |
| `telemetry.nas.{nas_id}.update` | Rust Engine | Backend `nats_telemetry_consumer` via `telemetry.nas.>` | Realtime NAS telemetry update fan-out | `active` |
| `telemetry.nas.{ip}.trap` | Rust Engine | Backend `nats_telemetry_consumer` wildcard subscription | SNMP trap fan-out normalized to `metric.update` in the backend consumer | `active` |
| `telemetry.flow.stats` | Rust Engine | Backend flow stats processor | Flow-rate cache and dashboard update | `active` |
| `telemetry.flow.toptalkers` | Rust Engine | Backend `FlowService.process_top_talkers` | Collector-tagged top-talker snapshots merged into the `/flow/toptalkers` read model | `active` |
| `telemetry.topology.update` | Go Engine | Backend `nats_telemetry_consumer` | Realtime topology updates | `active` |
| `telemetry.sentinel.threat` | Go Engine | Backend `nats_telemetry_consumer` | Security threat fan-out | `active` |
| `go.xdp.metrics` | Go Engine | Backend `nats_telemetry_consumer` | Realtime XDP metric fan-out | `active` |

### NATS behavior notes

- Go publishes through JetStream using an envelope compatible with RabbitMQ-style metadata.
- Rust publishes through JetStream for telemetry and anomaly fan-out.
- Backend currently subscribes using Core NATS wildcard subscriptions for low-latency push-to-WebSocket behavior.
- NATS is the sole active NAS telemetry fan-out path after the legacy RabbitMQ telemetry migration was removed.
- SNMP trap payloads are sparse observed facts; they do not fabricate CPU, memory, speed, latency, or online state.
- RabbitMQ remains active for command/control and selected event delivery.

## State Ownership and Persistence Boundaries

| Store | Primary owner | Current use |
| --- | --- | --- |
| Redis DB `0` | Backend and Rust | General API cache plus cluster-ready NAS channel keys; Rust defaults to DB0 because Redis Cluster does not support logical DB isolation |
| Redis DB `1` | Backend and TaskIQ result path | `taskiq:result:{task_id}` lookups and temporary Go legacy compatibility keys |
| Redis DB `2` | Legacy-only / unsupported | Not part of the canonical NAS runtime; do not read or write it from current code paths |
| TimescaleDB / Postgres | Backend and Rust | Backend owns read models and relational workflows; Rust writes telemetry and flow aggregates |
| Zabbix DB | Zabbix | Observer-only state, separate from CNIAP business data |

Rules:
- Backend is the browser-facing read-model owner.
- Rust owns telemetry hot-path writes and collector-local state.
- Canonical DB0 NAS keys are channel-specific: `cniap:nas:{<id>}:snmp`, `:icmp`, `:flow`, `:radius`, and `:interfaces`; braces are Redis Cluster hash tags.
- Backend reads and writes only canonical DB0 NAS keys; reverse lookup reconciliation is a one-time inventory aid, not a live telemetry fallback.
- Development backend startup reconciles only canonical DB0 NAS reverse lookups for existing inventory; it does not rewrite live telemetry, SNMP metadata, or external monitoring state.
- SNMP traps publish sparse observed facts to `cniap:nas:{<ip>}:snmp:trap`; traps do not assert ICMP online state or synthetic utilization.
- Go owns control actions and selected operational signals, not the primary telemetry store. Go topology discovery may still use SNMP independently of NAS telemetry polling.
- Frontend never reads Redis, RabbitMQ, NATS, Go, or Rust directly.

## Known Drift and Historical Notes

These are deliberate warnings, not implementation instructions:

- Several older documents still describe Go SNMP as the main telemetry source. Current runtime wiring places Rust in the telemetry ownership role.
- RabbitMQ and NATS both exist in current runtime. RabbitMQ is still active; NATS is not just planned.
- `telemetry.flow.stats` rates are precise numeric values; older integer payloads remain valid for the widened FastAPI schema.
- Some backend consumer comments still mention exchanges such as `campus.events`, while Rust queue publishing uses the direct exchange `cniap.direct`.
- `go.snmp.requests` still appears in schemas and discovery code, but the current Go entrypoint no longer registers a matching runtime handler.
- The legacy `rust.toptalkers` queue name remains in historical schema documentation; the active runtime contract is the NATS subject `telemetry.flow.toptalkers`.
- [NEEDS VERIFICATION] DEV `public.flow_stats_hourly` is an ordinary materialized view rather than a Timescale continuous aggregate and contains stale historical rows; the Rust reader now falls back to `flow_stats_5min` until the database object is repaired through an approved migration.
- [NEEDS VERIFICATION] Rust interface telemetry writer and backend port-stat endpoints are wired through the canonical DB0 contract in DEV; staging still needs live v1/v2c/v3 validation, counter reset checks, and timing verification before production.
- [NEEDS VERIFICATION] DEV Rust env now selects DB0, but PROD Rust env and the Helm Rust deployment still pin DB `/2`; migrate them only during an explicitly approved non-DEV rollout with Redis Cluster staging verification.
- [NEEDS VERIFICATION] Deployment manifests still contain standalone Redis/version drift; DB0 namespacing is implemented, but production Redis Cluster client wiring still requires staging verification.

## Practical Defaults

- For browser and operator flows, assume `Frontend -> Backend -> internal service`.
- For control actions, assume `Backend -> RabbitMQ -> Go`.
- For telemetry ingestion and NAS drilldown state, assume `Device/FreeRADIUS -> Rust`, then `Rust -> RabbitMQ/NATS/DB`, then `Backend -> Frontend`.
- When code comments conflict with runtime wiring, trust the runtime wiring first.

## NAS Inventory Contracts (2026-08-21)

### `/api/v1/radius/nas/page` — composite keyset + server-side filters

- Ordering is `(sort_key <asc|desc>, id <asc|desc>)` with an allowlisted sort
  (`id`, `nasname`, `shortname`, `vendor`); other values return 422.
- Cursors are opaque: legacy integer NAS id when sorting by `id`; a
  base64url token encoding `(key_value, id)` for any other sort. Clients must
  return `meta.next_cursor` verbatim; malformed cursors return 422.
- Server-side filters applied before LIMIT: `site_id`, `rack_id`,
  `is_enabled`, `is_monitored`, `capability`
  (`extra_data.capabilities`), `device_role` (`extra_data.device_role`).
- Status-bucket filtering remains client-side until status is materialized.

### Realtime ordering (defense-in-depth at both ends)

- Backend fan-out (`nats_telemetry_consumer`) and the frontend NAS page both
  keep per-`(nas_id, channel)` monotonic watermarks with a 2-second skew
  tolerance. Events older than the watermark are dropped without lowering it;
  unusable timestamps fail open.
- Metric: dropped backend events log `nats_telemetry.stale_event_dropped`.

### Bulk import semantics

- Manifest caps: 2 MB and 1000 rows per file (checked before parsing).
- Default `atomic=true`: any row-level validation failure rejects the whole
  batch (`created=0`). `atomic=false` keeps the legacy best-effort behavior.
- Execution still commits per row via `CRUDBase.create`; single-transaction
  batches require a future CRUDBase refactor.

### FreeRADIUS → Backend lookup auth

The `X-RADIUS-Lookup-Token` header is the only supported authentication
transport. The legacy `?token=` query parameter is rejected with `403` and is
not logged or counted as a deprecated success path.

## RADIUS Accounting Payload Contracts (2026-08-22)

<!--
[2026-08-22] ox-alpha
CHANGE  : Added the RADIUS accounting payload versioning contract (schema_version 1 now,
          AccountingEventV2 planned) and the session identity/projection ownership rules.
REASON  : ADR-0004 canonicalizes session identity on Acct-Unique-Session-Id plus
          (acctuniqueid, acctstarttime), and requires an additive, versioned payload so
          duplicate delivery, reordering, and stale projections become detectable.
IMPACT  : Documentation only in this phase; backend consumers adopt the contract in Fase 3,
          Rust producer hardening in Fase 2.
REF     : docs/adr/0004-radius-session-identity-accounting-v2.md
-->

### Session identity

| Identifier | Generator | Scope | Use |
| --- | --- | --- | --- |
| `Acct-Unique-Session-Id` | FreeRADIUS `acct_unique` policy (`preacct`) | Global per session generation | Row correlation against `radacct`; never recomputed by engines |
| `(acctuniqueid, acctstarttime)` | FreeRADIUS SQL path | Persisted instance key | Canonical composite key matching the runtime unique index |
| `Acct-Session-Id` | NAS | NAS-scoped, reusable | Display identifier and CoA selector only |

### FreeRADIUS → Rust REST payload versions

The endpoint is `POST /api/v1/radius/accounting`. Payloads are raw JSON bodies.

| Version | Marker | Contents | Status |
| --- | --- | --- | --- |
| V0 (legacy) | no `schema_version` field | `session_id`, `username`, `status_type`, `input_octets`, `output_octets`, `input_gigawords`, `output_gigawords`, `nas_ip`, `framed_ip`, `session_time` | `active`; emitted before 2026-08-22 |
| V1 (enriched) | `"schema_version": 1` | V0 fields plus `acct_unique_id`, `event_timestamp`, `acct_delay_time`, `nas_identifier`, `calling_station_id`, `called_station_id` | `active` after the next FreeRADIUS restart; ignored by the current Rust receiver model |
| V2 (planned) | `"schema_version": 2` | Adds deterministic `event_id` (hash of identity + status + event time + counters) and canonical `source`; emitted by Rust after its database write succeeds | `planned` (Fase 2) |

Compatibility rules:

- Consumers must ignore unknown fields; the deployed Rust receiver already does (serde struct without `deny_unknown_fields`).
- Missing or empty `schema_version` means V0; consumers must not reject legacy payloads during the migration window.
- `event_timestamp` uses RADIUS `Event-Timestamp` expansion; absent values mean "unknown", and receivers fall back to their own receive time without asserting event order.
- No RADIUS secret may ever appear in this payload or in any broker envelope derived from it.

### Planned AccountingEventV2 ownership flow

1. FreeRADIUS remains the sole generator of `Acct-Unique-Session-Id`.
2. Start/Stop stay native SQL writes; Interim stays a Rust write. Enabling REST emission for Start/Stop is deferred until the hardened Rust producer ships; config and Rust code deploy together.
3. Rust publishes `AccountingEventV2` to the backend accounting queue only after its database commit succeeds.
4. FastAPI becomes the only writer of the Redis session projection; Go and Rust direct session-count writes are retired after shadow comparison proves parity.
5. A periodic reconciler rebuilds the projection from `radacct` as authoritative truth.
