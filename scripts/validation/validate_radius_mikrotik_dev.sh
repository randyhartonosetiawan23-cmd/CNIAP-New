#!/usr/bin/env bash
# Dev/Lab validation for FreeRADIUS + MikroTik integration.
# Checks: compose config, radius service health, radtest auth, optional API smoke.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="$ROOT_DIR/deployment/docker-compose.dev.yml"
ENV_FILE="$ROOT_DIR/deployment/environments/dev/infrastructure.env"

if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  source "$ENV_FILE"
fi

RADIUS_IP="${RADIUS_IP:-127.0.0.1}"
RADIUS_PORT="${RADIUS_PORT:-1812}"
RADIUS_SECRET="${RADIUS_SECRET:-testing123}"
RADTEST_USER="${RADTEST_USER:-loadtest1}"
RADTEST_PASS="${RADTEST_PASS:-LoadTest123!}"
API_BASE_URL="${API_BASE_URL:-http://127.0.0.1:8000/api/v1}"
API_BEARER_TOKEN="${API_BEARER_TOKEN:-}"

printf "\n[1/5] Validate docker compose syntax...\n"
docker compose -f "$COMPOSE_FILE" config -q

printf "\n[2/5] Check radius container status...\n"
if ! docker compose -f "$COMPOSE_FILE" ps radius | grep -E "(running|healthy)" >/dev/null 2>&1; then
  echo "Radius service is not running/healthy. Start stack first: make dev-up"
  exit 1
fi

echo "Radius service looks healthy."

printf "\n[3/5] Validate MikroTik NAS block exists in clients.conf...\n"
if ! grep -q "client mikrotik_hotspot_lab" "$ROOT_DIR/backend/radius-config/clients.conf"; then
  echo "Missing mikrotik_hotspot_lab client block in clients.conf"
  exit 1
fi

echo "MikroTik NAS block is present."

printf "\n[4/5] Run radtest auth smoke against FreeRADIUS...\n"
if ! command -v radtest >/dev/null 2>&1; then
  echo "radtest not installed. Install freeradius-utils first."
  exit 1
fi

radtest -t pap "$RADTEST_USER" "$RADTEST_PASS" "$RADIUS_IP" "$RADIUS_PORT" "$RADIUS_SECRET"

echo "radtest auth smoke passed."

printf "\n[5/5] Optional API smoke for session metrics...\n"
if [[ -n "$API_BEARER_TOKEN" ]]; then
  curl -fsS "$API_BASE_URL/radius/sessions/count" \
    -H "Authorization: Bearer $API_BEARER_TOKEN" \
    -H "Content-Type: application/json" >/dev/null
  echo "Backend API smoke passed."
else
  echo "API_BEARER_TOKEN not set; skipping authenticated API smoke."
fi

echo "\nValidation complete: FreeRADIUS + MikroTik Dev/Lab baseline is healthy."
