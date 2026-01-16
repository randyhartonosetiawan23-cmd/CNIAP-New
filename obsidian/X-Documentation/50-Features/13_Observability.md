# Fitur: Observability (Observabilitas Sistem)

> **Versi Dokumen**: 1.0.0 | **Pembaruan Terakhir**: Januari 2026
> **Stack**: OpenTelemetry, Prometheus, Grafana, Loki
> **Status**: Production Ready

---

## 1. Overview

### 1.1 Tujuan Bisnis
Observability menyediakan visibilitas komprehensif terhadap kesehatan dan performa sistem CNIAP:
- **Logging**: Centralized log aggregation dan searching
- **Metrics**: Time-series metrics collection dan alerting
- **Tracing**: Distributed tracing untuk request flow
- **Alerting**: Proactive alerting dan notification

### 1.2 Kapabilitas Utama
- ✅ Structured logging (JSON format)
- ✅ Prometheus metrics exposition
- ✅ OpenTelemetry distributed tracing
- ✅ Grafana dashboards
- ✅ Loki log aggregation
- ✅ Multi-channel alerting
- ✅ SLA monitoring
- ✅ Error tracking dan correlation

---

## 2. Arsitektur

### 2.1 Observability Stack
```
┌─────────────────────────────────────────────────────────────────┐
│                     CNIAP OBSERVABILITY STACK                    │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   Applications                    Collectors                     │
│  ┌─────────────┐              ┌─────────────────────────────┐   │
│  │  Backend    │──metrics────>│     Prometheus              │   │
│  │  (Python)   │──traces─────>│     (Scrape /metrics)       │   │
│  │             │──logs───────>│                             │   │
│  └─────────────┘              └─────────────────────────────┘   │
│  ┌─────────────┐              ┌─────────────────────────────┐   │
│  │  Go Engine  │──metrics────>│     Prometheus              │   │
│  │             │──traces─────>│                             │   │
│  │             │──logs───────>│                             │   │
│  └─────────────┘              └─────────────────────────────┘   │
│  ┌─────────────┐              ┌─────────────────────────────┐   │
│  │Rust Engine  │──metrics────>│     Prometheus              │   │
│  │             │──traces─────>│                             │   │
│  │             │──logs───────>│                             │   │
│  └─────────────┘              └─────────────────────────────┘   │
│  ┌─────────────┐              ┌─────────────────────────────┐   │
│  │  Frontend   │──logs───────>│     Loki                    │   │
│  │  (Next.js)  │              │     (Log aggregation)       │   │
│  └─────────────┘              └─────────────────────────────┘   │
│                                                                  │
│   Storage & Visualization                                        │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                                                              ││
│  │  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐  ││
│  │  │  Prometheus  │  │    Loki      │  │     Tempo         │  ││
│  │  │  (Metrics)   │  │   (Logs)     │  │    (Traces)       │  ││
│  │  │  15d retain  │  │  30d retain  │  │   7d retain       │  ││
│  │  └──────┬───────┘  └──────┬───────┘  └────────┬──────────┘  ││
│  │         │                 │                   │              ││
│  │         └─────────────────┼───────────────────┘              ││
│  │                           ▼                                  ││
│  │                  ┌─────────────────┐                         ││
│  │                  │     Grafana     │                         ││
│  │                  │  (Dashboards)   │                         ││
│  │                  └─────────────────┘                         ││
│  │                                                              ││
│  └──────────────────────────────────────────────────────────────┘│
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 2.2 Three Pillars of Observability
```
           ┌─────────────────────────────────────────┐
           │         OBSERVABILITY                   │
           └─────────────────────────────────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        ▼                  ▼                  ▼
  ┌───────────┐     ┌───────────┐      ┌───────────┐
  │  METRICS  │     │   LOGS    │      │  TRACES   │
  │           │     │           │      │           │
  │ "What is  │     │ "What     │      │ "Why is   │
  │ happening │     │ happened" │      │ it slow?" │
  │ now?"     │     │           │      │           │
  └───────────┘     └───────────┘      └───────────┘
       │                  │                  │
       ▼                  ▼                  ▼
  Prometheus           Loki              Tempo
