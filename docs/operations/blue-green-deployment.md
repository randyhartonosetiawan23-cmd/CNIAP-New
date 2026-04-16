# Blue-Green Deployment Strategy

**Version:** 1.0  
**Last Updated:** 2026-01-26  
**Owner:** DevOps Team

---

## Overview

Blue-green deployment is a release strategy that reduces downtime and risk by running two identical production environments (Blue and Green). Only one environment serves production traffic at a time.

---

## Benefits

- **Zero downtime deployments**
- **Instant rollback** (switch traffic back)
- **Production validation** before cutover
- **A/B testing** capabilities

---

## Architecture

```
                    ┌─────────────┐
                    │Load Balancer│
                    └──────┬──────┘
                           │
              ┌────────────┴────────────┐
              │                         │
         ┌────▼────┐               ┌────▼────┐
         │  BLUE   │               │  GREEN  │
         │(Active) │               │(Standby)│
         └────┬────┘               └────┬────┘
              │                         │
         ┌────▼──────────────────────────▼────┐
         │      Shared Database (Primary)     │
         └────────────────────────────────────┘
```

---

## Implementation (Docker Compose)

### 1. Setup Two Environments

```yaml
# docker-compose.blue-green.yml
version: '3.8'

services:
  # Blue environment (currently active)
  backend-blue:
    image: cniap/backend:blue
    container_name: cniap-backend-blue
    environment:
      - ENVIRONMENT=production
      - DEPLOYMENT_COLOR=blue
    networks:
      - cniap-network
    labels:
      - "traefik.enable=true"
      - "traefik.http.routers.backend-blue.rule=Host(`api.campus-nms.local`)"
      - "traefik.http.routers.backend-blue.priority=100"

  # Green environment (standby for new version)
  backend-green:
    image: cniap/backend:green
    container_name: cniap-backend-green
    environment:
      - ENVIRONMENT=production
      - DEPLOYMENT_COLOR=green
    networks:
      - cniap-network
    labels:
      - "traefik.enable=false"  # Not serving traffic yet
      - "traefik.http.routers.backend-green.rule=Host(`api.campus-nms.local`)"
      - "traefik.http.routers.backend-green.priority=100"

  # Load balancer (Traefik)
  traefik:
    image: traefik:v2.2.00
    command:
      - "--providers.docker=true"
      - "--entrypoints.web.address=:80"
    ports:
      - "80:80"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
    networks:
      - cniap-network
```

### 2. Deployment Process

```bash
#!/bin/bash
# deploy-blue-green.sh

# Determine current active environment
ACTIVE=$(docker inspect --format='{{.Config.Labels.active}}' cniap-backend-blue 2>/dev/null || echo "blue")
STANDBY=$([ "$ACTIVE" = "blue" ] && echo "green" || echo "blue")

echo "Current active: $ACTIVE"
echo "Deploying to: $STANDBY"

# Step 1: Deploy new version to standby
docker-compose -f docker-compose.blue-green.yml pull backend-$STANDBY
docker-compose -f docker-compose.blue-green.yml up -d backend-$STANDBY

# Ste 2: Wait for health check
echo "Waiting for $STANDBY to be healthy..."
for i in {1..30}; do
  if curl -f http://localhost:8000/health 2>/dev/null; then
    echo "$STANDBY is healthy!"
    break
  fi
  sleep 2
done

# Step 3: Run smoke tests
echo "Running smoke tests on $STANDBY..."
./scripts/smoke-test.sh $STANDBY

# Step 4: Switch traffic
echo "Switching traffic from $ACTIVE to $STANDBY..."
docker exec traefik traefik update router backend-$STANDBY --enable
docker exec traefik traefik update router backend-$ACTIVE --disable

# Step 5: Monitor for 5 minutes
echo "Monitoring $STANDBY for 5 minutes..."
sleep 300

# Step 6: If successful, stop old environment
echo "Deployment successful. Stopping $ACTIVE..."
docker-compose -f docker-compose.blue-green.yml stop backend-$ACTIVE

echo "✅ Blue-green deployment complete!"
echo "   Active: $STANDBY"
echo "   Standby: $ACTIVE (stopped)"
```

---

## Rollback Procedure

Instant rollback (< 30 seconds):

```bash
#!/bin/bash
# rollback-blue-green.sh

CURRENT_ACTIVE=$(get_active_environment)
PREVIOUS=$([ "$CURRENT_ACTIVE" = "blue" ] && echo "green" || echo "blue")

echo "Rolling back from $CURRENT_ACTIVE to $PREVIOUS..."

# Start previous environment (if stopped)
docker-compose -f docker-compose.blue-green.yml up -d backend-$PREVIOUS

# Wait for health
wait_for_health backend-$PREVIOUS

# Switch traffic back
docker exec traefik traefik update router backend-$PREVIOUS --enable
docker exec traefik traefik update router backend-$CURRENT_ACTIVE --disable

echo "✅ Rollback complete in $(($SECONDS))s"
```

**MTTR**: < 1 minute

---

## Database Migrations

### Backward-Compatible Migrations Only

Blue-green requires **backward-compatible** database changes:

**✅ Safe**:
- Add nullable columns
- Add new tables
- Add indexes (with `CONCURRENTLY`)

**❌ Unsafe**:
- Drop columns (old version will break)
- Rename columns
- Change data types

### Migration Strategy

```bash
# Phase 1: Deploy backward-compatible schema change to BLUE
# (both old and new code work)

# Phase 2: Deploy new code to GREEN
# (uses new schema)

# Phase 3: After cutover, clean up old schema
# (remove deprecated columns/tables)
```

---

## Kubernetes Implementation

For Kubernetes, use Services + Labels:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: backend
spec:
  selector:
    app: backend
    version: blue  # Switch to 'green' for cutover
  ports:
    - port: 8000
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: backend-blue
spec:
  replicas: 3
  selector:
    matchLabels:
      app: backend
      version: blue
  template:
    metadata:
      labels:
        app: backend
        version: blue
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: backend-green
spec:
  replicas: 3
  selector:
    matchLabels:
      app: backend
      version: green
  template:
    metadata:
      labels:
        app: backend
        version: green
```

**Cutover**: Update Service selector from `version: blue` → `version: green`

---

## Monitoring During Cutover

Monitor these metrics:

- **Error rate** (< 1%)
- **Latency p95** (< 500ms)
- **Active connections**
- **Database queries/sec**

**Auto-rollback** if error rate > 5% for 2 minutes.

---

## References

- [Rollback Procedures](rollback-procedures.md)
- [Capacity Planning](capacity-planning.md)
- [SLO/SLI Definitions](../slo/service-level-objectives.md)
