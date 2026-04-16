# Rollback Procedures

**Version:** 1.0  
**Last Updated:** 2026-01-26  
**Owner:** DevOps Team

---

## Overview

This document defines rollback procedures for CNIAP Enterprise deployments. Rollbacks are critical safety mechanisms to quickly revert problematic deployments while maintaining system availability.

---

## 1. Docker Compose Rollback (Development/Staging)

### Quick Rollback (5 minutes)

```bash
# 1. Identify last known good version
docker images | grep cniap

# 2. Stop current services
cd /home/ict-sysadmin/cniap-project
docker-compose -f deployment/docker-compose.dev.yml down

# 3. Edit docker-compose to pin previous version
vim deployment/docker-compose.dev.yml
# Change: image: cniap-core-backend:latest
# To:     image: cniap-core-backend:<PREVIOUS_SHA>

# 4. Start with previous version
docker-compose -f deployment/docker-compose.dev.yml up -d

# 5. Verify health
curl http://localhost:8000/health
```

### Rollback with Data Preservation

```bash
# 1. Backup current database state
docker exec cniap-v2-postgres pg_dump -U cniap_user db_cniap > \
  /backup/rollback_$(date +%Y%m%d_%H%M).sql

# 2. Stop services (keep volumes)
docker-compose -f deployment/docker-compose.dev.yml down

# 3. Rollback to previous image
docker-compose -f deployment/docker-compose.dev.yml up -d

# 4. If migration rollback needed (see section 2)
```

---

## 2. Database Migration Rollback

### Alembic Downgrade (Critical)

```bash
# Check current migration version
docker exec cniap-v2-core-backend alembic current

# Downgrade one version
docker exec cniap-v2-core-backend alembic downgrade -1

# Downgrade to specific version
docker exec cniap-v2-core-backend alembic downgrade <REVISION_ID>

# Example: Rollback to last stable
docker exec cniap-v2-core-backend alembic downgrade 269661ea
```

### Migration Rollback Checklist

- [ ] **Stop application** (prevent writes during downgrade)
- [ ] **Backup database** (before any downgrade)
- [ ] **Test downgrade** in staging first
- [ ] **Verify data integrity** after rollback
- [ ] **Restart application** with compatible code

### Emergency: Skip Migration

If migration is blocking deployment:

```bash
# Mark migration as complete without running (DANGER)
docker exec cniap-v2-core-backend alembic stamp <REVISION_ID>

# Only use if:
# 1. Migration is idempotent
# 2. Schema already correct
# 3. Emergency production fix
```

---

## 3. Feature Flag Emergency Disable

### Disable via Environment Variable

```bash
# 1. Edit environment file
vim deployment/environments/prod/backend.env

# 2. Add or modify feature flag
FEATURE_NEW_DASHBOARD=false
FEATURE_AI_ANOMALY=false

# 3. Restart backend
docker restart cniap-core-backend

# 4. Verify (no deployment needed)
curl http://localhost:8000/api/v1/features
```

### Disable via Database (Hot Patch)

```bash
# Disable feature without restart
docker exec cniap-v2-postgres psql -U cniap_user -d db_cniap -c "
UPDATE feature_flags 
SET is_enabled = false 
WHERE flag_key = 'new_dashboard_v3';
"

# Verify
docker exec cniap-v2-postgres psql -U cniap_user -d db_cniap -c "
SELECT flag_key, is_enabled FROM feature_flags;
"
```

---

## 4. Git-Based Rollback

### Rollback to Previous Commit

```bash
# 1. Identify problematic commit
git log --oneline -10

# 2. Create rollback branch
git checkout -b rollback/emergency-$(date +%Y%m%d)

# 3. Revert to last known good commit
git revert <BAD_COMMIT_SHA>
# OR hard reset (destructive)
git reset --hard <GOOD_COMMIT_SHA>

# 4. Force push (if necessary)
git push origin rollback/emergency-$(date +%Y%m%d) --force

# 5. Redeploy from rollback branch
```

### Rollback Entire Release

```bash
# If release tag is problematic
git checkout v2.2.0.0  # Previous stable release
git checkout -b hotfix/rollback-v2.2.0

# Build and deploy from stable tag
docker-compose build
docker-compose up -d
```

---

## 5. Service-Specific Rollback

### Backend API Rollback

```bash
# Rollback backend only (keep engines running)
docker stop cniap-core-backend
docker run -d --name cniap-core-backend \
  --env-file deployment/environments/prod/backend.env \
  cniap-core-backend:<PREVIOUS_SHA>
```

### Rust Engine Rollback

```bash
# Rollback analytics engine
docker stop cniap-engine-rust
docker run -d --name cniap-engine-rust \
  --env-file deployment/environments/shared/common.env \
  cniap-engine-rust:<PREVIOUS_SHA>
```