```

---

## 3. Logging

### 3.1 Log Format (Structured JSON)
```json
{
  "timestamp": "2026-01-08T10:30:00.123456Z",
  "level": "INFO",
  "logger": "app.domains.identity.services",
  "message": "User login successful",
  "trace_id": "abc123def456",
  "span_id": "789ghi012",
  "service": "cniap-backend",
  "environment": "production",
  "context": {
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "username": "john.doe",
    "ip_address": "10.0.1.50",
    "user_agent": "Mozilla/5.0..."
  }
}
```

### 3.2 Log Levels
| Level | Penggunaan | Contoh |
| :--- | :--- | :--- |
| `DEBUG` | Development debugging | Variable values, flow tracing |
| `INFO` | Normal operations | User login, job completed |
| `WARNING` | Potential issues | High memory, slow query |
| `ERROR` | Error occurred | Exception, validation failed |
| `CRITICAL` | System failure | Database down, service crash |

### 3.3 Python Logging Configuration
```python
# backend/app/core/logging.py

import structlog
from opentelemetry import trace

def configure_logging():
    structlog.configure(
        processors=[
            structlog.stdlib.add_log_level,
            structlog.stdlib.add_logger_name,
            structlog.processors.TimeStamper(fmt="iso"),
            add_trace_context,  # Add trace_id, span_id
            structlog.processors.JSONRenderer()
        ],
        wrapper_class=structlog.stdlib.BoundLogger,
        context_class=dict,
        logger_factory=structlog.stdlib.LoggerFactory(),
    )

def add_trace_context(logger, method_name, event_dict):
    span = trace.get_current_span()
    if span.is_recording():
        ctx = span.get_span_context()
        event_dict["trace_id"] = format(ctx.trace_id, "032x")
        event_dict["span_id"] = format(ctx.span_id, "016x")
    return event_dict
```

### 3.4 Loki Query Examples
```logql
# Error logs in last hour
{service="cniap-backend"} |= "ERROR" | json

# Login failures by user
{service="cniap-backend"} | json | message="Login failed" | line_format "{{.context_username}}"

# Slow requests (> 1s)
{service="cniap-backend"} | json | duration > 1000

# Errors with trace correlation
{service="cniap-backend"} |= "ERROR" | json | trace_id != ""
```

---

## 4. Metrics

### 4.1 Metric Types
| Type | Penggunaan | Contoh |
| :--- | :--- | :--- |
| Counter | Monotonically increasing | Requests total, errors total |
| Gauge | Point-in-time value | Active connections, memory usage |
| Histogram | Distribution of values | Request duration, response size |
| Summary | Similar to histogram | Percentiles (p50, p95, p99) |

### 4.2 Standard Metrics (Backend)
```python
# backend/app/core/metrics.py

from prometheus_client import Counter, Histogram, Gauge

# HTTP Metrics
http_requests_total = Counter(
    'http_requests_total',
    'Total HTTP requests',
    ['method', 'endpoint', 'status']
)

http_request_duration_seconds = Histogram(
    'http_request_duration_seconds',
    'HTTP request latency',
    ['method', 'endpoint'],
    buckets=[0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0]
)

# Business Metrics
active_sessions = Gauge(
    'cniap_active_sessions_total',
    'Number of active user sessions'
)

auth_attempts_total = Counter(
    'cniap_auth_attempts_total',
    'Authentication attempts',
    ['method', 'result']
)

# System Metrics
db_pool_connections = Gauge(
    'cniap_db_pool_connections',
    'Database connection pool status',
    ['state']  # active, idle, waiting
)
```

### 4.3 Key Metrics Dashboard
| Metric | Query | Alert Threshold |
| :--- | :--- | :--- |
| Request Rate | `rate(http_requests_total[5m])` | - |
| Error Rate | `rate(http_requests_total{status=~"5.."}[5m])` | > 1% |
| P99 Latency | `histogram_quantile(0.99, http_request_duration_seconds)` | > 2s |
| Active Sessions | `cniap_active_sessions_total` | - |
| DB Connections | `cniap_db_pool_connections{state="active"}` | > 80% pool |

### 4.4 Prometheus Scrape Config
```yaml
# prometheus.yml
scrape_configs:
  - job_name: 'cniap-backend'
    static_configs:
      - targets: ['backend:8000']
    metrics_path: /metrics
    scrape_interval: 15s
    
  - job_name: 'cniap-go-engine'
    static_configs:
      - targets: ['go-engine:9090']
    metrics_path: /metrics
    scrape_interval: 15s
    
  - job_name: 'cniap-rust-engine'
    static_configs:
      - targets: ['rust-engine:9091']
    metrics_path: /metrics
    scrape_interval: 15s
```

---

## 5. Distributed Tracing

### 5.1 OpenTelemetry Setup
```python
# backend/app/core/tracing.py

from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor
from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor

