# NOC Operator Runbook

## CNIAP Enterprise Operations Guide

**Audience:** Network Operations Center (NOC) Staff  
**Last Updated:** 2026-12-25

---

## Quick Reference

### Service URLs

| Service | URL | Purpose |
|---------|-----|---------|
| Dashboard | https://nms.yourdomain.edu | Main NOC interface |
| API Docs | https://nms.yourdomain.edu/docs | API documentation |
| Grafana | https://grafana.yourdomain.edu | Metrics & dashboards |
| RabbitMQ | https://rabbitmq.yourdomain.edu | Queue management |

### Emergency Contacts

| Role | Contact | Escalation Time |
|------|---------|-----------------|
| On-call Engineer | [Phone/Slack] | Immediate |
| Database Admin | [Phone/Slack] | 15 min |
| Security Team | [Phone/Slack] | 30 min |

---

## Common Scenarios

### 🔴 User Cannot Authenticate

**Symptoms:** User reports "Authentication Failed" on captive portal

**Steps:**
1. Check RADIUS logs: `docker logs campus_nms_radius_dev --tail 100`
2. Verify user exists in database
3. Check if user is locked out (max login attempts)
4. Verify NAS device is registered

**Resolution:**
```bash
# Unlock user (via API)
curl -X POST https://api/v1/users/{id}/unlock -H "Authorization: Bearer $TOKEN"
```

---

### 🟡 High Queue Depth

**Symptoms:** RabbitMQ queue depth > 10,000

**Steps:**
1. Check RabbitMQ management: http://localhost:15672
2. Verify workers are running: `docker ps | grep worker`
3. Check for errors in worker logs

**Resolution:**
```bash
# Scale workers
docker compose -f infrastructure/docker-compose.prod.yml up -d --scale taskiq_worker=3
```

---

### 🔴 Database Connection Errors

**Symptoms:** API returns 503, logs show "connection refused"

**Steps:**
1. Check PostgreSQL status: `docker logs campus_nms_db_dev --tail 50`
2. Check connection pool: `/health` endpoint
3. Verify disk space: `df -h`

**Resolution:**
```bash
# Restart database (last resort)
docker compose -f infrastructure/docker-compose.prod.yml restart db
```

---

### 🟡 Engine Unhealthy

**Symptoms:** `/health/engines` shows unhealthy status

**Steps:**
1. Check which engine: Rust (NetFlow) or Go (CoA/SNMP)
2. View logs: `docker logs campus_nms_rust_engine_dev --tail 100`
3. Check for memory/CPU issues

**Resolution:**
```bash
# Restart specific engine
docker compose -f infrastructure/docker-compose.prod.yml restart rust_engine
```

---

## Daily Checks

| Check | Command | Expected |
|-------|---------|----------|
| All services running | `docker compose ps` | All "Up (healthy)" |
| Backend health | `curl /health` | `{"status":"healthy"}` |
| Engine health | `curl /health/engines` | `{"overall":"healthy"}` |
| Queue depth | RabbitMQ UI | < 1000 messages |
| Error logs | `docker logs backend --since 1h \| grep ERROR` | 0 critical |

---

## Maintenance Windows

### Scheduled Maintenance

1. Announce maintenance (30 min prior)
2. Enable maintenance mode (if available)
3. Perform maintenance
4. Verify all health checks pass
5. Disable maintenance mode
6. Monitor for 30 minutes

### Emergency Maintenance

1. Notify stakeholders immediately
2. Follow incident response procedure
3. Document all actions
4. Post-incident review within 24h

---

## Related Documents

- [[Production-Readiness-Statement|Production Readiness]]
- [[Deployment-Guide|Deployment Guide]]
- [[Disaster-Recovery|Disaster Recovery]]
