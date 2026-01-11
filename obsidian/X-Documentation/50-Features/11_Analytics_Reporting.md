# Fitur: Analytics & Reporting

> **Versi Dokumen**: 1.0.0 | **Pembaruan Terakhir**: Januari 2026
> **Modul Backend**: `app/domains/analytics/`
> **Status**: Production Ready

---

## 1. Overview

### 1.1 Tujuan Bisnis
Modul Analytics menyediakan insight mendalam tentang penggunaan jaringan, performa infrastruktur, dan metrik bisnis untuk pengambilan keputusan berbasis data.

### 1.2 Kapabilitas Utama
- ✅ Dashboard real-time dengan widget dinamis
- ✅ Traffic analytics (bandwidth usage, top talkers)
- ✅ User analytics (active users, usage patterns)
- ✅ Device health analytics
- ✅ Revenue & billing reports
- ✅ Custom report builder
- ✅ Scheduled report delivery
- ✅ Data export (CSV, PDF)
- ✅ Historical data retention & aggregation
- ✅ **Adaptive Anomaly Detection** (Holt-Winters forecasting)

---

## 2. Arsitektur

### 2.1 Diagram Analytics System
```
┌─────────────────────────────────────────────────────────────────┐
│                    ANALYTICS DOMAIN                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐    ┌──────────────────────────────────────┐   │
│  │Analytics API │───▶│       Analytics Service               │   │
│  │/api/analytics│    │ ┌────────────┐  ┌────────────────┐   │   │
│  └──────────────┘    │ │ Aggregator │  │ Report Builder │   │   │
│                      │ └────────────┘  └────────────────┘   │   │
│                      └──────────────────────────────────────┘   │
│                                    │                             │
│              ┌─────────────────────┼─────────────────────┐      │
│              ▼                     ▼                     ▼      │
│      ┌─────────────┐       ┌─────────────┐       ┌──────────┐  │
│      │ Raw Tables  │       │ Aggregated  │       │ Cached   │  │
│      │ (radacct,   │       │ (daily,     │       │ (Redis)  │  │
│      │  netflow)   │       │  hourly)    │       │          │  │
│      └─────────────┘       └─────────────┘       └──────────┘  │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
                              │
                              ▼
                      ┌───────────────┐
                      │   Frontend    │
                      │  (ECharts,    │
                      │   Recharts)   │
                      └───────────────┘
```

### 2.2 Komponen
| Komponen | Lokasi | Fungsi |
| :--- | :--- | :--- |
| **DashboardWidget** | `analytics/models/widget.py` | Widget configuration |
| **Report Model** | `analytics/models/report.py` | Report definition |
| **DailyUsage** | `analytics/models/daily_usage.py` | Aggregated usage |
| **AggregationService** | `analytics/services/aggregation.py` | Data aggregation jobs |
| **ReportService** | `analytics/services/report.py` | Report generation |
| **DashboardService** | `analytics/services/dashboard.py` | Dashboard data |

---

## 3. Model Data

### 3.1 Aggregation Tables
```mermaid
erDiagram
    radacct ||--o{ analytics_user_daily_usage : "aggregated to"
    netflow_raw ||--o{ analytics_traffic_hourly : "aggregated to"

    analytics_user_daily_usage {
        bigint id PK
        date usage_date
        string username
        bigint download_bytes
        bigint upload_bytes
        int session_count
        int total_time_seconds
    }

    analytics_traffic_hourly {
        bigint id PK
        timestamp hour_start
        inet src_subnet
        inet dst_subnet
        bigint total_bytes
        bigint packet_count
        float avg_latency_ms
    }

    analytics_device_metrics {
        bigint id PK
        int device_id FK
        timestamp recorded_at
        float cpu_percent
        float memory_percent
        float interface_util_percent
    }

    dashboard_widgets {
        int id PK
        string name
        string widget_type "chart, stat, table, map"
        jsonb config
        boolean is_public
        int created_by FK
    }

    scheduled_reports {
        int id PK
        string name
        string frequency "daily, weekly, monthly"
        jsonb filters
        string output_format "pdf, csv, excel"
        string[] recipients
        datetime last_run
    }
```

### 3.2 Widget Types
| Type | Deskripsi | Config Example |
| :--- | :--- | :--- |
| `line_chart` | Time series data | `{ metric: "bandwidth", period: "7d" }` |
| `bar_chart` | Comparison data | `{ dimension: "department", metric: "usage" }` |
| `pie_chart` | Distribution | `{ dimension: "device_type" }` |
| `stat_card` | Single value | `{ metric: "active_users" }` |
| `table` | Tabular data | `{ columns: [...], limit: 10 }` |
| `geo_map` | Geographic data | `{ layer: "traffic_heatmap" }` |

---

## 4. API Endpoints

### 4.1 Dashboard & Widgets
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/analytics/dashboard` | Authenticated | Get user's dashboard |
| `GET` | `/api/v1/analytics/widgets/{id}/data` | Authenticated | Get widget data |
| `POST` | `/api/v1/analytics/widgets` | `analytics:manage` | Create widget |
| `PUT` | `/api/v1/analytics/widgets/{id}` | `analytics:manage` | Update widget |

### 4.2 Reports
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/analytics/reports` | `report:read` | List reports |
| `POST` | `/api/v1/analytics/reports` | `report:create` | Create report |
| `GET` | `/api/v1/analytics/reports/{id}/generate` | `report:read` | Generate report |
| `GET` | `/api/v1/analytics/reports/{id}/download` | `report:read` | Download report |

