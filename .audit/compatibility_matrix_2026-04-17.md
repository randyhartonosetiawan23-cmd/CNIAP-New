# Compatibility Matrix and Safe Update Path (Full Docker Update, Stable Releases Only) - 2026-04-17

## Scope
- Full update across all Docker services, including databases, cache, broker, monitoring, proxy, and tools.
- No pre-release tags allowed (`alpha`, `beta`, `rc`, `pre`) and no floating `latest` for critical services.
- Main objective: consume mature stable features and performance improvements with controlled rollout.

## Stable Target Policy
- Target versions are selected from stable release tracks using Docker Hub tag filtering per image track.
- Track filters used:
  - Redis: `8.6.x-alpine`
  - RabbitMQ: `4.2.x-management-alpine`
  - PostgreSQL: `18.x-alpine`
  - TimescaleDB: `2.x.x-pg18`
  - Zabbix: `alpine-7.4.x`
  - PgAdmin: `9.x`
  - Traefik: `v3.x.x`
  - FreeRADIUS: `3.2.x-alpine`

## Full Docker Compatibility Matrix (Current -> Target)

| Service family | Current | Target stable | Compatibility verdict | Risk |
|---|---|---|---|---|
| TimescaleDB (dev/prod) | 2.24.0-pg18 | 2.26.3-pg18 | In range with Zabbix 7.4 requirements (2.13-2.26) | Medium (DB engine patch/minor jump) |
| TimescaleDB (staging) | 2.23.1-pg18 | 2.26.3-pg18 | Compatible and aligned to dev/prod | Medium |
| Redis (dev/prod) | 8.6.1-alpine | 8.6.2-alpine | Patch update, low risk | Low |
| Redis (staging + redis-ha) | 8.4.0-alpine | 8.6.2-alpine | Minor/patch jump, validate sentinel behavior | Medium |
| RabbitMQ (dev/prod) | 4.2.4-management-alpine | 4.2.5-management-alpine | Patch update in same minor line | Low |
| RabbitMQ (staging) | 4.2-management-alpine (floating patch) | 4.2.5-management-alpine | Removes floating drift, stable pin | Low |
| Zabbix DB PostgreSQL | 18.2-alpine | 18.3-alpine | Supported by Zabbix 7.4.x | Low |
| Zabbix server/web | alpine-7.4.7 | alpine-7.4.9 | Patch-line update and compatible | Low |
| Zabbix agent2 (staging) | alpine-7.4-latest | alpine-7.4.9 | Replaces floating tag with exact stable pin | Low |
| Traefik (prod) | v3.2 | v3.6.13 | Stable major line v3, feature/perf uplift | Medium |
| PgAdmin (dev/prod tools) | 9.12 | 9.14 | Patch/minor update in same major line | Low |
| FreeRADIUS (staging) | 3.2.7-alpine | 3.2.8-alpine | Patch update in same line | Low |

## Compose Updates Applied

Applied image-tag updates (already changed in repo):
- `deployment/docker-compose.dev.yml`
- `deployment/docker-compose.prod.yml`
- `deployment/docker-compose.staging.yml`
- `deployment/docker-compose.redis-ha.yml`

All four compose files pass syntax validation (`docker compose config -q`).

## Built Services Coverage (Full Update Context)

For build-based services (`backend`, `frontend`, `go_engine`, `rust_engine`, `taskiq_*`, `radius` in dev/prod), image tags are not external-pinned in compose, so full update is executed by rebuild + dependency alignment:
- Frontend: patch dependencies after TS5103 unblock.
- Backend: rebuild image to align installed runtime with `pyproject.toml` targets.
- Go engine: keep stable baseline first, optional module patch upgrades in separate gate.
- Rust engine: keep stable baseline first, patch-only crate updates in separate gate.

## Safe Full Update Path (Service-by-Service)