def configure_tracing(app):
    # Setup provider
    provider = TracerProvider()
    processor = BatchSpanProcessor(
        OTLPSpanExporter(endpoint="tempo:4317", insecure=True)
    )
    provider.add_span_processor(processor)
    trace.set_tracer_provider(provider)
    
    # Auto-instrument
    FastAPIInstrumentor.instrument_app(app)
    SQLAlchemyInstrumentor().instrument()
    HTTPXClientInstrumentor().instrument()
```

### 5.2 Custom Spans
```python
from opentelemetry import trace

tracer = trace.get_tracer(__name__)

async def process_payment(order_id: str):
    with tracer.start_as_current_span("process_payment") as span:
        span.set_attribute("order.id", order_id)
        
        with tracer.start_as_current_span("validate_payment"):
            # Validation logic
            pass
        
        with tracer.start_as_current_span("charge_card"):
            # Charging logic
            span.set_attribute("payment.amount", 100.00)
            span.set_attribute("payment.currency", "IDR")
```

### 5.3 Trace Propagation
```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│ Frontend │───>│ Backend  │───>│Go Engine │───>│Rust Engine│
│          │    │          │    │          │    │          │
│ trace_id │───>│ trace_id │───>│ trace_id │───>│ trace_id │
│ span_id  │    │ span_id  │    │ span_id  │    │ span_id  │
└──────────┘    └──────────┘    └──────────┘    └──────────┘

Headers: traceparent, tracestate (W3C Trace Context)
```

---

## 6. Alerting

### 6.1 Alert Rules (Prometheus)
```yaml
# alerts/rules.yml
groups:
  - name: cniap_alerts
    rules:
      - alert: HighErrorRate
        expr: |
          rate(http_requests_total{status=~"5.."}[5m]) 
          / rate(http_requests_total[5m]) > 0.01
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "High error rate detected"
          description: "Error rate is {{ $value | humanizePercentage }}"
          
      - alert: HighLatency
        expr: |
          histogram_quantile(0.99, 
            rate(http_request_duration_seconds_bucket[5m])
          ) > 2
        for: 10m
        labels:
          severity: warning
        annotations:
          summary: "High P99 latency"
          description: "P99 latency is {{ $value }}s"
          
      - alert: DatabaseConnectionsHigh
        expr: |
          cniap_db_pool_connections{state="active"} 
          / cniap_db_pool_connections_max > 0.8
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "Database connection pool nearly exhausted"
```

### 6.2 Alertmanager Configuration
```yaml
# alertmanager.yml
global:
  smtp_smarthost: 'smtp.campus.edu:587'
  smtp_from: 'alerts@cniap.campus.edu'

route:
  group_by: ['alertname', 'severity']
  group_wait: 30s
  group_interval: 5m
  repeat_interval: 4h
  receiver: 'default'
  routes:
    - match:
        severity: critical
      receiver: 'critical-alerts'
    - match:
        severity: warning
      receiver: 'warning-alerts'

receivers:
  - name: 'default'
    email_configs:
      - to: 'ops-team@campus.edu'
        
  - name: 'critical-alerts'
    email_configs:
      - to: 'ops-team@campus.edu'
    slack_configs:
      - api_url: 'https://hooks.slack.com/...'
        channel: '#alerts-critical'
    pagerduty_configs:
      - routing_key: 'xxx'
        
  - name: 'warning-alerts'
    slack_configs:
      - api_url: 'https://hooks.slack.com/...'
        channel: '#alerts-warning'
