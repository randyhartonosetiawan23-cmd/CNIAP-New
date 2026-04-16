# Zabbix → CNIAP Enterprise Module Mapping

## Arsitektur Teknologi

```mermaid
flowchart TB
    subgraph "High-Performance (Rust)"
        RUST[NetFlow/IPFIX Collector]
        RUST --> QUEUE[RabbitMQ]
    end

    subgraph "Network Operations (Go)"
        GO[Go Engine]
        GO --> SNMP[SNMP Collector]
        GO --> COA[CoA Handler]
        GO --> ZABBIX_SYNC[Zabbix Sync]
    end

    subgraph "Business Logic (Python)"
        PY[FastAPI Backend]
        PY --> ML[ML/Analytics]
        PY --> API[REST API]
        PY --> TASKS[Scheduled Tasks]
    end

    QUEUE --> PY
    GO --> PY
    PY --> DB[(PostgreSQL)]
    PY --> FE[Next.js Frontend]
```

## Technology Decision Matrix

| Workload Type | Technology | Reason |
|--------------|------------|--------|
| **High-throughput data ingestion** | 🦀 Rust | NetFlow = 10k+ packets/sec |
| **Network protocol operations** | 🔵 Go | SNMP, CoA, Zabbix API = concurrent I/O |
| **Business logic & API** | 🐍 Python | Rapid dev, ML libs, FastAPI |
| **Real-time UI** | ⚛️ Next.js | React, WebSocket |

---

## Module Assignments

### 1. Collector Core

| Component | Tech | Location | Reason |
|-----------|------|----------|--------|
| NetFlow/IPFIX | **Rust** | `rust_engine/src/netflow/` | 10k+ pps performance |
| SNMP Walk | **Go** | `go_engine/internal/snmp/` | Concurrent device polling |
| Zabbix API Sync | **Go** | `go_engine/internal/zabbix/` | Parallel host sync |
| CoA/Disconnect | **Go** | `go_engine/internal/radius/coa/` | Low-latency control |
| HTTP Collector | **Python** | `app/integrations/` | Webhook receivers |

---

### 2. Metric Pipeline

| Component | Tech | Location |
|-----------|------|----------|
| Raw storage | **Python** | `DeviceMetrics` model |
| Aggregation | **Python** | `MetricsAggregationService` |
| Time-series query | **Python** | `/metrics/*` API |

✅ **Keep in Python** - SQL aggregation, pandas-like operations

---

### 3. Rule Engine

| Component | Tech | Location |
|-----------|------|----------|
| Policy evaluation | **Python** | `policy/engine/` |
| Trigger detection | **Python** | `policy/engine/conditions.py` |
| ML anomaly | **Python** | `analytics/services/anomaly_service.py` |

✅ **Keep in Python** - Complex logic, ML integration

---

### 4. Event & Incident

| Component | Tech | Location |
|-----------|------|----------|
| Alert storage | **Python** | `MonitoringAlert` model |
| Webhook receiver | **Python** | `zabbix.py` webhook endpoint |
| Audit logging | **Python** | `audit_service.py` |

✅ **Keep in Python** - DB transactions, business rules

---

### 5. Discovery & Topology

| Component | Tech | Location | Reason |
|-----------|------|----------|--------|
| IP Range Scan | **Go** | `go_engine/` (NEW) | Fast concurrent scan |
| LLDP Discovery | **Go** | `go_engine/` (NEW) | Network protocol |
| ARP Table | **Go** | `go_engine/` (NEW) | Low-level access |
| Topology Graph | **Python** | `topology/services/` | Business logic |

🔵 **Move discovery workers to Go**

---

### 6. Notification

| Component | Tech | Location |
|-----------|------|----------|
| Email | **Python** | `core/messaging/email.py` |
| Webhook | **Python** | `integrations/notification/` |
| Telegram/Slack | **Python** | (NEW) |

✅ **Keep in Python** - Template rendering, retry logic

---

### 7. Frontend Dashboard

| Component | Tech | Location |
|-----------|------|----------|
| Dashboard | **Next.js** | `frontend/src/app/dashboard/` |
| Charts | **Next.js** | `frontend/src/components/charts/` |
| Monitoring Page | **Next.js** | `frontend/src/app/monitoring/` (NEW) |

---

## Summary: Tech Stack by Module

| Module | Python | Go | Rust |
|--------|--------|-----|------|
| NetFlow Collector | - | - | ✅ |
| SNMP Collector | - | ✅ | - |
| Zabbix Sync | - | ✅ | - |
| CoA Handler | - | ✅ | - |
| Metrics API | ✅ | - | - |
| Aggregation | ✅ | - | - |
| Rule Engine | ✅ | - | - |
| ML Analytics | ✅ | - | - |
| Notification | ✅ | - | - |
| Discovery | - | ✅ | - |
| Topology Graph | ✅ | - | - |
| REST API | ✅ | - | - |

---

## Priority Roadmap

### Phase 1 (Done) ✅
Python: Metrics models, API, aggregation

### Phase 2 (Current)
- **Python**: ML anomaly detection
- **Next.js**: Monitoring dashboard

### Phase 3 (Next)
- **Go**: Discovery worker (IP scan, LLDP)
- **Go**: Enhanced Zabbix collector

### Phase 4 (Future)
- **Rust**: Enhanced NetFlow analytics
- **Python**: RCA engine

---

_Architecture: Python (orchestration) + Go (network) + Rust (performance)_

