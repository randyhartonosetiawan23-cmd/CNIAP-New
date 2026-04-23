#!/usr/bin/env bash
# Dev/Lab validation for FreeRADIUS + MikroTik integration.
# Checks: compose config, radius exposure policy, radius service health, auth smoke,
# CoA config profile, optional API smoke, and evidence bundle hints.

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
RADIUS_ALLOWED_SOURCE_IP="${RADIUS_ALLOWED_SOURCE_IP:-10.200.0.1}"
COA_PORT_EXPECTED="${RADIUS_COA_PORT:-3799}"
COA_REQUIRE_MSG_AUTH="${RADIUS_COA_REQUIRE_MESSAGE_AUTH:-true}"
EVIDENCE_DIR="${EVIDENCE_DIR:-$ROOT_DIR/test-results/radius-mikrotik-validation}"

mkdir -p "$EVIDENCE_DIR"

printf "\n[1/8] Validate docker compose syntax...\n"
docker compose -f "$COMPOSE_FILE" config -q

printf "\n[2/8] Validate RADIUS UDP exposure policy in compose...\n"
if ! grep -q '\${RADIUS_BIND_IP:-0.0.0.0}:1812:1812/udp' "$COMPOSE_FILE"; then
  echo "Compose does not expose RADIUS using the lab-safe bind variable"
  exit 1
fi

if ! grep -q '\${RADIUS_BIND_IP:-0.0.0.0}:1813:1813/udp' "$COMPOSE_FILE"; then
  echo "Compose does not expose RADIUS accounting using the lab-safe bind variable"
  exit 1
fi

echo "Compose exposure policy is aligned for lab reachability."

printf "\n[3/8] Check host firewall allowlist guidance...\n"
if command -v ufw >/dev/null 2>&1; then
  if ufw status | grep -E "1812/udp|1813/udp" | grep -q "$RADIUS_ALLOWED_SOURCE_IP"; then
    echo "UFW allowlist for RADIUS appears present for $RADIUS_ALLOWED_SOURCE_IP."
  else
    echo "WARNING: UFW allowlist for $RADIUS_ALLOWED_SOURCE_IP on 1812/1813 UDP not detected."
  fi
elif command -v iptables >/dev/null 2>&1; then
  if iptables -S | grep -q -- "-p udp"; then
    echo "iptables detected. Verify rule manually allows only $RADIUS_ALLOWED_SOURCE_IP to UDP 1812/1813."
  else
    echo "WARNING: No iptables UDP policy found for RADIUS allowlist verification."
  fi
else
  echo "WARNING: No ufw/iptables found; cannot verify source allowlist automatically."
fi

printf "\n[4/8] Check radius container status...\n"
if ! docker compose -f "$COMPOSE_FILE" ps radius | grep -E "(running|healthy)" >/dev/null 2>&1; then
  echo "Radius service is not running/healthy. Start stack first: make dev-up"
  exit 1
fi

echo "Radius service looks healthy."

printf "\n[5/8] Validate MikroTik NAS block exists in clients.conf...\n"
if ! grep -q "client mikrotik_hotspot_lab" "$ROOT_DIR/backend/radius-config/clients.conf"; then
  echo "Missing mikrotik_hotspot_lab client block in clients.conf"
  exit 1
fi

if ! grep -q "require_message_authenticator = yes" "$ROOT_DIR/backend/radius-config/clients.conf"; then
  echo "clients.conf must enforce require_message_authenticator = yes"
  exit 1
fi

echo "MikroTik NAS block is present."

printf "\n[6/8] Validate CoA profile (port/authenticator + dictionary contract)...\n"
if ! grep -q "CoA-Packet-DST-Port := ${COA_PORT_EXPECTED}" "$ROOT_DIR/backend/radius-config/sites-available/coa-relay"; then
  echo "CoA relay destination port is not aligned with expected ${COA_PORT_EXPECTED}"
  exit 1
fi

if [[ "${COA_REQUIRE_MSG_AUTH,,}" != "true" ]]; then
  echo "RADIUS_COA_REQUIRE_MESSAGE_AUTH must be true for validation gate"
  exit 1
fi

if ! grep -q "CNIAP-MikroTik-Rate-Limit" "$ROOT_DIR/backend/radius-config/dictionary"; then
  echo "MikroTik vendor dictionary contract is missing"
  exit 1
fi

echo "CoA profile and dictionary contract look consistent."

printf "\n[7/8] Run radtest auth smoke against FreeRADIUS...\n"
if ! command -v radtest >/dev/null 2>&1; then
  echo "radtest not installed. Install freeradius-utils first."
  exit 1
fi

radtest -t pap "$RADTEST_USER" "$RADTEST_PASS" "$RADIUS_IP" "$RADIUS_PORT" "$RADIUS_SECRET"

echo "radtest auth smoke passed."

printf "\n[8/8] Optional API smoke for session metrics...\n"
if [[ -n "$API_BEARER_TOKEN" ]]; then
  curl -fsS "$API_BASE_URL/radius/sessions/count" \
    -H "Authorization: Bearer $API_BEARER_TOKEN" \
    -H "Content-Type: application/json" >/dev/null
  echo "Backend API smoke passed."
else
  echo "API_BEARER_TOKEN not set; skipping authenticated API smoke."
fi

cat >"$EVIDENCE_DIR/gate-summary.txt" <<EOF
validation_time=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
radius_ip=${RADIUS_IP}
radius_port=${RADIUS_PORT}
coa_port_expected=${COA_PORT_EXPECTED}
allowed_source_ip=${RADIUS_ALLOWED_SOURCE_IP}
coa_require_message_auth=${COA_REQUIRE_MSG_AUTH}
status=baseline-gates-passed
EOF

echo "Evidence summary written to: $EVIDENCE_DIR/gate-summary.txt"
echo "\nValidation complete: FreeRADIUS + MikroTik Dev/Lab baseline is healthy."
