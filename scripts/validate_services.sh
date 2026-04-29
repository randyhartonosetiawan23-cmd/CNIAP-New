#!/bin/bash

echo "=== CNIAP SERVICE STABILITY REPORT $(date) ==="
echo ""

CONTAINERS=$(docker ps --format "{{.Names}}" | grep "cniap-v2")

for container in $CONTAINERS; do
    echo "----------------------------------------------------"
    echo "Container: $container"
    
    # Check status and health
    STATUS=$(docker inspect --format '{{.State.Status}} ({{if .State.Health}}{{.State.Health.Status}}{{else}}no healthcheck{{end}})' $container)
    RESTARTS=$(docker inspect --format '{{.RestartCount}}' $container)
    UPTIME=$(docker inspect --format '{{.State.StartedAt}}' $container)
    
    echo "Status: $STATUS"
    echo "Restarts: $RESTARTS"
    echo "Started At: $UPTIME"
    
    # Check for errors in logs
    echo "Log Analysis (Errors/Warnings in last 200 lines):"
    LOGS=$(docker logs --tail 200 $container 2>&1 | grep -iE "error|warn|fail|critical|exception|panic")
    
    if [ -z "$LOGS" ]; then
        echo "  [OK] No errors/warnings found in recent logs."
    else
        echo "$LOGS" | sed 's/^/  [!] /'
    fi
    echo ""
done

echo "----------------------------------------------------"
echo "=== INFRASTRUCTURE SERVICES (Traefik, etc.) ==="
echo ""

INFRA_CONTAINERS="traefik headscale-controller cniap-internal-ca"
for container in $INFRA_CONTAINERS; do
    echo "Container: $container"
    STATUS=$(docker inspect --format '{{.State.Status}}' $container)
    RESTARTS=$(docker inspect --format '{{.RestartCount}}' $container)
    echo "Status: $STATUS | Restarts: $RESTARTS"
    # Brief log check
    LOGS=$(docker logs --tail 50 $container 2>&1 | grep -iE "error|fail|critical")
    if [ ! -z "$LOGS" ]; then
        echo "Logs (Errors):"
        echo "$LOGS" | head -n 5 | sed 's/^/  [!] /'
    fi
    echo ""
done
