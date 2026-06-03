# CNIAP Runtime Hardening Evidence

## Baseline Snapshot
Captured before the hardening and optimization rollout.

| Signal | Baseline |
| --- | --- |
| Timescale worker budget | `max_worker_processes=12`, `timescaledb.max_background_workers=4` |
| Flow chunk interval | `flow_stats_1min=1 minute`, `flow_stats_5min=5 minutes` |
| RADIUS post-auth leakage | `radpostauth.pass` still present in legacy rows |
| Redis TLS verification | backend path allowed `ssl_cert_reqs=None` |
| Rust/Go secret handling | some services still accepted literal env fallbacks |
| SSH host hardening baseline | `sshd` accepted high preauth scan pressure and fail2ban was not yet enforced |

## Implemented Changes
| Area | Change |
| --- | --- |
| Backend config | Added file-aware `*_FILE` secret resolution |
| Radius service | Redis TLS now requires CA verification |
| FreeRADIUS SQL | `radpostauth.pass` now writes `NULL` |
| Timescale tables | Future chunks moved to `1 day` |
| Rust writer | Flow hypertable creation now uses `1 day` chunk interval |
| Go startup | Redis readiness uses client `PING` instead of raw TCP |
| Secret hygiene | `.gitignore` now excludes temp backups, probes, and local secret artifacts |
| SSH host hardening | Added repo-managed Ansible playbook for fail2ban plus lower SSH preauth limits |

## Verification Completed
- `git diff --check`: passed.
- `docker compose -f deployment/docker-compose.dev.yml config --quiet`: passed.
- `cargo check` in `rust_engine`: passed.
- `go test ./internal/cache ./internal/config ./internal/utils/startup`: passed.
- `python3 -m py_compile` on changed backend Python files: passed.
- Backend file-backed secret loader: verified through `uv run` in a temporary env with a real secret file.
- SSH hardening playbook is ready for local application via `ansible-playbook -i localhost, -c local backend/ansible/playbooks/ssh_hardening.yml`.

## Before/After to Verify
- `radpostauth.pass` non-null count goes from non-zero to `0`.
- Future flow chunks stop being created at 1m/5m cadence.
- Rust DB pool timeout count decreases during soak.
- Redis terminal/reconnect errors stop recurring under normal load.
- SSH `Failed password` and `Invalid user` volume should drop sharply after the hardening playbook is applied.
- p95 flow insert latency remains below `1s` after service recreation.

## Current Status
- Code-level changes are in place.
- Runtime verification still needs a fresh service recreate and soak test after the current patch set is completed.

## Notes
- This rollout assumes no secret manager is available.
- The chosen model is local file-backed secrets with fail-closed startup behavior.
