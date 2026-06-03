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

exec freeradius -f -l stdout
