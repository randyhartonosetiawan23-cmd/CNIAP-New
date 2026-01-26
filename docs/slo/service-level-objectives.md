# Service Level Objectives (SLO) & Service Level Indicators (SLI)

**Version:** 1.0  
**Last Updated:** 2026-01-26  
**Owner:** DevOps & SRE Team

---

## Overview

This document defines Service Level Objectives (SLOs) and Service Level Indicators (SLIs) for CNIAP Enterprise critical services. These metrics guide operational decisions, capacity planning, and incident response priorities.

### Terms

- **SLI (Service Level Indicator)**: Quantitative measure of service behavior (e.g., latency, availability)
- **SLO (Service Level Objective)**: Target value or range for an SLI (e.g., 99.9% uptime)
- **Error Budget**: Allowed failure rate = (100% - SLO). Used to balance velocity vs. reliability.

---

## 1. FastAPI Backend (Control Plane)

### Service Description
Core API orchestrating all business logic, authentication, and data access.

### SLIs

| Metric | Measurement Method | Target |
|:---|:---|:---|
| **Availability** | Successful requests / Total requests | 99.9% |
| **Latency (p50)** | 50th percentile response time | < 200ms |
| **Latency (p95)** | 95th percentile response time | < 500ms |
| **Latency (p99)** | 99th percentile response time | < 1000ms |
| **Error Rate** | HTTP 5xx / Total requests | < 0.1% |

### SLOs

```yaml
Service: cniap-backend
SLO:
  availability: 99.9%  # ~43 minutes downtime/month
  latency_p95: 500ms
  error_rate: 0.1%
Error Budget: 0.1% (72 minutes/month)
```

