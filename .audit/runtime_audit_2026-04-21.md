# Runtime Audit Report - 2026-04-21

## Scope
- Runtime stability and health checks (dev stack).
- Core data/messaging services verification.
- Build-service verification status.
- Compose hygiene and TLS certificate expiry checks.

## Executive Summary
- Overall runtime status: PASS.
- Core service health: PASS (all critical services healthy, restart count 0).
- Error window quality: PASS (0 critical matched errors in worker/scheduler/monitoring for last 60m and 24h checks used in this audit run).
- Frontend lint and type-check: PASS.
- Engines tests: PASS.
- Remaining risk: staging image tags still use floating `:staging` labels (operational drift risk, not active runtime failure).

## Verification Results

### 1) Service and Health Status
- `docker compose ... ps --status running`: all 13 services running.
- `docker inspect` on core containers: health=healthy, restart=0.
- Backend health endpoint: HTTP 200.
- Go engine health via backend internal API key: HTTP 200.
- Rust engine health via backend internal API key: HTTP 200.
- Zabbix API version endpoint: 7.4.9.

### 2) Data and Messaging Core
- Timescale PostgreSQL version: 18.3.
- Timescale extension version: 2.26.3.
- Redis TLS ping: PONG.
- RabbitMQ diagnostics ping: success.
- RabbitMQ alarms: none.
- RabbitMQ listeners: AMQP, AMQPS, and HTTPS active.

### 3) Stability Log Windows
- Worker matched critical patterns (60m): 0.
- Scheduler matched critical patterns (60m): 0.
- Monitoring server error/fail grep (60m): 0.
- Worker matched critical patterns (24h): 0.
- Scheduler matched critical patterns (24h): 0.

### 4) Build Services Verification
- Go engine tests: PASS.
- Rust engine tests: PASS.
- Backend targeted tests: PASS (10 passed, 2 skipped).
- Frontend lint (`eslint --max-warnings=0`): PASS.
- Frontend TypeScript (`tsc --noEmit`): PASS.
- Frontend tsconfig blocker fixed: `ignoreDeprecations` set to `"5.0"`.

### 5) Compose and Security Hygiene
- `docker compose config -q` for dev/prod/staging/redis-ha: PASS.
- TLS cert expiry checks (host and container certs): PASS.
- Observed cert expiry dates: Jan 23 2036 (all checked certs).
- No cert expiring within 30 days.

## Findings

### High
- None.

### Medium
- Floating image tags in staging compose:
  - `${DOCKERHUB_USERNAME:-cniap}/cniap-core-backend:staging`
  - `${DOCKERHUB_USERNAME:-cniap}/cniap-ui-frontend:staging`
  - `${DOCKERHUB_USERNAME:-cniap}/cniap-engine-rust:staging`
  - `${DOCKERHUB_USERNAME:-cniap}/cniap-engine-go:staging`
- Risk: deployment drift and non-reproducible rollback behavior.

### Low
- None.

## Recommended Safe Next Actions
1. Pin staging image tags to immutable version or digest.
2. Keep 60m rolling log checks as gate criterion before each rollout step.
3. Preserve this report as release evidence for change approval.
