

# CNIAP Runtime Hardening Runbook

## Purpose
Stabilize the DEV stack while removing plaintext secret exposure, aligning Timescale chunk policy, and preventing RADIUS post-auth credential retention.

## Scope
- DEV only.
- Affects Backend, Go Engine, Rust Engine, TimescaleDB, and FreeRADIUS configuration.
- Does not change frontend behavior.
- SSH host hardening is included as an infra-side playbook for the same DEV server.

## Change Set
- File-backed secret loading via `*_FILE` for Backend, Go, and Rust.
- FreeRADIUS `radpostauth.pass` sanitized to `NULL`.
- Future chunk interval for `flow_stats_1min` and `flow_stats_5min` set to `1 day`.
- Redis TLS verification tightened in the Backend radius service.
- Redis/Go readiness aligned to a client `PING` path instead of raw TCP.
- SSH host hardening adds fail2ban plus lower SSH pre-auth limits to reduce scan noise.

## Rollout Order
1. Freeze baseline metrics.
2. Apply secret-file indirection.
3. Apply RADIUS sanitization.
4. Apply Timescale migration.
5. Recreate affected services.
6. Soak test and compare before/after.

## Baseline to Capture
- `SHOW max_worker_processes` and `SHOW timescaledb.max_background_workers`.
- `SELECT count(*) FROM radpostauth WHERE pass IS NOT NULL;`.
- Chunk interval for `flow_stats_1min` and `flow_stats_5min`.
- Rust DB pool timeout count and Redis reconnect failures from recent logs.
- `pg_stat_statements` mean/max for flow insert queries.

## Validation Gates
- `git diff --check`
- `docker compose -f deployment/docker-compose.dev.yml config --quiet`
- `cargo check` in `rust_engine`
- targeted Go tests for config/cache/startup
- backend syntax/compile validation for changed files
- no overdue Timescale jobs
- `radpostauth.pass` non-null count is `0`
- no repeated Rust DB pool timeout storm during soak
- SSH host config validates with `sshd -t`
- fail2ban starts cleanly and the sshd jail is enabled

## Rollback
- Revert the latest Alembic migration if the chunk interval change causes regressions.
- Keep `radpostauth.pass` sanitization in place unless there is an explicit incident decision to restore legacy audit data. Plaintext restoration is not a safe rollback.
- If file-backed secret loading blocks startup, restore only the affected service env pointer temporarily and keep the secret out of compose literals.
- For SSH hardening, remove the drop-in from `/etc/ssh/sshd_config.d/60-cniap-hardening.conf`, remove `/etc/fail2ban/jail.d/sshd.local`, then reload `ssh` and restart `fail2ban`.

## Promotion Notes
- Do not promote to production until the DEV soak window is clean and the before/after metrics show improvement.
- If a metric does not improve, stop and fix the root cause instead of layering more tuning.
- SSH promotion should be done after confirming no legitimate admin session was blocked during the fail2ban window.
