# Runbook: High CPU Usage

**Severity:** P2 - Medium  
**Service:** Backend / Rust Engine / Go Engine  
**Symptoms:** Slow response times, high server load, thermal throttling

---

## Symptoms & Detection

### Primary Symptoms
- Prometheus alert: `node_cpu_usage > 0.85`
- `htop` shows CPU cores at 90%+
- API latency increases (p95 > 1s)

### Secondary Symptoms
- Docker container restarts due to health check failures
- User reports: "Slow system performance"

---

## Immediate Actions (5 minutes)

### 1. Identify the Process
```bash
# Check top CPU consumers
docker stats --no-stream

# Inside container
docker exec <container> top -bn1 | head -20
```

### 2. Check Recent Changes
```bash
# Review recent deployments
git log --since="1 day ago" --oneline

# Check if new background job started
docker logs cniap-core-backend --since 30m | grep "task\|job\|worker"
```

---

## Mitigation (15 minutes)

### Option A: Throttle Background Jobs
```bash
# Pause scheduler temporarily
docker exec cniap-core-backend python -c "
from app.core.scheduler import scheduler
scheduler.pause()
"
```

### Option B: Restart Offending Service
```bash
# Identify and restart
docker restart cniap-core-backend  # or rust-engine, go-engine
```

### Option C: Scale Down Non-Critical Services
```bash
# Stop analytics workers temporarily
docker stop cniap-taskiq-worker-analytics
```

---

## Root Cause Analysis

### Common Causes
1. **Infinite Loop**: Bug in recent code deployment
2. **Inefficient Query**: Unoptimized database query (N+1 problem)
3. **Traffic Spike**: Legitimate high load (e.g., exam period)
4. **Background Job**: ML model training or data processing

### Investigation Steps

#### 1. Profile Python Application
```bash
# Use py-spy for live profiling
docker exec cniap-core-backend pip install py-spy
docker exec cniap-core-backend py-spy top --pid 1 --duration 30
```

#### 2. Check Database Query Performance
```bash
docker exec cniap-v2-postgres psql -U cniap_user -d db_cniap -c "
SELECT query, calls, total_exec_time, mean_exec_time 
FROM pg_stat_statements 
ORDER BY total_exec_time DESC 
LIMIT 10;
"
```

#### 3. Analyze Rust/Go Engine Performance
```bash
# Rust - Check metrics endpoint
curl http://rust-engine:8090/metrics | grep process_cpu

# Go - pprof profiling
curl http://go-engine:6060/debug/pprof/profile?seconds=30 > cpu.prof
go tool pprof -http=:8080 cpu.prof
```

---

## Prevention

### Short-Term
1. Add CPU alerts:
   ```yaml
   - alert: HighCPUUsage
     expr: rate(process_cpu_seconds_total[5m]) > 0.8
     for: 5m
     labels:
       severity: warning
   ```

2. Review and optimize recent code changes

### Long-Term
1. **Horizontal Scaling**: Add more instances
2. **Query Optimization**: Add database indexes
3. **Caching**: Implement Redis caching for expensive operations
4. **Rate Limiting**: Prevent traffic spikes

---

## Escalation Path

| Time | Action |
|:---|:---|
| 0-5 min | Investigate |
| 5-15 min | Mitigate (throttle/restart) |
| 15-30 min | Escalate to team lead |
| 30+ min | Declare incident |

---

## Related Runbooks
- [Memory Leak Detection](memory-leak-detection.md)
- [Database Connection Pool Exhaustion](database-connection-pool-exhaustion.md)
