# Staging Image Reference Policy

Staging runtime images must be pinned to immutable digests to prevent deployment drift.

## Why
- Avoids silent image changes behind floating tags.
- Makes rollback and incident forensics reproducible.
- Aligns staging with production-grade change control.

## Required Variables
Define these values in `deployment/environments/staging/images.env`:

- `DOCKERHUB_USERNAME`
- `STAGING_BACKEND_IMAGE_DIGEST`
- `STAGING_FRONTEND_IMAGE_DIGEST`
- `STAGING_RUST_IMAGE_DIGEST`
- `STAGING_GO_IMAGE_DIGEST`

All digest variables must use format `sha256:<64-hex>`.

## Quick Start
1. Copy template:
   `cp deployment/environments/staging/images.env.example deployment/environments/staging/images.env`
2. Replace placeholder digest values with real publish digests from CI.
3. Validate config:
   `docker compose --env-file deployment/environments/staging/images.env -f deployment/docker-compose.staging.yml config -q`
4. Deploy:
   `docker compose --env-file deployment/environments/staging/images.env -f deployment/docker-compose.staging.yml up -d`