### Go Engine Rollback

```bash
# Rollback automation engine
docker stop cniap-engine-go
docker run -d --name cniap-engine-go \
  --env-file deployment/environments/shared/common.env \
  cniap-engine-go:<PREVIOUS_SHA>
```

### Frontend Rollback

```bash
# Rollback UI only
docker stop cniap-ui-frontend
docker run -d --name cniap-ui-frontend \
  -p 3000:3000 \
  cniap-ui-frontend:<PREVIOUS_SHA>
```

---

## 6. Automated Rollback Triggers

### Health Check Failure

Create a monitoring script:

```bash
#!/bin/bash
# auto_rollback.sh

HEALTH_ENDPOINT="http://localhost:8000/health"
MAX_FAILURES=3
FAILURE_COUNT=0

while true; do
  if ! curl -f -s $HEALTH_ENDPOINT > /dev/null; then
    FAILURE_COUNT=$((FAILURE_COUNT + 1))
    echo "Health check failed ($FAILURE_COUNT/$MAX_FAILURES)"
    
    if [ $FAILURE_COUNT -ge $MAX_FAILURES ]; then
      echo "CRITICAL: Initiating auto-rollback"
      docker-compose down
      docker-compose -f docker-compose.rollback.yml up -d
      exit 1
    fi
  else
    FAILURE_COUNT=0
  fi
  
  sleep 30
done
```

### Error Rate Threshold

Prometheus alert-based rollback:

```yaml
# alertmanager.yml
routes:
  - match:
      alertname: HighErrorRate
      severity: critical
    receiver: rollback-webhook
    
receivers:
  - name: rollback-webhook
    webhook_configs:
      - url: http://localhost:9000/trigger-rollback
```

---

## 7. Rollback Decision Matrix

| Scenario | Rollback Method | Downtime | Data Loss Risk |
|:---|:---|:---:|:---|
| **Bug in new feature** | Feature flag disable | 0 min | None |
| **API breaking change** | Git revert + redeploy | 5-10 min | None |
| **Database corruption** | Restore from backup | 15-30 min | Last backup |
| **Security vulnerability** | Emergency patch + rollback | 2-5 min | None |
| **Performance degradation** | Previous image deploy | 5 min | None |
| **Failed migration** | Alembic downgrade | 10-15 min | Possible* |

*Always backup before migration rollback

---

## 8. Rollback Testing

### Pre-Release Validation

```bash
# Test rollback procedure in staging
cd /staging/cniap-project

# 1. Deploy new version
docker-compose up -d

# 2. Wait 5 minutes, monitor metrics
sleep 300

# 3. Simulate failure and rollback
docker-compose down
docker-compose -f docker-compose.rollback.yml up -d

# 4. Verify services recovered
./verify_complete.sh
```

### Rollback Drill (Monthly)

Schedule regular rollback drills:

```bash
# rollback_drill.sh
#!/bin/bash
echo "=== ROLLBACK DRILL ==="
echo "Date: $(date)"

# Simulate production rollback
docker-compose -f deployment/docker-compose.staging.yml down
docker-compose -f deployment/docker-compose.staging.yml up -d

# Time to recovery
START=$(date +%s)
until curl -f http://localhost:8000/health; do
  sleep 1
done
END=$(date +%s)

RECOVERY_TIME=$((END - START))
echo "Recovery time: ${RECOVERY_TIME}s"
echo "Target: <60s"
```

---

## 9. Post-Rollback Checklist

After any rollback:

- [ ] **Verify services** healthy (`/health` endpoint)
- [ ] **Check logs** for errors
- [ ] **Notify stakeholders** of rollback
- [ ] **Create incident report** (mandatory)
- [ ] **Root cause analysis** within 24h
- [ ] **Update rollback runbook** with lessons learned
- [ ] **Test fix** in staging before re-deploy

---

## 10. Emergency Contacts

| Role | Contact | Escalation Time |
|:---|:---|:---|
| On-call Engineer | PagerDuty | Immediate |
| DevOps Lead | Randy Hartono | < 15 min |
| CTO | - | < 30 min |
| Database Admin | - | < 1 hour |

---

## 11. Rollback Metrics

Track rollback metrics:

- **MTTR (Mean Time To Rollback)**: Target < 10 minutes
- **Rollback Success Rate**: Target > 95%
- **Data Loss Incidents**: Target 0
- **False Rollbacks**: Target < 5%

---

## References

- [Incident Response Runbooks](../runbooks/)
- [SLO/SLI Definitions](../slo/service-level-objectives.md)
- [ADR-0001: Three-Plane Architecture](../adr/0001-three-plane-architecture.md)
