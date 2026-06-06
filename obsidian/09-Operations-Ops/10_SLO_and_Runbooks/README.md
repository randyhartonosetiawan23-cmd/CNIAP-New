# Incident Response Runbooks

This directory contains operational runbooks for common incidents and operational procedures.

## Available Runbooks

### High Priority (P0-P1)
- [Security Incident](security-incident.md) - **P0** - Unauthorized access, breaches, malware
- [Database Connection Pool Exhaustion](database-connection-pool-exhaustion.md) - **P1** - Connection pool saturation
- [CNIAP DEV Service Stability and Rollout](dev-service-stability-and-rollout.md) - **DEV** - Current stabilization baseline, telemetry rollout, and rollback rules
- [CNIAP DEV Stability Optimization Evidence](cniap-dev-stability-optimization-evidence.md) - **DEV** - Before/after evidence for the hourly flow aggregate and phased interface rollout

### Medium Priority (P2)
- [High CPU Usage](high-cpu-usage.md) - **P2** - Performance degradation
- [Memory Leak Detection](memory-leak-detection.md) - **P2** - Memory exhaustion
- [Network Partition](network-partition.md) - **P2** - Service connectivity issues

## Runbook Structure

Each runbook follows this format:
1. **Symptoms & Detection** - How to identify the issue
2. **Immediate Actions** - First steps (5-15 minutes)
3. **Mitigation** - Short-term fixes
4. **Root Cause Analysis** - Investigation procedures
5. **Prevention** - Long-term improvements
6. **Escalation Path** - When to escalate

## Incident Severity Levels

| Level | Response Time | Example |
|:---|:---:|:---|
| P0 - Critical | 5 min | Security breach, complete outage |
| P1 - High | 15 min | Service degradation, SLO breach |
| P2 - Medium | 1 hour | Performance issues |
| P3 - Low | 4 hours | Minor bugs |

## Using This Directory

### During an Incident
1. Identify the symptom
2. Find matching runbook
3. Follow steps sequentially
4. Document actions taken
5. Create incident report

### After Resolution
1. Update runbook with lessons learned
2. File post-incident review
3. Implement prevention measures

## Creating a New Runbook

Use the template:
```bash
cp template.md new-runbook.md
```

Then fill in:
- Severity
- Symptoms
- Immediate actions
- Mitigation
- Prevention

## Contact

For incidents not covered by runbooks, contact:
- **On-call Engineer**: PagerDuty rotation
- **Escalation**: security@campus-nms.local
