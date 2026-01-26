# Capacity Planning

**Version:** 1.0  
**Last Updated:** 2026-01-26  
**Owner:** Infrastructure Team

---

## Overview

This document defines capacity planning guidelines for CNIAP Enterprise, including current capacity, scaling limits, growth projections, and resource requirements.

---

## 1. Current Deployment Footprint

### Production Infrastructure (January 2026)

| Component | Instance Type | CPU | RAM | Disk | Replicas |
|:---|:---|:---:|:---:|:---:|:---:|
| **Backend API** | Container | 4 cores | 8GB | 50GB | 2 |
| **Rust Engine** | Container | 4 cores | 8GB | 20GB | 1 |
| **Go Engine** | Container | 4 cores | 8GB | 20GB | 1 |
| **Frontend** | Container | 2 cores | 4GB | 10GB | 2 |
| **PostgreSQL** | Container | 8 cores | 32GB | 500GB | 1 (+ standby) |
| **Redis** | Container | 2 cores | 4GB | 10GB | 3 (cluster) |
| **RabbitMQ** | Container | 2 cores | 4GB | 20GB | 1 |
| **FreeRADIUS** | Container | 2 cores | 4GB | 10GB | 2 |

**Total**: 30 cores, 76GB RAM, 640GB storage

---

## 2. Current Capacity Metrics

### Actual Usage (Peak Load)

| Service | Metric | Current | Capacity | Utilization |
|:---|:---|:---:|:---:|:---:|
| **Backend API** | Requests/sec | 500 | 2000 | 25% |
| **Backend API** | Concurrent users | 200 | 1000 | 20% |
| **Rust Engine** | Flows/sec | 30,000 | 100,000+ | 30% |
| **Go Engine** | Devices polled | 250 | 1000 | 25% |
| **PostgreSQL** | Connections | 40 | 100 | 40% |
| **PostgreSQL** | Disk usage | 120GB | 500GB | 24% |
| **Redis** | Memory usage | 2GB | 12GB | 17% |

**Summary**: System running at **20-40% capacity** (comfortable headroom)

---

## 3. Scaling Limits (Current Architecture)

### Vertical Scaling Limits

| Component | Max CPU | Max RAM | Bottleneck |
|:---|:---:|:---:|:---|
| **Backend API** | 16 cores | 32GB | Database connections |
| **Rust Engine** | 16 cores | 32GB | Network bandwidth |
| **Go Engine** | 8 cores | 16GB | SNMP timeout |
| **PostgreSQL** | 32 cores | 128GB | Disk I/O |
| **Redis** | 8 cores | 32GB | Single-threaded |

### Horizontal Scaling Limits

| Component | Max Replicas | Limitation |
|:---|:---:|:---|
| **Backend API** | 10 | Session affinity (if not using Redis) |
| **Frontend** | Unlimited | CDN cacheable |
| **Rust Engine** | 5 | NetFlow UDP load balancing |
| **Go Engine** | 1 | Stateful (device state) |
| **PostgreSQL** | 1 primary + 2 read replicas | Write throughput |
| **Redis** | 6 nodes | Cluster complexity |

---

## 4. Projected Growth (3-Year Plan)

### User Growth Forecast

| Year | Active Users | Devices Managed | Daily Traffic (GB) |
|:---:|:---:|:---:|:---:|
| **2026** (Current) | 5,000 | 250 | 500 |
| **2027** | 10,000 (+100%) | 500 (+100%) | 1,000 (+100%) |
| **2028** | 15,000 (+50%) | 750 (+50%) | 1,500 (+50%) |
| **2029** | 20,000 (+33%) | 1,000 (+33%) | 2,000 (+33%) |

### Infrastructure Requirements Projection

#### 2027 (Double Current)

| Component | 2026 | 2027 Req | Action |
|:---|:---|:---|:---|
| **Backend API** | 2x (4 cores) | 4x (4 cores) | Horizontal scaling |
| **PostgreSQL** | 32GB RAM | 64GB RAM | Vertical scaling + read replica |
| **Rust Engine** | 1x (4 cores) | 2x (4 cores) | Add replica |
| **Storage** | 640GB | 1.5TB | Expand volumes |

**Estimated Cost**: +60% infrastructure spend

#### 2028 (3x Current)

| Component | 2026 | 2028 Req | Action |
|:---|:---|:---|:---|
| **Backend API** | 2x | 6x | Horizontal scaling + load balancer |
| **PostgreSQL** | 500GB | 2TB | TimescaleDB compression + partitioning |
| **Redis** | 3 nodes | 6 nodes | Full cluster (3 masters + 3 replicas) |
| **Go Engine** | 1x | 2x | Active-standby (device sharding) |

**Estimated Cost**: +150% infrastructure spend

---

## 5. Performance Benchmarks

### Backend API

| Scenario | Throughput | Latency (p95) | Max Capacity |
|:---|:---:|:---:|:---:|
| **Dashboard load** | 1000 req/s | 200ms | 4 backend pods |
| **User login** | 100 logins/s | 300ms | 2 backend pods |
| **Device query** | 500 req/s | 150ms | 2 backend pods |
| **Report generation** | 10 reports/s | 5s | Offload to workers |

### Rust Engine

