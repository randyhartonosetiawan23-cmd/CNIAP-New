#!/bin/bash
IMAGES=(
  "redis"
  "rabbitmq"
  "postgres"
  "timescale/timescaledb"
  "zabbix/zabbix-server-pgsql"
  "zabbix/zabbix-web-nginx-pgsql"
  "zabbix/zabbix-agent2"
  "dpage/pgadmin4"
  "traefik"
  "freeradius/freeradius-server"
)

echo "| Image | Current Tags | Latest Stable Candidate | Verification Status |"
echo "|---|---|---|---|"

for IMG in "${IMAGES[@]}"; do
  CURRENT_TAGS=$(grep -h "image: $IMG:" deployment/docker-compose*.yml | awk -F':' '{print $3}' | sort -u | tr '\n' ' ' | sed 's/ $//')
  
  if [[ "$IMG" != */* ]]; then
    REPO="library/$IMG"
  else
    REPO="$IMG"
  fi

  # Use grep and python to parse JSON since jq is missing
  JSON_DATA=$(curl -s "https://hub.docker.com/v2/repositories/$REPO/tags/?page_size=100")
  LATEST_TAG=$(echo "$JSON_DATA" | python3 -c "import sys, json; data = json.load(sys.stdin); [print(r['name']) for r in data.get('results', [])]" | \
    grep -vE "rc|beta|alpha|dev|master|latest|\.dp|pre|[a-f0-9]{40}" | \
    grep -E "^[0-9]+(\.[0-9]+)*(-alpine|-pg[0-9]+)?$|^v[0-9]+(\.[0-9]+)*" | \
    head -n 1)

  if [ -z "$LATEST_TAG" ]; then
     # Fallback
     LATEST_TAG=$(echo "$JSON_DATA" | python3 -c "import sys, json; data = json.load(sys.stdin); [print(r['name']) for r in data.get('results', [])]" | grep -vE "rc|beta|latest" | head -n 1)
  fi

  STATUS="Not Found"
  if [ -n "$LATEST_TAG" ]; then
    # Verify via manifest
    if docker manifest inspect "$IMG:$LATEST_TAG" > /dev/null 2>&1; then
      STATUS="Exists"
    else
      STATUS="Found but manifest failed"
    fi
  fi

  echo "| $IMG | $CURRENT_TAGS | $LATEST_TAG | $STATUS |"
done