### Monitoring
- **Prometheus Metrics**: `http_request_duration_seconds`, `http_requests_total`
- **Alert**: Fire if availability drops below 99.5% over 5-minute window
- **Dashboard**: [Grafana - Backend Performance](http://grafana:3000/d/backend)

---

## 2. Rust Engine (Data Plane - Analytics)

### Service Description
High-throughput NetFlow/IPFIX ingestion and anomaly detection engine.

### SLIs

| Metric | Measurement Method | Target |
|:---|:---|:---|
| **Throughput** | Flows processed per second (FPS) | > 100,000 FPS |
| **Processing Latency (p95)** | Time from ingestion to storage | < 10ms |
| **Drop Rate** | Dropped flows / Total flows | < 0.01% |
| **Anomaly Detection Accuracy** | True positives / (TP + FP) | > 95% |

### SLOs

```yaml
Service: rust-analytics-engine
SLO:
  throughput_min: 100000  # FPS
  latency_p95: 10ms
  drop_rate: 0.01%
  uptime: 99.95%  # ~22 minutes downtime/month
Error Budget: 0.05% (36 minutes/month)
```

### Monitoring
- **Prometheus Metrics**: `netflow_flows_processed_total`, `netflow_processing_duration_seconds`
- **Alert**: Fire if FPS drops below 80k or latency > 15ms
- **Dashboard**: [Grafana - Rust Engine](http://grafana:3000/d/rust-engine)

---

## 3. Go Engine (Data Plane - Automation)

### Service Description
Mass device polling (SNMP), CoA (Change of Authorization), and eBPF/XDP packet filtering.

### SLIs

| Metric | Measurement Method | Target |
|:---|:---|:---|
| **Polling Success Rate** | Successful polls / Total polls | > 99% |
| **Polling Duration (1000 devices)** | Time to complete full poll | < 30s |
| **CoA Success Rate** | Successful CoA / Total CoA | > 99.5% |
| **XDP Drop Rate** | Malicious packets dropped | 100% |

### SLOs

```yaml
Service: go-automation-engine
SLO:
  polling_success: 99%
  polling_duration_1k_devices: 30s
  coa_success: 99.5%
  uptime: 99.9%
Error Budget: 0.1% (72 minutes/month)
```

### Monitoring
- **Prometheus Metrics**: `snmp_poll_duration_seconds`, `coa_requests_total`
- **Alert**: Fire if polling duration > 45s or CoA failure rate > 1%
- **Dashboard**: [Grafana - Go Engine](http://grafana:3000/d/go-engine)

---

## 4. PostgreSQL Database (Persistence)

### Service Description
TimescaleDB-enhanced PostgreSQL for time-series and relational data.

### SLIs

| Metric | Measurement Method | Target |
|:---|:---|:---|
| **Availability** | Up time / Total time | 99.95% |
| **Query Latency (p95)** | SELECT response time | < 100ms |
| **Write Latency (p95)** | INSERT response time | < 50ms |
| **Connection Pool Saturation** | Active connections / Max connections | < 80% |

### SLOs

```yaml
Service: postgresql-timescaledb
SLO:
  availability: 99.95%  # ~22 minutes downtime/month
  query_latency_p95: 100ms
  write_latency_p95: 50ms
  connection_saturation: 80%
Error Budget: 0.05% (36 minutes/month)
```

### Monitoring
- **Prometheus Metrics**: `pg_stat_database`, `pg_stat_activity`
- **Alert**: Fire if connection saturation > 90% or latency > 200ms
- **Dashboard**: [Grafana - PostgreSQL](http://grafana:3000/d/postgres)

---

## 5. Redis Cache (Session & Rate Limiting)

### Service Description
Redis cluster for session storage, rate limiting, and pub/sub.

### SLIs

| Metric | Measurement Method | Target |
|:---|:---|:---|
| **Availability** | Up time / Total time | 99.9% |
| **Hit Rate** | Cache hits / Total requests | > 90% |
| **Latency (p95)** | GET/SET response time | < 5ms |
| **Memory Utilization** | Used memory / Max memory | < 80% |

### SLOs

```yaml
Service: redis-cluster
SLO:
  availability: 99.9%
  hit_rate: 90%
  latency_p95: 5ms
  memory_utilization: 80%
Error Budget: 0.1% (72 minutes/month)
```

### Monitoring
- **Prometheus Metrics**: `redis_keyspace_hits_total`, `redis_memory_used_bytes`
- **Alert**: Fire if hit rate < 85% or memory > 90%
- **Dashboard**: [Grafana - Redis](http://grafana:3000/d/redis)

---

## 6. FreeRADIUS (Authentication)

### Service Description
802.1X authentication and accounting for network access control.

### SLIs

| Metric | Measurement Method | Target |
|:---|:---|:---|
| **Authentication Success Rate** | Accept / (Accept + Reject) | > 98% |
| **Authentication Latency (p95)** | Response time for EAP-TLS | < 500ms |
| **Accounting Reliability** | Accounting packets stored | 99.99% |
| **Availability** | Service uptime | 99.95% |

### SLOs

```yaml
Service: freeradius
SLO:
  auth_success_rate: 98%
  auth_latency_p95: 500ms
  accounting_reliability: 99.99%
  availability: 99.95%
Error Budget: 0.05% (36 minutes/month)
```

### Monitoring
- **Prometheus Metrics**: `radius_auth_requests_total`, `radius_auth_duration_seconds`
- **Alert**: Fire if auth success < 95% or latency > 1s
- **Dashboard**: [Grafana - RADIUS](http://grafana:3000/d/radius)

---

## Error Budget Policy

### Monthly Error Budget Allocation

| Service | SLO | Monthly Error Budget | Minutes/Month |
|:---|:---:|:---:|:---:|
| Backend API |99.9% | 0.1% | 72 min |
| Rust Engine | 99.95% | 0.05% | 36 min |
| Go Engine | 99.9% | 0.1% | 72 min |
| PostgreSQL | 99.95% | 0.05% | 36 min |
| Redis | 99.9% | 0.1% | 72 min |
| RADIUS | 99.95% | 0.05% | 36 min |

### Error Budget Policies

#### Budget > 50% Remaining
- **Velocity**: HIGH - Fast feature deployment allowed
- **Risk**: Medium risk changes accepted
- **Releases**: Multiple per week

#### Budget 10-50% Remaining
- **Velocity**: MEDIUM - Feature freeze on risky changes
- **Risk**: Only low-risk bug fixes
- **Releases**: Once per week max

#### Budget < 10% Remaining
- **Velocity**: FREEZE - No new features
- **Risk**: Critical fixes only
- **Focus**: 100% on reliability improvements

#### Budget Exhausted (0%)
- **Incident**: Major incident declared
- **Action**: All hands on deck for recovery
- **Freeze**: Complete deployment freeze until budget recovered

---

## Alerting Strategy

### Alert Severity Levels

| Severity | Condition | Response Time | Notification |
|:---|:---|:---:|:---|
| **P0 - Critical** | SLO breach imminent (< 2% budget) | 5 minutes | PagerDuty + SMS |
| **P1 - High** | SLO at risk (< 10% budget) | 15 minutes | PagerDuty |
| **P2 - Medium** | SLI degradation (50% to SLO) | 1 hour | Slack |
| **P3 - Low** | Warning threshold | 4 hours | Email |

### Example Alerts

```yaml
# Prometheus AlertManager Rules
groups:
  - name: slo_alerts
    rules:
      - alert: BackendAvailabilityCritical
        expr: (sum(rate(http_requests_total{code!~"5.."}[5m])) / sum(rate(http_requests_total[5m]))) < 0.995
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "Backend availability below SLO (< 99.5%)"
          
      - alert: RustEngineThroughputLow
        expr: rate(netflow_flows_processed_total[1m]) < 80000
        for: 2m
        labels:
          severity: high
        annotations:
          summary: "Rust engine throughput below 80k FPS"
```

---

## Review Cadence

- **Weekly**: Review SLI trends and error budget consumption
- **Monthly**: SLO retrospective and adjustment
- **Quarterly**: Comprehensive SLO review and revision

---

## References

- [Google SRE Book - SLOs](https://sre.google/sre-book/service-level-objectives/)
- [Prometheus Recording Rules](https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/)
- [Error Budget Calculator](https://sre.google/workbook/error-budget-policy/)