| Scenario | Throughput | Resource Usage | Scaling |
|:---|:---:|:---|:---|
| **NetFlow ingestion** | 100k flows/s | 50% CPU, 4GB RAM | Linear to 500k |
| **Anomaly detection** | 10k events/s | 80% CPU, 6GB RAM | 1-2 instances |

### Go Engine

| Scenario | Throughput | Latency | Limitation |
|:---|:---:|:---:|:---|
| **SNMP polling (1000 devices)** | 30s | 10ms/device | Network RTT |
| **CoA (disconnect)** | 100/s | 50ms | RADIUS server |
| **XDP packet filtering** | 1M pps | <5μs | NIC capacity |

---

## 6. Database Capacity Planning

### TimescaleDB Growth

```sql
-- Current data retention
SELECT hypertable, total_bytes 
FROM timescaledb_information.hypertables;

-- Projected growth (30-day retention)
-- radacct:         5M sessions/month  → 10GB/month
-- auth_attempts:   50M attempts/month → 20GB/month
-- netflow:         100B flows/month   → 500GB/month (compressed)
-- metrics:         1B datapoints/month→ 100GB/month (compressed)

-- Total: ~630GB/month → 7.5TB/year (before compression)
-- With 90% compression: 750GB/year
```

### Index Size Projections

| Table | Row Count (2026) | Row Count (2029) | Index Size |
|:---|:---:|:---:|:---:|
| `radacct` | 60M | 240M | 80GB |
| `auth_attempts` | 600M | 2.4B | 200GB |
| `netflow_records` | 1.2B | 4.8B | 500GB |
| `devices` | 250 | 1000 | <1GB |

**Action**: Partition large tables by month (2027), implement auto-cleanup (2028)

---

## 7. Network Bandwidth Requirements

### Current Bandwidth

| Interface | Protocol | Peak Usage | Capacity | Utilization |
|:---|:---|:---:|:---:|:---:|
| **NetFlow ingress** | UDP/2055 | 50 Mbps | 1 Gbps | 5% |
| **API traffic** | HTTPS | 100 Mbps | 1 Gbps | 10% |
| **Database replication** | PostgreSQL | 20 Mbps | 1 Gbps | 2% |
| **External API calls** | HTTPS | 10 Mbps | 1 Gbps | 1% |

### 2029 Projection

- **NetFlow**: 200 Mbps (4x growth)
- **API traffic**: 400 Mbps (4x growth)
- **Database replication**: 80 Mbps (dedicated 10G link recommended)

**Action**: Upgrade to 10G NICs by 2028

---

## 8. Cost Projection

### Infrastructure Cost (Monthly)

| Year | Compute | Storage | Network | Total | % Increase |
|:---:|:---:|:---:|:---:|:---:|:---:|
| **2026** | $1,500 | $300 | $200 | $2,000 | Baseline |
| **2027** | $2,400 | $500 | $300 | $3,200 | +60% |
| **2028** | $3,600 | $800 | $400 | $4,800 | +50% |
| **2029** | $4,800 | $1,200 | $500 | $6,500 | +35% |

**Note**: Costs assume cloud pricing. On-premise may have different economics.

---

## 9. Scaling Triggers

### Auto-Scaling Rules

| Metric | Trigger | Action |
|:---|:---|:---|
| **CPU > 70%** (5 min) | Add backend pod | Horizontal scale +1 |
| **Memory > 80%** (5 min) | Alert + vertical scale | Increase pod memory |
| **Disk > 80%** | Alert | Expand volume |
| **API latency > 1s** (p95) | Add backend pod | Horizontal scale +1 |
| **DB connections > 80** | Add read replica | Offload read queries |
| **Redis memory > 90%** | Add node | Cluster expansion |

### Manual Scaling Events

| Event | Lead Time | Action |
|:---|:---:|:---|
| **New semester** | 2 weeks | Pre-scale backend by 50% |
| **Exam period** | 1 week | Pre-scale bandwidth by 100% |
| **New campus** | 1 month | Add dedicated engine instance |

---

## 10. Disaster Recovery Capacity

### Failover Requirements

| Service | RTO | RPO | Warm Standby |
|:---|:---:|:---:|:---|
| **Backend API** | < 5 min | 0 | Always running |
| **PostgreSQL** | < 15 min | < 1 min | Sync replication |
| **Redis** | < 5 min | 0 | Cluster mode |
| **Engines** | < 10 min | 0 | Stateless (no warmup) |

**Reserved Capacity**: 150% of production (50% headroom for failover)

---

## 11. Optimization Recommendations

### Short-Term (2026)
1. **Enable TimescaleDB compression** (save 70% storage)
2. **Implement API response caching** (reduce DB load 30%)
3. **Add database connection pooling** (reduce connection overhead)

### Medium-Term (2027)
1. **Add Redis read replicas** (improve cache hit rate)
2. **Implement CDN for frontend** (reduce bandwidth 50%)
3. **Partition large tables** (improve query performance)

### Long-Term (2028+)
1. **Move to Kubernetes** (auto-scaling efficiency)
2. **Implement sharding** (horizontal database scaling)
3. **Deploy edge locations** (reduce latency for remote sites)

---

## References

- [SLO/SLI Definitions](../slo/service-level-objectives.md)
- [ADR-0001: Three-Plane Architecture](../adr/0001-three-plane-architecture.md)
- [Rollback Procedures](rollback-procedures.md)
