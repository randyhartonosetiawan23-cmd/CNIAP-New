# Runbook: Database Connection Pool Exhaustion

**Severity:** P1 - High  
**Service:** PostgreSQL / Backend API  
**Symptoms:** HTTP 500 errors, "no available connections" errors, slow API responses

---

## Symptoms & Detection

### Primary Symptoms
- Backend returns `500 Internal Server Error` with message "database connection pool exhausted"
- Prometheus alert: `pg_connection_pool_saturation > 0.9`
- Grafana dashboard shows connection count near `max_connections` limit

### Secondary Symptoms
- API latency increases (p95 > 2s)
- User reports: "Cannot log in" or "Slow dashboard"

---

## Immediate Actions (5 minutes)

### 1. Verify the Issue
```bash
# Check connection pool status
docker exec cniap-v2-core-backend python -c "
from app.core.database import engine
print(f'Pool size: {engine.pool.size()}')
print(f'Checked out: {engine.pool.checked_out(considered_statuses=None)}')
print(f'Overflow: {engine.pool.overflow()}')
"
```

### 2. Check PostgreSQL Connections
```bash
# Connect to PostgreSQL
docker exec cniap-v2-postgres psql -U cniap_user -d db_cniap -c "
SELECT count(*), state FROM pg_stat_activity 
WHERE datname = 'db_cniap' 
GROUP BY state;
"
```

### 3. Identify Long-Running Queries
```bash
docker exec cniap-v2-postgres psql -U cniap_user -d db_cniap -c "
SELECT pid, now() - query_start as duration, state, query 
FROM pg_stat_activity 
WHERE state != 'idle' 
AND now() - query_start > interval '30 seconds'
ORDER BY duration DESC 
LIMIT 10;
"
```

---

## Mitigation (15 minutes)

### Option A: Kill Long-Running Queries
```bash
# Kill specific query by PID
docker exec cniap-v2-postgres psql -U cniap_user -d db_cniap -c "
SELECT pg_terminate_backend(<PID>);
"
```

### Option B: Restart Backend (Last Resort)
```bash
# Graceful restart
docker restart cniap-v2-core-backend

# Monitor restart
docker logs -f cniap-v2-core-backend
```

### Option C: Scale Connection Pool (Temporary)
```bash
# Edit environment variable
docker exec cniap-v2-core-backend sh -c "
export DB_POOL_SIZE=40  # Increase from default 20
export DB_MAX_OVERFLOW=20  # Increase from default 10
"

# Restart to apply
docker restart cniap-v2-core-backend
```

---

## Root Cause Analysis

### Common Causes
1. **Leaked Connections**: Code not closing sessions properly
2. **Slow Queries**: Queries holding connections for too long
3. **Traffic Spike**: Legitimate high load
4. **Database Performance**: Slow disk I/O or CPU

### Investigation Steps

#### 1. Check Application Logs
```bash
docker logs cniap-core-backend --since 30m | grep -i "connection\|pool\|timeout"
```

#### 2. Analyze Slow Query Log
```bash
docker exec cniap-v2-postgres psql -U cniap_user -d db_cniap -c "
SELECT query, calls, total_exec_time, mean_exec_time 
FROM pg_stat_statements 
ORDER BY mean_exec_time DESC 
LIMIT 10;
"
```

#### 3. Check for Missing Indexes
```bash
docker exec cniap-v2-postgres psql -U cniap_user -d db_cniap -c "
SELECT schemaname, tablename, attname, n_distinct, correlation
FROM pg_stats
WHERE schemaname = 'public'
AND correlation < 0.95
ORDER BY correlation
LIMIT 10;
"
```

---

## Prevention

### Short-Term (Within 24h)
1. Increase connection pool size in `deployment/environments/prod/backend.env`:
   ```env
   DB_POOL_SIZE=30
   DB_MAX_OVERFLOW=15
   ```

2. Enable connection pooling alerts:
   ```yaml
   # Prometheus rule
   - alert: DatabaseConnectionPoolHigh
     expr: db_pool_saturation > 0.8
     for: 5m
     labels:
       severity: warning
   ```

### Long-Term (Within 1 week)
1. **Code Audit**: Review all database session usage
   ```python
   # Bad - connection leak
   session = SessionLocal()
   result = session.query(User).all()
   # Missing session.close()
   
   # Good - auto-cleanup
   async with get_session() as session:
       result = await session.execute(select(User))
   ```

2. **Add Connection Pool Monitoring**:
   ```python
   # In app/core/database.py
   from prometheus_client import Gauge
   
   pool_size = Gauge('db_pool_size', 'DB connection pool size')
   pool_checked_out = Gauge('db_pool_checked_out', 'Connections in use')
   
   @app.on_event("startup")
   async def monitor_pool():
       pool_size.set(engine.pool.size())
       pool_checked_out.set(engine.pool.checked_out())
   ```

3. **Optimize Slow Queries**: Add indexes, optimize N+1 queries

---

## Escalation Path

| Time Elapsed | Action |
|:---|:---|
| 0-5 min | On-call engineer investigates |
| 5-15 min | Implement mitigation (kill queries/restart) |
| 15-30 min | Escalate to backend lead if not resolved |
| 30-60 min | Escalate to CTO, declare incident |

---

## Post-Incident Review

### Required Actions
1. Document timeline in incident report
2. Update runbook with lessons learned
3. Implement prevention measures
4. Review SLO error budget impact

### Template: Incident Report
```markdown
# Incident: Database Connection Pool Exhaustion

**Date:** YYYY-MM-DD
**Duration:** <start> to <end>
**Impact:** <users affected>
**Root Cause:** <brief description>

## Timeline
- HH:MM - Alert fired
- HH:MM - Investigation started
- HH:MM - Mitigation applied
- HH:MM - Service restored

## Root Cause
<detailed analysis>

## Action Items
- [ ] Fix code (owner, due date)
- [ ] Add monitoring (owner, due date)
- [ ] Update runbook (owner, due date)
```

---

## Related Runbooks
- [High CPU Usage](high-cpu-usage.md)
- [Slow API Response](slow-api-response.md)
- [Database Outage](database-outage.md)
