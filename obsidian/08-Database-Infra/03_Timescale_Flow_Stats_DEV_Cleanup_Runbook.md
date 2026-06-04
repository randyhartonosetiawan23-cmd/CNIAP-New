# Timescale Flow Stats DEV Cleanup Runbook

<!--
[2026-06-04] Codex
CHANGE  : Added a DEV-only operational runbook for flow_stats TimescaleDB cleanup.
REASON  : DEV audit found excessive historical chunks/rows in flow_stats hypertables causing Rust telemetry write latency, but destructive cleanup must not be embedded in production migrations.
IMPACT  : Documentation only; no runtime, schema, or retention policy is changed by this file.
REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-04
-->

## Purpose

This runbook is for **development-only** cleanup of `flow_stats_1min` and `flow_stats_5min` when old TimescaleDB chunks create write latency or Rust telemetry pool pressure.

It must not be used as an Alembic migration and must not be run automatically during deployment.

## Production Safety Rules

- Do not run `drop_chunks()` in production without an approved maintenance window and backup/restore plan.
- Do not reduce production retention without product, analytics, and operations approval.
- Keep production retention policy separate from DEV cleanup needs.
- Treat chunk deletion as irreversible for the deleted telemetry window.
- Prefer observing chunk count, compression lag, retention job status, and insert latency before changing production policy.

Current production-safe baseline:

| Hypertable | Chunk interval | Compression | Retention intent |
| --- | ---: | ---: | ---: |
| `flow_stats_1min` | 1 day | after 1 day | 7 days |
| `flow_stats_5min` | 1 day | after 1 day | 30 days |

## When To Use In DEV

Use this runbook only when all are true:

- Environment is confirmed as DEV.
- Rust logs show flow write latency, pool acquisition delay, or `pool timed out while waiting for an open connection`.
- TimescaleDB chunk count is unexpectedly high for `flow_stats_1min` or `flow_stats_5min`.
- Historical DEV flow telemetry older than the selected cutoff is not needed.

## Prechecks

Run from the repository root on the DEV host.

```bash
docker compose -f deployment/docker-compose.dev.yml ps db rust_engine pgbouncer
```

Check chunk count:

```bash
docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -P pager=off -c "select hypertable_name, count(*) as chunks from timescaledb_information.chunks where hypertable_name in ('flow_stats_1min', 'flow_stats_5min') group by 1 order by 1;"
```

Check row range and volume:

```bash
docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -P pager=off -c "select 'flow_stats_1min' as table_name, min(time), max(time), count(*) from flow_stats_1min union all select 'flow_stats_5min', min(time), max(time), count(*) from flow_stats_5min;"
```

Check current policies:

```bash
docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -P pager=off -c "select hypertable_name, job_id, proc_name, schedule_interval, config from timescaledb_information.jobs where hypertable_name in ('flow_stats_1min', 'flow_stats_5min') order by hypertable_name, proc_name;"
```

## DEV Cleanup Options

### Option A: One-Time DEV Chunk Cleanup

Use this when DEV data older than 7 days can be deleted, without changing the future retention policy.

```bash
docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -P pager=off -c "select drop_chunks('flow_stats_1min', older_than => interval '7 days');"
docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -P pager=off -c "select drop_chunks('flow_stats_5min', older_than => interval '7 days');"
```

### Option B: Temporary DEV Retention Tightening

Use this only if DEV keeps regrowing excessive `flow_stats_5min` volume. This changes the DEV policy for future retention runs.

```bash
docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -P pager=off -c "select remove_retention_policy('flow_stats_5min', if_exists => true);"
docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -P pager=off -c "select add_retention_policy('flow_stats_5min', interval '7 days');"
```

Restore the normal DEV/production-aligned policy when the test window is complete:

```bash
docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -P pager=off -c "select remove_retention_policy('flow_stats_5min', if_exists => true);"
docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -P pager=off -c "select add_retention_policy('flow_stats_5min', interval '30 days');"
```

## Postchecks

Re-check chunk count and Rust logs:

```bash
docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -P pager=off -c "select hypertable_name, count(*) as chunks from timescaledb_information.chunks where hypertable_name in ('flow_stats_1min', 'flow_stats_5min') group by 1 order by 1;"
docker logs --timestamps --since 10m cniap-v2-engine-rust | grep -Ei "pool timed out|slow statement|Failed to write flows|Failed to flush DNS" || true
```

Confirm service health:

```bash
docker compose -f deployment/docker-compose.dev.yml ps rust_engine db pgbouncer
curl -fsS http://127.0.0.1:8000/health
```

## Rollback Considerations

- Dropped chunks cannot be restored unless a backup exists.
- Retention policy changes are reversible for future data only.
- Do not restart or rebuild production services as part of this DEV runbook.
- If cleanup causes unexpected DEV behavior, stop the Rust engine ingestion path using existing runtime controls before making code changes.