### Gate 0 - Backup and freeze
1. Freeze deployment window (no config drift).
2. Snapshot backups: `db_cniap`, `zabbix-db`, `redis` (including HA), `rabbitmq` definitions.
3. Record current container/image digests.

Exit criteria:
- Backups verified restorable.
- Pre-update health all green.

### Gate 1 - Data and messaging core
1. Roll out: TimescaleDB, PostgreSQL (Zabbix DB), Redis, RabbitMQ.
2. Recreate only affected services.
3. Validate connectivity from backend, worker, scheduler.

Exit criteria:
- DB readiness checks pass.
- Redis TLS+auth ping pass.
- RabbitMQ diagnostics ping pass.
- No critical error spike in worker/scheduler logs.

### Gate 2 - Monitoring stack
1. Roll out `zabbix-server`, `zabbix-web`, and staging `zabbix-agent2` pin.
2. Validate API/UI and agent registration.

Exit criteria:
- `zabbix_server -V` returns 7.4.9.
- `apiinfo.version` returns 7.4.9.
- Monitoring logs stable.

### Gate 3 - Edge and tooling
1. Roll out `traefik` (prod), `pgadmin`, and staging `freeradius`.
2. Validate ingress routing and admin tools access.

Exit criteria:
- Traefik healthcheck pass and routing intact.
- PgAdmin reachable.
- FreeRADIUS auth smoke pass.

### Gate 4 - Build-service refresh
1. Rebuild backend/frontend/go/rust/taskiq services.
2. Run tests/smoke checks per service.

Exit criteria:
- Backend health and critical API smoke pass.
- Frontend type-check/build pass.
- Go tests and Rust check pass.

## Rollback Strategy
- Rollback per gate, not all-at-once.
- For each gate:
  - revert only changed tags for that gate
  - recreate only impacted services
  - restore backup only for affected data layer when required
- Keep DB schema migration separate from image-tag updates when possible.

## Full Validation Checklist (Repeatable)
- `docker compose -f deployment/docker-compose.dev.yml ps --status running`
- `docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -tAc "SHOW server_version;"`
- `docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -tAc "SELECT extversion FROM pg_extension WHERE extname='timescaledb';"`
- `docker exec cniap-v2-monitoring-db psql -U postgres -d zabbix -tAc "SHOW server_version;"`
- `docker exec cniap-v2-cache-redis sh -lc 'redis-cli --tls --cacert /etc/redis/certs/ca.crt --cert /etc/redis/certs/server.crt --key /etc/redis/certs/server.key -a "$REDIS_PASSWORD" ping'`
- `docker exec cniap-v2-broker-rabbitmq rabbitmq-diagnostics -q ping`
- `docker exec cniap-v2-monitoring-server sh -lc 'zabbix_server -V | head -n 3'`
- `curl -s -H 'Content-Type: application/json-rpc' -d '{"jsonrpc":"2.0","method":"apiinfo.version","params":{},"id":1}' http://127.0.0.1:8081/api_jsonrpc.php`
- `docker exec cniap-v2-core-backend-v2 sh -lc 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8000/health'`
- `docker exec cniap-v2-core-backend-v2 sh -lc 'curl -s -o /dev/null -w "%{http_code}" -H "X-API-Key: $INTERNAL_API_KEY" http://go_engine:8091/health'`
- `docker exec cniap-v2-core-backend-v2 sh -lc 'curl -s -o /dev/null -w "%{http_code}" -H "X-API-Key: $INTERNAL_API_KEY" http://rust_engine:8090/health'`
- `docker logs --since 60m cniap-v2-core-worker 2>&1 | grep -E 'InternalServerError|could not open relation with OID|Inmemory brokers cannot listen|Traceback \(most recent call last\)' | wc -l`
- `docker logs --since 60m cniap-v2-core-scheduler 2>&1 | grep -E 'InternalServerError|could not open relation with OID' | wc -l`
- `docker logs --since 60m cniap-v2-monitoring-server 2>&1 | grep -Ei 'error|fail' | wc -l`
