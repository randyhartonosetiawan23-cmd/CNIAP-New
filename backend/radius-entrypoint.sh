#!/bin/sh
set -eu

# [2026-06-04] Codex
# CHANGE  : Load RADIUS_SECRET from the mounted secret file before starting FreeRADIUS.
# REASON  : FreeRADIUS still expects RADIUS_SECRET in the process environment, but the deployment now stores it as a file-backed secret.
# IMPACT  : Radius startup now fails closed if the mounted secret is missing or unreadable.
# REF     : CNIAP-DEV-STABILIZATION
if [ -n "${RADIUS_SECRET_FILE:-}" ] && [ -r "$RADIUS_SECRET_FILE" ]; then
  export RADIUS_SECRET="$(cat "$RADIUS_SECRET_FILE")"
else
  echo "[RADIUS] RADIUS_SECRET_FILE missing or unreadable" >&2
  exit 1
fi

if [ -n "${POSTGRES_PASSWORD_FILE:-}" ] && [ -r "$POSTGRES_PASSWORD_FILE" ]; then
  export POSTGRES_PASSWORD="$(cat "$POSTGRES_PASSWORD_FILE")"
else
  echo "[RADIUS] POSTGRES_PASSWORD_FILE missing or unreadable" >&2
  exit 1
fi

# [2026-06-04] Codex
# CHANGE  : Load INTERNAL_API_KEY from the mounted secret file before starting FreeRADIUS.
# REASON  : FreeRADIUS sites-enabled/default uses $ENV{INTERNAL_API_KEY} to populate
#           X-API-Key header for rest_acct calls to rust_engine /api/v1/radius/accounting.
#           Without the env var loaded, header is sent empty and Rust middleware (added in
#           Tahap 3.1) returns 403 "Access Denied: Invalid Internal API Key" for every
#           Interim-Update accounting packet. Fixes rest_acct auth regression.
# IMPACT  : rest_acct accounting pipeline to Rust Engine. ~174 errors/30min pre-fix.
# REF     : CNIAP-DEV-STABILIZATION-2026-06-04
if [ -n "${INTERNAL_API_KEY_FILE:-}" ] && [ -r "$INTERNAL_API_KEY_FILE" ]; then
  export INTERNAL_API_KEY="$(cat "$INTERNAL_API_KEY_FILE")"
else
  echo "[RADIUS] INTERNAL_API_KEY_FILE missing or unreadable" >&2
  exit 1
fi

exec freeradius -f -l stdout
