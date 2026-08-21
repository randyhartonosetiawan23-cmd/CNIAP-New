# RADIUS Session Identity, Canonical Accounting Events, and Projection Ownership

**Status:** Accepted

**Date:** 2026-08-22

**Deciders:** Randy Hartono Setiawan (project owner), ox-alpha (engineering analysis)

**Technical Story:** NAS end-to-end session audit (2026-08); Fase 1 of the staged accounting/CoA hardening plan.

## Context and Problem Statement

RADIUS accounting currently reaches storage through three uncoordinated paths: FreeRADIUS writes Start/Stop natively to SQL keyed by `Acct-Unique-Session-Id`; Interim-Updates are relayed over HTTP to the Rust Engine, which updates `radacct` keyed only by `Acct-Session-Id`; every packet is replicated to the Go Engine, which mutates Redis before publishing to RabbitMQ, and the backend consumer recomputes session counts incrementally from those events.

Audit evidence (2026-08-21/22): runtime `radacct` uses a composite unique index `(acctuniqueid, acctstarttime)` while `acctsessionid` is indexed but not unique; Redis DB0 held 217 stale members in `radius:active_sessions` and 157 user sets while PostgreSQL reported zero active sessions; accounting/CoA queues are classic queues without dead-lettering; NATS JetStream persists under `/tmp` without a volume. Under duplicate delivery, reordering, or restarts this produces wrong rows, drifting counters, and stale projections.

Which session identity, event contract, and state ownership model keeps session state correct under duplication, reordering, redelivery, and component restarts?

## Decision Drivers

* PostgreSQL/TimescaleDB `radacct` is authoritative session truth; Redis is a rebuildable projection.
* `Acct-Session-Id` is NAS-scoped and reusable across generations; it cannot serve as a global key.
* Runtime uniqueness is `(acctuniqueid, acctstarttime)`; a lone unique constraint on `acctuniqueid` would reject legitimate re-Start rows.
* Duplicate delivery must be idempotent at every consumer; incremental counters drift by construction.
* CoA requires durable audit-before-dispatch and correlation-safe results.
* Changes must stay backward compatible and deployable in stages with independent rollback.
* Component toolchains must pass zero-warning gates (ruff/mypy, clippy, go vet, tsc/eslint).

## Considered Options

* Option A: Patch keys and counters in place, keeping `acctsessionid` correlation and incremental counting.
* Option B: Preserve the hybrid writer split; propagate canonical identity through a versioned event contract; make Rust emit versioned events after its database commit succeeds; make FastAPI the sole Redis projection writer.
* Option C: Consolidate all accounting into one pipeline immediately (all-Rust or all-SQL).

## Decision Outcome

Chosen option: "Option B", because it fixes the identified correctness hazards (identity collision, ordering regression, non-idempotent projection) with additive, independently rollbackable steps, while Option A leaves the root causes alive and Option C forces a big-bang rewrite of the FreeRADIUS/Rust contract before its failure modes are understood.

The decision decomposes into:

1. **Identity.** FreeRADIUS' `acct_unique` policy (invoked in `preacct`, verified at `sites-enabled/default:676`) remains the sole generator of `Acct-Unique-Session-Id`; no engine may recompute the hash. The persisted session instance is resolved against PostgreSQL as `(acctuniqueid, acctstarttime)`; `Acct-Session-Id` remains the NAS-visible identifier used for CoA targeting.
2. **Contract evolution.** `schema_version` is introduced on the FreeRADIUS→Rust REST payload immediately as an additive field (`schema_version: 1`) together with identity/ordering fields. The currently deployed Rust receiver deserializes with serde and no `deny_unknown_fields`, so unknown fields are ignored (verified in `rust_engine/src/accounting/receiver.rs`). Version 2 is reserved for `AccountingEventV2`, which adds a deterministic `event_id` and is emitted by Rust only after its database write succeeds.
3. **Writer split retained initially.** SQL owns Start/Stop; Rust owns Interim; Go raw replication remains an observer path only.
4. **Ownership.** FastAPI becomes the only writer of the Redis session projection; Go and Rust direct session-count writes are retired after a shadow comparison proves parity; a periodic reconciler rebuilds the projection from `radacct`.
5. **Reliability prerequisites.** DLX plus bounded retries plus publisher confirms land before any queue-type migration; the NATS JetStream persistent volume lands before any consumer relies on replay for recovery.
6. **Deployment coupling.** Enabling REST emission for Start/Stop in `sites-enabled/default` is deferred until the hardened Rust producer ships; config and Rust code are deployed together to avoid feeding Start/Stop into the current unconditional updater.

### Positive Consequences

* Every consumer gains a stable deduplication key (`event_id`) and ordering guard (`event_timestamp`, `acct_delay_time`).
* Session counts become derivable and repairable from PostgreSQL; stale-set incidents like the observed 217-member drift become structurally impossible.
* Each phase is reversible: producers can be switched off, readers re-pointed, and the V2 Redis namespace rebuilt without authoritative data loss.

### Negative Consequences

* Two accounting writers remain until later phases, so the Interim data-loss window in the Rust batch writer persists until its hardening phase.
* Dual-format (V0/V1, later V2) consumption adds temporary complexity to backend consumers.
* The Rust engine becomes a required hop for event emission, increasing the blast radius of Rust downtime for realtime projections (mitigated by reconciliation from truth).

## Pros and Cons of the Options

### Option A — Patch in place

* Good, because the diff is minimal and immediate.
* Bad, because `acctsessionid` collisions across NAS/generations and out-of-order updates still corrupt rows.
* Bad, because incremental counters keep drifting under redelivery; dedup by `(username, routing_key)` with a 10 s TTL collapses concurrent sessions of one user.

### Option B — Hybrid writers + canonical identity + single projector (chosen)

* Good, because identity is generated exactly once where it is already authoritative (FreeRADIUS).
* Good, because additive fields are ignored by today's consumers, enabling staged rollout and rollback.
* Good, because projection becomes idempotent and rebuildable; counts stop being arithmetic deltas.
* Bad, because interim correctness depends on Rust batch-writer hardening landing in a later phase.
* Bad, because operators must manage a shadow namespace during the comparison window.

### Option C — Single-pipeline consolidation now

* Good, because it minimizes long-term moving parts.
* Bad, because it rewrites the `rlm_rest` contract and either makes SQL synchronous for high-frequency Interims or moves billing-critical Start/Stop onto an async engine before reliability work is done.
* Bad, because rollback of a consolidated pipeline requires a full redeploy rather than a feature flip.

## Links

* Contract reference: `docs/architecture/inter_service_contracts.md`, section "RADIUS Accounting Payload Contracts".
* Writer split evidence: `backend/radius-config/sites-enabled/default` (accounting section), `backend/radius-config/mods-enabled/rest_acct`.
* Identity generator evidence: `backend/radius-config/policy.d/accounting` (`acct_unique`).
* Receiver tolerance evidence: `rust_engine/src/accounting/receiver.rs` (`RadiusAccountingRequest`, serde without `deny_unknown_fields`).
* Historical defect context: `docs/bug-reports/2026-06-08-nas-active-sessions-gap.md`.
