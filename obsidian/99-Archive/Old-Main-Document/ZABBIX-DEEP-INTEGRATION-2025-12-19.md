# Zabbix Deep Integration - 2025-12-19

## Summary

Complete Zabbix integration with time-series metrics, bandwidth analytics, and peak detection.

---

## Architecture

```mermaid
flowchart TB
    subgraph "Collection"
        ZS[Zabbix Server] --> GO[Go Engine]
        GO -->|5 min| DB[(PostgreSQL)]
    end

    subgraph "Aggregation"
        DB --> TASK[Aggregation Tasks]
        TASK -->|hourly/daily| AGG[metrics_aggregates]
    end

    subgraph "API"
        AGG --> API[FastAPI]
        API --> FE[Frontend Dashboard]
    end
```

---

## Database Models

### DeviceMetrics (Time-Series)
| Field | Type | Description |
|-------|------|-------------|
| time | timestamp | Measurement time |
| device_id | int | FK to nas |
| bytes_in/out | bigint | Traffic bytes |
| speed_in/out | bigint | Current speed (bps) |
| cpu_percent | float | CPU usage |
| client_count | int | Connected clients |

### MetricsAggregate (Statistics)
| Field | Type | Description |
|-------|------|-------------|
| period_type | enum | hour/day/week/month/year |
| speed_in_min/max/avg | int/float | Speed statistics |
| peak_in_time | timestamp | When peak occurred |
| total_bytes_in/out | bigint | Period totals |
| sample_count | int | Data points aggregated |

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/metrics/{id}/aggregates` | Get min/max/avg by period |
| GET | `/metrics/{id}/peaks` | Get peak speeds with times |
| GET | `/metrics/top-bandwidth` | Top devices by bandwidth |
| GET | `/metrics/summary` | Overall metrics summary |

---

## Scheduled Tasks

| Task | Schedule | Function |
|------|----------|----------|
| aggregate_hourly | Every hour at :05 | Aggregate last hour |
| aggregate_daily | Daily at 00:15 | Aggregate last day |
| aggregate_weekly | Monday 01:00 | Aggregate last week |
| aggregate_monthly | 1st of month 02:00 | Aggregate last month |

---

## File Summary

| File | Lines | Purpose |
|------|-------|---------|
| `monitoring_model.py` | +150 | DeviceMetrics, MetricsAggregate |
| `metrics_aggregation_service.py` | 260 | Aggregation logic |
| `metrics.py` | 280 | API endpoints |
| `metrics_aggregation.py` | 130 | Scheduled tasks |

---

## Integration Points

1. **Zabbix → Go Engine** - Collect metrics every 5 min
2. **Go Engine → PostgreSQL** - Store in DeviceMetrics
3. **TaskIQ → Aggregation** - Hourly/daily aggregation
4. **API → Frontend** - Real-time dashboard

---

_See: [06-ZABBIX-FEATURES.md](./02-ARCHITECTURE/06-ZABBIX-FEATURES.md) for complete feature list_