### 4.3 Metrics & Stats
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/analytics/traffic` | `analytics:read` | Traffic summary |
| `GET` | `/api/v1/analytics/users/top` | `analytics:read` | Top users by usage |
| `GET` | `/api/v1/analytics/devices/health` | `analytics:read` | Device health summary |
| `GET` | `/api/v1/analytics/revenue` | `analytics:read` | Revenue metrics |

### 4.4 Request Examples

**Get Traffic Summary**
```http
GET /api/v1/analytics/traffic?period=7d&granularity=hourly
```

**Response**
```json
{
  "period": {
    "start": "2025-12-28T00:00:00Z",
    "end": "2026-01-04T00:00:00Z"
  },
  "summary": {
    "total_download_gb": 1523.45,
    "total_upload_gb": 234.67,
    "peak_bandwidth_mbps": 945.2,
    "avg_bandwidth_mbps": 342.1
  },
  "series": [
    { "timestamp": "2025-12-28T00:00:00Z", "download_mb": 12345, "upload_mb": 2345 },
    { "timestamp": "2025-12-28T01:00:00Z", "download_mb": 11234, "upload_mb": 2134 }
  ]
}
```

**Generate Revenue Report**
```http
POST /api/v1/analytics/reports
Content-Type: application/json

{
  "name": "Monthly Revenue Report",
  "type": "revenue",
  "period": {
    "start": "2025-12-01",
    "end": "2025-12-31"
  },
  "group_by": ["package", "reseller"],
  "output_format": "pdf"
}
```

---

## 5. Alur Kerja (Workflow)

### 5.1 Data Aggregation Flow
```mermaid
sequenceDiagram
    participant Scheduler as APScheduler
    participant Agg as AggregationService
    participant Raw as Raw Tables
    participant Agg_T as Aggregated Tables
    participant Cache as Redis

    Note over Scheduler: Every hour at :05
    Scheduler->>Agg: Trigger hourly aggregation
    Agg->>Raw: SELECT from radacct WHERE hour = previous
    Raw-->>Agg: Raw records
    Agg->>Agg: Calculate SUM, AVG, COUNT
    Agg->>Agg_T: INSERT INTO analytics_*_hourly
    Agg->>Cache: Update dashboard cache
    Agg-->>Scheduler: Done

    Note over Scheduler: Every day at 02:00
    Scheduler->>Agg: Trigger daily aggregation
    Agg->>Agg_T: SELECT from hourly WHERE date = yesterday
    Agg_T-->>Agg: Hourly records
    Agg->>Agg: Roll up to daily
    Agg->>Agg_T: INSERT INTO analytics_*_daily
```

### 5.2 Report Generation Flow
```mermaid
sequenceDiagram
    actor Admin
    participant API as Backend API
    participant Svc as ReportService
    participant DB as PostgreSQL
    participant PDF as PDF Generator

    Admin->>API: POST /reports/{id}/generate
    API->>Svc: Generate report
    Svc->>DB: Query aggregated data
    DB-->>Svc: Data
    Svc->>Svc: Apply filters & calculations
    Svc->>PDF: Render template with data
    PDF-->>Svc: PDF bytes
    Svc->>DB: Store report file reference
    Svc-->>API: Report ready
    API-->>Admin: Download URL
```

### 5.3 Adaptive Anomaly Detection Flow

```mermaid
sequenceDiagram
    participant Svc as AnomalyService
    participant DB as TimescaleDB
    participant ML as AdaptiveForecaster
    participant Alert as AlertService

    Svc->>DB: Fetch historical hourly usage (min 48h)
    DB-->>Svc: Time-series data
    Svc->>ML: Initialize (alpha, beta, gamma)
    ML->>ML: Triple Exponential Smoothing
    ML-->>Svc: Forecasted values + Confidence levels
    Svc->>Svc: Detect Anomaly (Actual vs Forecast)
    alt Anomaly Detected
        Svc->>Alert: Trigger "Predicted Traffic Spike/Dip"
    end
```

---

## 6. Integrasi dengan Modul Lain

| Modul | Tipe Integrasi | Deskripsi |
| :--- | :--- | :--- |
| **RADIUS** | Data Source | radacct untuk usage stats |
| **Traffic (NetFlow)** | Data Source | Flow data untuk traffic analysis |
| **Billing** | Data Source | Transaction data untuk revenue |
| **Topology** | Data Source | Device metrics untuk health |
| **Identity** | Data Source | User data untuk user analytics |

---

## 7. Konfigurasi

### 7.1 Environment Variables
```env
# Aggregation Settings
AGGREGATION_HOURLY_ENABLED=true
AGGREGATION_DAILY_ENABLED=true
AGGREGATION_RETENTION_DAYS_RAW=90
AGGREGATION_RETENTION_DAYS_HOURLY=365
AGGREGATION_RETENTION_DAYS_DAILY=1825  # 5 years

# Report Settings
REPORT_PDF_GENERATOR=weasyprint
REPORT_STORAGE_PATH=/data/reports
REPORT_MAX_SIZE_MB=50

# Cache Settings
DASHBOARD_CACHE_TTL_SECONDS=60
```

---

## 8. Troubleshooting

| Masalah | Penyebab | Solusi |
| :--- | :--- | :--- |
| Dashboard kosong | Cache expired dan aggregation gagal | Check aggregation job logs |
| Report generation timeout | Query terlalu besar | Kurangi period atau tambah index |
| Data tidak akurat | Aggregation failed | Re-run aggregation untuk period tertentu |
| Top users tidak update | Cache belum invalidate | Force refresh cache |
