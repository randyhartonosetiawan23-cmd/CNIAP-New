#!/bin/sh
set -eu

# [2026-06-04] Codex
# CHANGE  : Read the RADIUS shared secret from the mounted file in the healthcheck.
# REASON  : Health verification must use the same file-backed secret path as runtime to avoid a hardcoded fallback.
# IMPACT  : Healthcheck now fails closed when the mounted secret is missing or unreadable.
# REF     : CNIAP-DEV-STABILIZATION
: "${RADIUS_SECRET_FILE:?RADIUS_SECRET_FILE is required}"
RADIUS_SECRET="$(cat "$RADIUS_SECRET_FILE")"

echo "Message-Authenticator = 0x00" | radclient -x 127.0.0.1:1812 status "$RADIUS_SECRET" 2>/dev/null | grep -q "Received"