```

### 6.3 Alert Severity Matrix
| Severity | Response Time | Notification | Escalation |
| :--- | :--- | :--- | :--- |
| Critical | < 15 min | SMS, Slack, PagerDuty | Immediate |
| High | < 1 hour | Slack, Email | 30 minutes |
| Warning | < 4 hours | Slack | 2 hours |
| Info | Next business day | Email | - |

---

## 7. Grafana Dashboards

### 7.1 Available Dashboards
| Dashboard | Purpose | Refresh |
| :--- | :--- | :--- |
| Overview | System health summary | 30s |
| API Performance | Latency, throughput, errors | 15s |
| Database | Queries, connections, slow queries | 30s |
| Infrastructure | CPU, memory, disk, network | 15s |
| Security | Auth attempts, anomalies | 1m |
| Business | Active users, sessions, transactions | 1m |

### 7.2 Dashboard JSON Example
```json
{
  "dashboard": {
    "title": "CNIAP Overview",
    "panels": [
      {
        "title": "Request Rate",
        "type": "graph",
        "targets": [
          {
            "expr": "sum(rate(http_requests_total[5m]))",
            "legendFormat": "Requests/sec"
          }
        ]
      },
      {
        "title": "Error Rate",
        "type": "stat",
        "targets": [
          {
            "expr": "sum(rate(http_requests_total{status=~\"5..\"}[5m])) / sum(rate(http_requests_total[5m])) * 100"
          }
        ],
        "thresholds": [
          {"value": 0, "color": "green"},
          {"value": 1, "color": "yellow"},
          {"value": 5, "color": "red"}
        ]
      }
    ]
  }
}
```

---

## 8. SLA Monitoring

### 8.1 SLA Definitions
| Service | Target | Measurement |
| :--- | :--- | :--- |
| API Availability | 99.9% | Uptime per month |
| API Latency (P99) | < 2s | Response time |
| Error Rate | < 0.1% | 5xx responses |
| Auth Service | 99.99% | Login success rate |

### 8.2 SLA Dashboard Metrics
```promql
# Availability (30 days)
1 - (
  sum(increase(http_requests_total{status=~"5.."}[30d]))
  / sum(increase(http_requests_total[30d]))
)

# Error Budget Remaining
(
  1 - (sum(increase(http_requests_total{status=~"5.."}[30d])) / sum(increase(http_requests_total[30d])))
) - 0.999  # 99.9% SLA target
```

---

## 9. Error Tracking

### 9.1 Error Correlation
```python
# Correlate errors with trace_id
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    span = trace.get_current_span()
    trace_id = format(span.get_span_context().trace_id, "032x")
    
    logger.error(
        "Unhandled exception",
        exc_info=exc,
        trace_id=trace_id,
        path=request.url.path,
        method=request.method,
    )
    
    return JSONResponse(
        status_code=500,
        content={
            "error": "Internal server error",
            "trace_id": trace_id,  # Return for debugging
        }
    )
```

### 9.2 Error Aggregation
```logql
# Top errors by type
{service="cniap-backend"} 
| json 
| level="ERROR" 
| line_format "{{.exc_type}}" 
| count by (exc_type)
```

---

## 10. Health Checks

### 10.1 Endpoints
```
GET /health         # Basic health
GET /health/live    # Liveness (for K8s)
GET /health/ready   # Readiness (for K8s)
GET /metrics        # Prometheus metrics
```

### 10.2 Health Check Implementation
```python
# backend/app/api/health.py

@router.get("/health")
async def health_check(db: AsyncSession = Depends(get_db)):
    checks = {
        "database": await check_database(db),
        "redis": await check_redis(),
        "rabbitmq": await check_rabbitmq(),
    }
    
    status = "healthy" if all(checks.values()) else "unhealthy"
    
    return {
        "status": status,
        "timestamp": datetime.utcnow().isoformat(),
        "version": settings.VERSION,
        "checks": checks,
    }
```

---

## 11. Retention Policies

### 11.1 Data Retention
| Data Type | Hot Storage | Warm Storage | Cold Storage |
| :--- | :--- | :--- | :--- |
| Metrics (Prometheus) | 15 days | - | - |
| Logs (Loki) | 7 days | 30 days | 90 days |
| Traces (Tempo) | 7 days | - | - |
| Alerts | 30 days | 1 year | - |

### 11.2 Storage Sizing
```
Metrics: ~50 MB/day → 750 MB (15 days)
Logs: ~500 MB/day → 15 GB (30 days)
Traces: ~200 MB/day → 1.4 GB (7 days)

Total: ~20 GB for observability data
```

---

## 12. Best Practices

### 12.1 Logging Best Practices
- ✅ Use structured logging (JSON)
- ✅ Include trace_id in all logs
- ✅ Log at appropriate levels
- ✅ Don't log sensitive data (passwords, tokens)
- ✅ Use context fields, not string interpolation

### 12.2 Metrics Best Practices
- ✅ Use consistent naming (snake_case)
- ✅ Add meaningful labels
- ✅ Don't use high-cardinality labels
- ✅ Use histograms for latencies
- ✅ Document all custom metrics

### 12.3 Tracing Best Practices
- ✅ Propagate context across services
- ✅ Add meaningful span attributes
- ✅ Keep span names consistent
- ✅ Sample appropriately in production
- ✅ Correlate traces with logs

---

## 13. Referensi Terkait

- [[10_Traffic_Analysis]] - Traffic metrics
- [[12_AI_Anomaly_Detection]] - Anomaly alerts
- [[16_Security_Features]] - Security logging
- [[14_System_Configuration]] - Config monitoring
