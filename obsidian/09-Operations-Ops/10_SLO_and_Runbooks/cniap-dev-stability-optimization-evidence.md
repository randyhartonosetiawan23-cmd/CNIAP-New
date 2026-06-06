# CNIAP DEV Stability Optimization Evidence

<!--
[2026-06-06] Codex
CHANGE  : Capture the before/after evidence for the DEV stability and optimization wave.
REASON  : The rollout needs a durable operator-facing record of the measured performance gain, the interface rollout baseline, and the validation commands used.
IMPACT  : DEV documentation only; no runtime or schema change.
REF     : docs/architecture/inter_service_contracts.md, deployment/docker-compose.dev.yml, rust_engine/src/snmp/mod.rs
-->

## Baseline Before

| Signal | Before |
| --- | --- |
| Prediction path | `flow_stats_5min` raw scan for a 24h window |
| Hourly flow query time | `4.712769s` on `EXPLAIN (ANALYZE, BUFFERS)` |
| Exact result set | `23` rows, `1312027539993` total bytes |
| Interface monitoring rows | `0` |
| Rust interface-target behavior | required restart to observe newly inserted monitoring rows during the rollout window |
| Rust runtime warnings | one-off warm-up warnings were present during earlier restart and bootstrap cycles |

## After

| Signal | After |
| --- | --- |
| Prediction path | hybrid read: `flow_stats_hourly` for full buckets, `flow_stats_5min` only for the leading partial bucket, exact 24h result preserved |
| Hourly flow query time | `903.805ms` on `EXPLAIN (ANALYZE, BUFFERS)` |
| Exact result set | `23` rows, `1312027539993` total bytes |
| Interface monitoring rows | `24` active targets |
| Interface targets | NAS `1`: `1`-`21`, `24`; NAS `84`: `3`, `4` |
| Rust interface-target behavior | picks up `nas_interface_monitoring` additions after cache TTL expires, without restart; the newest targets `1/15` and `84/4` were observed in telemetry after the rollout |
| Runtime health | `db`, `pgbouncer`, `redis`, `rabbitmq`, `nats`, `rust_engine`, and `backend` were healthy during the latest snapshot |
| Log state | no repeating `fatal`, `critical`, `panic`, `exception`, OOM, DB/TLS failure, broker disconnect, or restart loop was observed in the latest tail |
| SNMP timeout noise | no timeout warning appeared in the latest tail after heartbeat batching to 4 OIDs per request; the earlier 3s and 5s ceilings were still noisy |

## Validation Used

- `docker compose -f deployment/docker-compose.dev.yml config -q`
- `docker compose -f deployment/docker-compose.dev.yml ps`
- `docker stats --no-stream`
- `cargo check` in `rust_engine`
- `rustfmt --check` on touched Rust files
- `git diff --check`
- `python3 -m py_compile` on the Alembic migration
- `make migrate` in DEV
- Rust internal health check with the injected `X-API-Key`
- `EXPLAIN (ANALYZE, BUFFERS)` for the raw 5min query, the hourly-only aggregate, and the final hybrid exact query
- `drop_chunks('flow_stats_1min', older_than => interval '7 days')` and `drop_chunks('flow_stats_5min', older_than => interval '7 days')` in DEV returned 0 rows because the active dataset is newer than 7 days
- SNMP request timeout was increased from 2000ms to 5000ms in DEV to absorb a single slow NAS target without changing retry or concurrency policy
- SNMP heartbeat requests were batched at 4 OIDs per request to reduce per-packet latency on slow NAS targets

## Operational Notes

- The hourly aggregate is internal only and does not change the public API contract.
- The interface-target cache refresh window is intentionally short so DEV rollout rows are visible without manual restarts.
- The latest batch was validated by new telemetry rows on NAS `1` interface `15` and NAS `84` interface `4` after the TTL window elapsed.
- Any future deviation from the measured baseline should be treated as a regression until re-verified.
