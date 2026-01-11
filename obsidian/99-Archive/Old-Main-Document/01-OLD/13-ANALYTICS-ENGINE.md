# 🧠 Analytics Engine - Network Intelligence Module

## 1. Vision & Goals

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                              │
│   ANALYTICS ENGINE - NETWORK INTELLIGENCE MODULE                            │
│                                                                              │
│   ═══════════════════════════════════════════════════════════════════════   │
│                                                                              │
│   Vision: Transform raw network telemetry into actionable intelligence      │
│           for proactive network management and anomaly detection.           │
│                                                                              │
│   8 Analysis Categories:                                                     │
│   1. Traffic & Usage Analysis                                               │
│   2. WiFi / AP Quality Analysis                                             │
│   3. User & Device Behavior Analysis                                        │
│   4. Security & Auth Analysis                                               │
│   5. Availability & SLA Analysis                                            │
│   6. Capacity Planning & Forecasting                                        │
│   7. Policy & User Experience Analysis                                      │
│   8. Prioritized Implementation Roadmap                                     │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1.1 Alignment dengan KPIs

| KPI Reference                  | Analytics Contribution                 |
| ------------------------------ | -------------------------------------- |
| KPI-SEC-01 (Auth Success Rate) | Gagal login & brute-force detection    |
| KPI-SYS-03 (Concurrent Users)  | Capacity forecasting & trend analysis  |
| KPI-SYS-01 (System Uptime)     | AP/NAS uptime analysis, SLA metrics    |
| KPI-OPS-04 (Cache Hit Rate)    | User behavior profiling untuk optimasi |
| Security Incidents             | Suspicious traffic pattern detection   |

---

## 2. Analysis Categories Overview

### Priority Legend

| Symbol | Priority     | Description                          |
| ------ | ------------ | ------------------------------------ |
| 🟥     | **Wajib**    | Critical untuk operasional NMS       |
| 🟧     | **Menengah** | Sangat berguna, fitur "Intelligence" |
| 🟩     | **Bonus**    | Advanced / Research level            |

### 2.1 Complete Analysis Matrix

```mermaid
mindmap
    root((Network Intelligence))
        Traffic & Usage 🟥
            Per User Usage
            Per AP/NAS/VLAN
            Peak Hours Pattern
        WiFi Quality 🟥
            AP Health
            AP Ranking Score
        User Behavior 🟧
            User Profiling
            Device Behavior
        Security 🟥
            Failed Login
            Suspicious Traffic
        Availability 🟥
            Uptime/Downtime
            Event Correlation
        Capacity 🟧
            Traffic Forecast
            Growth per Location
        Policy & UX 🟧
            Config Before/After
            UX Proxy Score
```

---

## 3. Detailed Analysis Specifications

### 3.1 Traffic & Usage Analysis (🟥 Wajib)

#### 3.1.1 Per User Usage (Daily/Hourly)

| Aspect                  | Detail                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| **Apa yang dianalisis** | Total upload/download per user per hari/jam, jumlah sesi, rata-rata durasi, pola jam aktif |
| **Tujuan**              | Identifikasi heavy user, dasar QoS/shaping, prioritas bandwidth                            |
| **Data Source**         | `radacct` (start_time, stop_time, bytes_in, bytes_out, username)                           |
| **Analytics Method**    | Deskriptif (mean, p95, top N), Anomaly scoring (IsolationForest)                           |
| **Output Table**        | `analytics_user_daily_usage`, `analytics_user_anomaly`                                     |

**Feature Engineering:**

```python
# Extracted features per user per day
features = {
    "total_upload_bytes": "SUM(acctinputoctets)",
    "total_download_bytes": "SUM(acctoutputoctets)",
    "session_count": "COUNT(*)",
    "avg_session_duration_sec": "AVG(acctsessiontime)",
    "unique_nas_count": "COUNT(DISTINCT nasipaddress)",
    "active_hours_count": "COUNT(DISTINCT EXTRACT(hour FROM acctstarttime))",
    "rolling_mean_7d": "rolling window calculation",
    "rolling_std_7d": "rolling window calculation",
    "download_to_mean_ratio": "today / rolling_mean",
}
```

---

#### 3.1.2 Per AP / NAS / VLAN Usage

| Aspect                  | Detail                                                                  |
| ----------------------- | ----------------------------------------------------------------------- |
| **Apa yang dianalisis** | Traffic total per AP/NAS/VLAN per jam/hari, jumlah klien                |
| **Tujuan**              | Identifikasi AP bottleneck, VLAN padat, NAS overload, capacity planning |
| **Data Source**         | `radacct`, `ap_stats_hourly`, `netflow_agg_hourly`                      |
| **Analytics Method**    | Time-series agregasi, perbandingan antar AP/VLAN                        |
| **Output Table**        | `analytics_ap_hourly_stats`, `analytics_vlan_daily_stats`               |

---

#### 3.1.3 Peak Hours & Pattern

| Aspect                  | Detail                                                                |
| ----------------------- | --------------------------------------------------------------------- |
| **Apa yang dianalisis** | Jam puncak per gedung/SSID/VLAN, pattern harian/mingguan              |
| **Tujuan**              | Scheduling maintenance, upgrade planning, kebijakan sesuai pola nyata |
| **Data Source**         | `radacct`, `ap_stats_hourly`                                          |
| **Analytics Method**    | Group by hour-of-day, day-of-week, heatmap aktivitas                  |
| **Output Table**        | `analytics_peak_patterns`                                             |

---

### 3.2 WiFi / AP Quality Analysis (🟥 Wajib)

#### 3.2.1 AP Health Metrics

| Aspect                  | Detail                                                             |
| ----------------------- | ------------------------------------------------------------------ |
| **Apa yang dianalisis** | client_count, error_rate, retransmit, reassociation per AP per jam |
| **Tujuan**              | Deteksi AP overload, frequent disconnect, interferensi             |
| **Data Source**         | `ap_stats_hourly` (dari controller/Zabbix)                         |
| **Analytics Method**    | Threshold-based + Anomaly detection per AP baseline                |
| **Output Table**        | `analytics_ap_health`, `analytics_ap_anomaly`                      |

**Health Indicators:**

| Metric          | Warning Threshold | Critical Threshold |
| --------------- | ----------------- | ------------------ |
| client_count    | > 30              | > 50               |
| error_rate      | > 5%              | > 10%              |
| reassoc_rate    | > 10%             | > 20%              |
| retransmit_rate | > 15%             | > 25%              |

---

#### 3.2.2 AP Ranking & Score

| Aspect                  | Detail                                      |
| ----------------------- | ------------------------------------------- |
| **Apa yang dianalisis** | Composite health score per AP (0-100)       |
| **Tujuan**              | Quick view: AP sehat/butuh perhatian/kritis |
| **Data Source**         | `analytics_ap_health`                       |
| **Analytics Method**    | Weighted normalization + composite scoring  |
| **Output Table**        | `analytics_ap_score`                        |

**Score Calculation:**

```python
# Weighted composite score
score = (
    (1 - normalize(error_rate)) * 0.30 +
    (1 - normalize(client_overload)) * 0.25 +
    (1 - normalize(reassoc_rate)) * 0.20 +
    (1 - normalize(retransmit_rate)) * 0.15 +
    uptime_factor * 0.10
) * 100
```

---

### 3.3 User & Device Behavior Analysis (🟧 Menengah)

#### 3.3.1 User Profiling (Clustering)

| Aspect                  | Detail                                                                 |
| ----------------------- | ---------------------------------------------------------------------- |
| **Apa yang dianalisis** | Segmentasi user: heavy streamer, download mania, standar, jarang pakai |
| **Tujuan**              | Memahami tipe user per prodi/gedung, dasar kebijakan QoS per segmen    |
| **Data Source**         | `radacct` agregat per user                                             |
| **Analytics Method**    | KMeans clustering → cluster label per user                             |
| **Output Table**        | `analytics_user_profile`                                               |

**User Segments:**

| Cluster | Label       | Characteristics              |
| ------- | ----------- | ---------------------------- |
| 0       | Light User  | < 500MB/day, < 3 sessions    |
| 1       | Normal User | 500MB-2GB/day, 3-10 sessions |
| 2       | Heavy User  | 2GB-10GB/day, 10-20 sessions |
| 3       | Power User  | > 10GB/day, > 20 sessions    |

---

#### 3.3.2 Device Behavior Analysis

| Aspect                  | Detail                                                              |
| ----------------------- | ------------------------------------------------------------------- |
| **Apa yang dianalisis** | Pola per MAC/device fingerprint, device per user, device bermasalah |
| **Tujuan**              | Deteksi device bermasalah, pattern brand tertentu di AP tertentu    |
| **Data Source**         | `access_devices`, `radacct`, DHCP/AP logs                           |
| **Analytics Method**    | Agregasi per device, scoring device baik vs bermasalah              |
| **Output Table**        | `analytics_device_behavior`                                         |

---

### 3.4 Security & Auth Analysis (🟥 Wajib)

#### 3.4.1 Failed Login / Brute-force Detection

| Aspect                  | Detail                                                                              |
| ----------------------- | ----------------------------------------------------------------------------------- |
| **Apa yang dianalisis** | Jumlah login gagal per user/IP/AP per interval waktu                                |
| **Tujuan**              | Deteksi brute-force, akun dicoba orang lain, konfigurasi salah                      |
| **Data Source**         | `auth_events`, `radpostauth` (Access-Reject)                                        |
| **Analytics Method**    | Rule-based (> X gagal dalam Y menit) + Anomaly (user normal tiba-tiba banyak gagal) |
| **Output Table**        | `analytics_auth_failures`, `analytics_security_alerts`                              |

**Alert Rules:**

| Rule                    | Threshold           | Severity |
| ----------------------- | ------------------- | -------- |
| Failed logins per user  | > 5 in 10 min       | WARNING  |
| Failed logins per user  | > 10 in 10 min      | CRITICAL |
| Failed logins per IP    | > 20 in 10 min      | CRITICAL |
| Unusual failure pattern | Anomaly score > 0.9 | WARNING  |

---

#### 3.4.2 Suspicious Traffic Pattern

| Aspect                  | Detail                                                                      |
| ----------------------- | --------------------------------------------------------------------------- |
| **Apa yang dianalisis** | Traffic abnormal: upload/download tinggi ke port/service tertentu, jam aneh |
| **Tujuan**              | Indikasi malware, data exfiltration, abuse                                  |
| **Data Source**         | `netflow_agg_hourly`                                                        |
| **Analytics Method**    | Anomaly detection per user/IP based on connections, volume, protocol        |
| **Output Table**        | `analytics_suspicious_traffic`                                              |

---

### 3.5 Availability & SLA Analysis (🟥 Wajib)

#### 3.5.1 Uptime / Downtime AP & NAS

| Aspect                  | Detail                                                   |
| ----------------------- | -------------------------------------------------------- |
| **Apa yang dianalisis** | Uptime per hari/bulan, MTBF, MTTR                        |
| **Tujuan**              | Ukur SLA internal, identifikasi perangkat sering down    |
| **Data Source**         | Zabbix events, ping check, AP controller status          |
| **Analytics Method**    | Calculate total downtime, incident count per periode     |
| **Output Table**        | `analytics_device_availability`, `analytics_sla_metrics` |

**SLA Metrics:**

| Metric   | Calculation                          | Target       |
| -------- | ------------------------------------ | ------------ |
| Uptime % | (total_time - downtime) / total_time | > 99.9%      |
| MTBF     | total_uptime / incident_count        | > 720 hours  |
| MTTR     | total_downtime / incident_count      | < 30 minutes |

---

#### 3.5.2 Event Correlation

| Aspect                  | Detail                                                              |
| ----------------------- | ------------------------------------------------------------------- |
| **Apa yang dianalisis** | Korelasi: AP down ↔ spike disconnect user, link down ↔ drop session |
| **Tujuan**              | Memahami impact nyata tiap incident                                 |
| **Data Source**         | `auth_events`, `radacct`, Zabbix events                             |
| **Analytics Method**    | Time-window join: cari perubahan pattern sekitar waktu incident     |
| **Output Table**        | `analytics_event_correlations`                                      |

---

### 3.6 Capacity Planning & Forecasting (🟧 Menengah)

#### 3.6.1 Traffic / Client Forecast

| Aspect                  | Detail                                                             |
| ----------------------- | ------------------------------------------------------------------ |
| **Apa yang dianalisis** | Prediksi 1-3 bulan: rata-rata client per AP, kapan > 80% kapasitas |
| **Tujuan**              | Dasar rencana upgrade (tambah AP, ganti switch, upgrade WAN)       |
| **Data Source**         | `ap_stats_hourly`, `radacct`, link utilization dari Zabbix         |
| **Analytics Method**    | Moving average, linear regression, time-series forecasting         |
| **Output Table**        | `analytics_capacity_forecast`                                      |

**Forecast Horizons:**

| Horizon | Use Case                               |
| ------- | -------------------------------------- |
| 7 days  | Short-term planning, event preparation |
| 30 days | Monthly capacity review                |
| 90 days | Quarterly budget & procurement         |

---

#### 3.6.2 Growth per Location

| Aspect                  | Detail                                                        |
| ----------------------- | ------------------------------------------------------------- |
| **Apa yang dianalisis** | Pertumbuhan permintaan per gedung/lantai/fakultas             |
| **Tujuan**              | Identifikasi area yang "meledak" duluan (lab, coworking, dll) |
| **Data Source**         | AP/VLAN ↔ lokasi mapping + traffic/client data                |
| **Analytics Method**    | Trend analysis + ranking lokasi by growth rate                |
| **Output Table**        | `analytics_location_growth`                                   |

---

### 3.7 Policy & User Experience Analysis (🟧 Menengah)

#### 3.7.1 Config Change Before/After Analysis

| Aspect                  | Detail                                                                        |
| ----------------------- | ----------------------------------------------------------------------------- |
| **Apa yang dianalisis** | Perbandingan sebelum/sesudah ubah SSID, power AP, VLAN, QoS                   |
| **Tujuan**              | Validasi apakah perubahan policy memperbaiki: client_count, error, throughput |
| **Data Source**         | All stats + timestamp perubahan konfigurasi                                   |
| **Analytics Method**    | Before/after comparison (7 hari sebelum vs sesudah)                           |
| **Output Table**        | `analytics_config_impact`                                                     |

---

#### 3.7.2 User Experience (UX) Proxy Score

| Aspect                  | Detail                                                                  |
| ----------------------- | ----------------------------------------------------------------------- |
| **Apa yang dianalisis** | Indikator: sering disconnect, login ulang, timeout, roaming tidak mulus |
| **Tujuan**              | Metrik "kira-kira pengalaman user jelek nggak?"                         |
| **Data Source**         | `auth_events`, `radacct`, `ap_stats_hourly`                             |
| **Analytics Method**    | Composite score per user/AP/gedung                                      |
| **Output Table**        | `analytics_ux_score`                                                    |

**UX Indicators:**

| Indicator            | Weight | Good            | Poor             |
| -------------------- | ------ | --------------- | ---------------- |
| Disconnect frequency | 0.30   | < 1/day         | > 5/day          |
| Re-login frequency   | 0.25   | < 1/day         | > 3/day          |
| Roaming smoothness   | 0.20   | < 2 AP switches | > 10 AP switches |
| Auth timeout rate    | 0.15   | < 1%            | > 5%             |
| Session stability    | 0.10   | > 95%           | < 80%            |

---

## 4. Complete Database Schema

### 4.1 Entity Relationship Diagram

```mermaid
erDiagram
    %% ============================
    %% SOURCE TABLES (Existing)
    %% ============================

    radacct ||--o{ analytics_user_daily_usage : "aggregated to"
    radacct ||--o{ analytics_ap_hourly_stats : "aggregated to"
    nas ||--o{ analytics_ap_health : "monitored"
    nas ||--o{ analytics_device_availability : "tracked"
    auth_events ||--o{ analytics_auth_failures : "analyzed"

    %% ============================
    %% ANALYTICS CORE TABLES
    %% ============================

    analytics_model_registry {
        int id PK
        string model_name UK
        string model_type
        string version
        string algorithm
        jsonb parameters
        jsonb training_metadata
        string file_path
        bool is_active
        datetime trained_at
        datetime created_at
    }

    %% ============================
    %% TRAFFIC & USAGE ANALYTICS
    %% ============================

    analytics_user_daily_usage {
        bigint id PK
        string username
        date usage_date
        bigint total_upload_bytes
        bigint total_download_bytes
        int session_count
        int avg_session_duration_sec
        int unique_nas_count
        int active_hours_count
        float rolling_mean_7d
        float rolling_std_7d
        float download_to_mean_ratio
        datetime created_at
    }

    analytics_user_anomaly {
        bigint id PK
        string username
        date analysis_date
        float anomaly_score
        bool is_anomaly
        string anomaly_type
        jsonb feature_values
        jsonb contributing_factors
        int model_registry_id FK
        datetime created_at
    }

    analytics_ap_hourly_stats {
        bigint id PK
        int nas_id FK
        datetime timestamp_hour
        int client_count
        bigint total_bytes_in
        bigint total_bytes_out
        int session_count
        float avg_session_duration_sec
        int unique_users
        datetime created_at
    }

    analytics_vlan_daily_stats {
        bigint id PK
        int vlan_id FK
        date stats_date
        int peak_client_count
        bigint total_bytes
        int unique_users
        int unique_aps
        datetime created_at
    }

    analytics_peak_patterns {
        int id PK
        string entity_type
        int entity_id
        int day_of_week
        int hour_of_day
        float avg_client_count
        float avg_bytes_total
        string pattern_label
        datetime calculated_at
    }

    %% ============================
    %% AP QUALITY ANALYTICS
    %% ============================

    analytics_ap_health {
        bigint id PK
        int nas_id FK
        datetime timestamp_hour
        int client_count
        float error_rate
        float reassoc_rate
        float retransmit_rate
        int disconnect_count
        string health_status
        datetime created_at
    }

    analytics_ap_anomaly {
        bigint id PK
        int nas_id FK
        datetime timestamp_hour
        float anomaly_score
        bool is_anomaly
        string anomaly_type
        jsonb feature_values
        int model_registry_id FK
        datetime created_at
    }

    analytics_ap_score {
        int id PK
        int nas_id FK
        date score_date
        float health_score
        float error_component
        float capacity_component
        float stability_component
        float uptime_component
        string grade
        jsonb score_breakdown
        datetime created_at
    }

    %% ============================
    %% USER & DEVICE BEHAVIOR
    %% ============================

    analytics_user_profile {
        int id PK
        string username UK
        int cluster_id
        string cluster_label
        float avg_daily_download
        float avg_session_count
        float avg_session_duration
        string usage_pattern
        jsonb profile_features
        int model_registry_id FK
        datetime profiled_at
        datetime created_at
    }

    analytics_device_behavior {
        bigint id PK
        string mac_address
        string device_fingerprint
        string username
        int session_count_30d
        int disconnect_count_30d
        float error_rate
        float behavior_score
        string device_status
        jsonb behavior_metrics
        datetime analyzed_at
    }

    %% ============================
    %% SECURITY ANALYTICS
    %% ============================

    analytics_auth_failures {
        bigint id PK
        string username
        string source_ip
        int nas_id FK
        datetime window_start
        datetime window_end
        int failure_count
        string failure_reasons
        bool is_brute_force
        float anomaly_score
        datetime created_at
    }

    analytics_security_alerts {
        bigint id PK
        string alert_type
        string severity
        string entity_type
        string entity_id
        string description
        jsonb alert_details
        bool is_acknowledged
        string acknowledged_by
        datetime acknowledged_at
        datetime created_at
    }

    analytics_suspicious_traffic {
        bigint id PK
        string username
        string source_ip
        datetime detection_time
        string traffic_type
        bigint bytes_volume
        int connection_count
        string destination_pattern
        float suspicion_score
        string suspicion_reasons
        int model_registry_id FK
        datetime created_at
    }

    %% ============================
    %% AVAILABILITY & SLA
    %% ============================

    analytics_device_availability {
        bigint id PK
        int nas_id FK
        date availability_date
        int uptime_minutes
        int downtime_minutes
        float uptime_percentage
        int incident_count
        int mtbf_minutes
        int mttr_minutes
        datetime created_at
    }

    analytics_sla_metrics {
        int id PK
        string entity_type
        int entity_id
        date period_start
        date period_end
        float uptime_percentage
        float mtbf_hours
        float mttr_minutes
        int total_incidents
        bool sla_met
        jsonb sla_breakdown
        datetime calculated_at
    }

    analytics_event_correlations {
        bigint id PK
        int source_event_id
        string source_event_type
        datetime event_time
        int affected_users_count
        int affected_sessions_count
        float impact_score
        jsonb correlated_events
        string correlation_summary
        datetime analyzed_at
    }

    %% ============================
    %% CAPACITY & FORECASTING
    %% ============================

    analytics_capacity_forecast {
        int id PK
        string entity_type
        int entity_id
        string target_metric
        string forecast_horizon
        date forecast_date
        float predicted_value
        float confidence_lower
        float confidence_upper
        date threshold_reach_date
        float current_utilization
        string recommendation
        int model_registry_id FK
        datetime created_at
    }

    analytics_location_growth {
        int id PK
        int site_id FK
        int building_id
        int floor
        date period_start
        date period_end
        float client_growth_rate
        float traffic_growth_rate
        int current_capacity
        int projected_demand
        string growth_status
        datetime calculated_at
    }

    %% ============================
    %% POLICY & UX
    %% ============================

    analytics_config_impact {
        int id PK
        string config_type
        string config_target
        datetime change_timestamp
        jsonb before_metrics
        jsonb after_metrics
        float improvement_score
        string impact_summary
        bool is_positive
        datetime analyzed_at
    }

    analytics_ux_score {
        bigint id PK
        string entity_type
        string entity_id
        date score_date
        float ux_score
        float disconnect_component
        float relogin_component
        float roaming_component
        float timeout_component
        float stability_component
        string ux_grade
        jsonb score_details
        datetime created_at
    }

    %% Relationships
    analytics_model_registry ||--o{ analytics_user_anomaly : "scores"
    analytics_model_registry ||--o{ analytics_ap_anomaly : "scores"
    analytics_model_registry ||--o{ analytics_user_profile : "clusters"
    analytics_model_registry ||--o{ analytics_suspicious_traffic : "detects"
    analytics_model_registry ||--o{ analytics_capacity_forecast : "predicts"
```

---

### 4.2 Table Specifications

#### 4.2.1 Core Registry

##### `analytics_model_registry`

| Column              | Type         | Nullable | Description                                    |
| ------------------- | ------------ | -------- | ---------------------------------------------- |
| `id`                | SERIAL       | NO       | Primary key                                    |
| `model_name`        | VARCHAR(64)  | NO       | Unique model identifier                        |
| `model_type`        | VARCHAR(32)  | NO       | 'anomaly', 'clustering', 'forecast', 'scoring' |
| `version`           | VARCHAR(32)  | NO       | Semantic version (v1.0.0)                      |
| `algorithm`         | VARCHAR(50)  | NO       | IsolationForest, KMeans, LinearRegression, etc |
| `parameters`        | JSONB        | NO       | Hyperparameters used                           |
| `training_metadata` | JSONB        | NO       | Data range, sample count, metrics              |
| `file_path`         | VARCHAR(255) | YES      | Path to saved model file                       |
| `is_active`         | BOOLEAN      | NO       | Currently active model for this type           |
| `trained_at`        | TIMESTAMPTZ  | NO       | When model was trained                         |
| `created_at`        | TIMESTAMPTZ  | NO       | Record creation timestamp                      |

---

#### 4.2.2 Traffic & Usage Tables

##### `analytics_user_daily_usage`

| Column                     | Type        | Nullable | Description                    |
| -------------------------- | ----------- | -------- | ------------------------------ |
| `id`                       | BIGSERIAL   | NO       | Primary key                    |
| `username`                 | VARCHAR(64) | NO       | RADIUS username                |
| `usage_date`               | DATE        | NO       | Date of aggregation            |
| `total_upload_bytes`       | BIGINT      | NO       | Sum of acctinputoctets         |
| `total_download_bytes`     | BIGINT      | NO       | Sum of acctoutputoctets        |
| `session_count`            | INT         | NO       | Number of sessions             |
| `avg_session_duration_sec` | INT         | NO       | Average session duration       |
| `unique_nas_count`         | INT         | NO       | Number of unique NAS visited   |
| `active_hours_count`       | INT         | NO       | Hours with activity            |
| `rolling_mean_7d`          | FLOAT       | YES      | 7-day rolling average download |
| `rolling_std_7d`           | FLOAT       | YES      | 7-day rolling std download     |
| `download_to_mean_ratio`   | FLOAT       | YES      | Today / rolling mean           |
| `created_at`               | TIMESTAMPTZ | NO       | Record creation                |

**Indexes:**

- `ix_user_daily_username_date` UNIQUE (username, usage_date)
- `ix_user_daily_date` (usage_date)

---

##### `analytics_user_anomaly`

| Column                 | Type        | Nullable | Description                         |
| ---------------------- | ----------- | -------- | ----------------------------------- |
| `id`                   | BIGSERIAL   | NO       | Primary key                         |
| `username`             | VARCHAR(64) | NO       | RADIUS username                     |
| `analysis_date`        | DATE        | NO       | Date of analysis                    |
| `anomaly_score`        | FLOAT       | NO       | Score 0-1 (higher = more anomalous) |
| `is_anomaly`           | BOOLEAN     | NO       | Threshold-based flag                |
| `anomaly_type`         | VARCHAR(32) | YES      | 'traffic', 'behavior', 'pattern'    |
| `feature_values`       | JSONB       | NO       | Feature values used for scoring     |
| `contributing_factors` | JSONB       | YES      | Top factors contributing to score   |
| `model_registry_id`    | INT         | NO       | FK to model used                    |
| `created_at`           | TIMESTAMPTZ | NO       | Record creation                     |

**Indexes:**

- `ix_user_anomaly_username_date` (username, analysis_date)
- `ix_user_anomaly_is_anomaly` WHERE is_anomaly = true
- `ix_user_anomaly_score` (anomaly_score DESC)

---

##### `analytics_ap_hourly_stats`

| Column                     | Type        | Nullable | Description                |
| -------------------------- | ----------- | -------- | -------------------------- |
| `id`                       | BIGSERIAL   | NO       | Primary key                |
| `nas_id`                   | INT         | NO       | FK to nas table            |
| `timestamp_hour`           | TIMESTAMPTZ | NO       | Hour bucket                |
| `client_count`             | INT         | NO       | Unique clients this hour   |
| `total_bytes_in`           | BIGINT      | NO       | Total upload bytes         |
| `total_bytes_out`          | BIGINT      | NO       | Total download bytes       |
| `session_count`            | INT         | NO       | Sessions started this hour |
| `avg_session_duration_sec` | FLOAT       | YES      | Average duration           |
| `unique_users`             | INT         | NO       | Unique usernames           |
| `created_at`               | TIMESTAMPTZ | NO       | Record creation            |

**Indexes:**

- `ix_ap_hourly_nas_time` UNIQUE (nas_id, timestamp_hour)
- `ix_ap_hourly_time` (timestamp_hour)

---

#### 4.2.3 AP Quality Tables

##### `analytics_ap_health`

| Column             | Type        | Nullable | Description                      |
| ------------------ | ----------- | -------- | -------------------------------- |
| `id`               | BIGSERIAL   | NO       | Primary key                      |
| `nas_id`           | INT         | NO       | FK to nas table                  |
| `timestamp_hour`   | TIMESTAMPTZ | NO       | Hour bucket                      |
| `client_count`     | INT         | NO       | Connected clients                |
| `error_rate`       | FLOAT       | NO       | Error percentage 0-100           |
| `reassoc_rate`     | FLOAT       | NO       | Reassociation rate               |
| `retransmit_rate`  | FLOAT       | NO       | Retransmit rate                  |
| `disconnect_count` | INT         | NO       | Disconnects this hour            |
| `health_status`    | VARCHAR(16) | NO       | 'healthy', 'warning', 'critical' |
| `created_at`       | TIMESTAMPTZ | NO       | Record creation                  |

---

##### `analytics_ap_score`

| Column                | Type        | Nullable | Description             |
| --------------------- | ----------- | -------- | ----------------------- |
| `id`                  | SERIAL      | NO       | Primary key             |
| `nas_id`              | INT         | NO       | FK to nas table         |
| `score_date`          | DATE        | NO       | Score calculation date  |
| `health_score`        | FLOAT       | NO       | Composite score 0-100   |
| `error_component`     | FLOAT       | NO       | Error rate contribution |
| `capacity_component`  | FLOAT       | NO       | Capacity contribution   |
| `stability_component` | FLOAT       | NO       | Stability contribution  |
| `uptime_component`    | FLOAT       | NO       | Uptime contribution     |
| `grade`               | VARCHAR(2)  | NO       | 'A', 'B', 'C', 'D', 'F' |
| `score_breakdown`     | JSONB       | NO       | Detailed breakdown      |
| `created_at`          | TIMESTAMPTZ | NO       | Record creation         |

---

#### 4.2.4 Security Tables

##### `analytics_auth_failures`

| Column            | Type        | Nullable | Description                 |
| ----------------- | ----------- | -------- | --------------------------- |
| `id`              | BIGSERIAL   | NO       | Primary key                 |
| `username`        | VARCHAR(64) | YES      | Attempted username          |
| `source_ip`       | VARCHAR(45) | NO       | Source IP address           |
| `nas_id`          | INT         | YES      | FK to nas table             |
| `window_start`    | TIMESTAMPTZ | NO       | Analysis window start       |
| `window_end`      | TIMESTAMPTZ | NO       | Analysis window end         |
| `failure_count`   | INT         | NO       | Failures in window          |
| `failure_reasons` | TEXT[]      | YES      | Array of reject reasons     |
| `is_brute_force`  | BOOLEAN     | NO       | Brute-force detected flag   |
| `anomaly_score`   | FLOAT       | YES      | Anomaly score if applicable |
| `created_at`      | TIMESTAMPTZ | NO       | Record creation             |

---

##### `analytics_security_alerts`

| Column            | Type         | Nullable | Description                                    |
| ----------------- | ------------ | -------- | ---------------------------------------------- |
| `id`              | BIGSERIAL    | NO       | Primary key                                    |
| `alert_type`      | VARCHAR(32)  | NO       | 'brute_force', 'suspicious_traffic', 'anomaly' |
| `severity`        | VARCHAR(16)  | NO       | 'info', 'warning', 'critical'                  |
| `entity_type`     | VARCHAR(32)  | NO       | 'user', 'ip', 'device', 'ap'                   |
| `entity_id`       | VARCHAR(128) | NO       | Entity identifier                              |
| `description`     | TEXT         | NO       | Human-readable description                     |
| `alert_details`   | JSONB        | NO       | Full alert details                             |
| `is_acknowledged` | BOOLEAN      | NO       | Has been reviewed                              |
| `acknowledged_by` | VARCHAR(64)  | YES      | Admin who acknowledged                         |
| `acknowledged_at` | TIMESTAMPTZ  | YES      | Acknowledgement timestamp                      |
| `created_at`      | TIMESTAMPTZ  | NO       | Alert creation                                 |

---

#### 4.2.5 Availability & SLA Tables

##### `analytics_device_availability`

| Column              | Type        | Nullable | Description                |
| ------------------- | ----------- | -------- | -------------------------- |
| `id`                | BIGSERIAL   | NO       | Primary key                |
| `nas_id`            | INT         | NO       | FK to nas table            |
| `availability_date` | DATE        | NO       | Date of measurement        |
| `uptime_minutes`    | INT         | NO       | Total uptime               |
| `downtime_minutes`  | INT         | NO       | Total downtime             |
| `uptime_percentage` | FLOAT       | NO       | Uptime as percentage       |
| `incident_count`    | INT         | NO       | Number of incidents        |
| `mtbf_minutes`      | INT         | YES      | Mean Time Between Failures |
| `mttr_minutes`      | INT         | YES      | Mean Time To Recovery      |
| `created_at`        | TIMESTAMPTZ | NO       | Record creation            |

---

##### `analytics_sla_metrics`

| Column              | Type        | Nullable | Description                 |
| ------------------- | ----------- | -------- | --------------------------- |
| `id`                | SERIAL      | NO       | Primary key                 |
| `entity_type`       | VARCHAR(16) | NO       | 'ap', 'nas', 'site', 'vlan' |
| `entity_id`         | INT         | NO       | Entity identifier           |
| `period_start`      | DATE        | NO       | SLA period start            |
| `period_end`        | DATE        | NO       | SLA period end              |
| `uptime_percentage` | FLOAT       | NO       | Achieved uptime             |
| `mtbf_hours`        | FLOAT       | YES      | Mean Time Between Failures  |
| `mttr_minutes`      | FLOAT       | YES      | Mean Time To Recovery       |
| `total_incidents`   | INT         | NO       | Total incidents in period   |
| `sla_met`           | BOOLEAN     | NO       | SLA target achieved         |
| `sla_breakdown`     | JSONB       | NO       | Detailed SLA breakdown      |
| `calculated_at`     | TIMESTAMPTZ | NO       | Calculation timestamp       |

---

#### 4.2.6 Capacity & UX Tables

##### `analytics_capacity_forecast`

| Column                 | Type        | Nullable | Description                     |
| ---------------------- | ----------- | -------- | ------------------------------- |
| `id`                   | SERIAL      | NO       | Primary key                     |
| `entity_type`          | VARCHAR(16) | NO       | 'ap', 'vlan', 'site'            |
| `entity_id`            | INT         | NO       | Entity identifier               |
| `target_metric`        | VARCHAR(32) | NO       | 'client_count', 'bytes_total'   |
| `forecast_horizon`     | VARCHAR(8)  | NO       | '7d', '30d', '90d'              |
| `forecast_date`        | DATE        | NO       | Date being forecasted           |
| `predicted_value`      | FLOAT       | NO       | Predicted metric value          |
| `confidence_lower`     | FLOAT       | YES      | Lower confidence bound          |
| `confidence_upper`     | FLOAT       | YES      | Upper confidence bound          |
| `threshold_reach_date` | DATE        | YES      | When capacity threshold reached |
| `current_utilization`  | FLOAT       | NO       | Current utilization %           |
| `recommendation`       | TEXT        | YES      | Action recommendation           |
| `model_registry_id`    | INT         | NO       | FK to model used                |
| `created_at`           | TIMESTAMPTZ | NO       | Record creation                 |

---

##### `analytics_ux_score`

| Column                 | Type         | Nullable | Description              |
| ---------------------- | ------------ | -------- | ------------------------ |
| `id`                   | BIGSERIAL    | NO       | Primary key              |
| `entity_type`          | VARCHAR(16)  | NO       | 'user', 'ap', 'site'     |
| `entity_id`            | VARCHAR(128) | NO       | Entity identifier        |
| `score_date`           | DATE         | NO       | Score date               |
| `ux_score`             | FLOAT        | NO       | Composite UX score 0-100 |
| `disconnect_component` | FLOAT        | NO       | Disconnect contribution  |
| `relogin_component`    | FLOAT        | NO       | Re-login contribution    |
| `roaming_component`    | FLOAT        | NO       | Roaming contribution     |
| `timeout_component`    | FLOAT        | NO       | Timeout contribution     |
| `stability_component`  | FLOAT        | NO       | Stability contribution   |
| `ux_grade`             | VARCHAR(2)   | NO       | 'A', 'B', 'C', 'D', 'F'  |
| `score_details`        | JSONB        | NO       | Detailed breakdown       |
| `created_at`           | TIMESTAMPTZ  | NO       | Record creation          |

---

## 5. Module Structure

```
backend/app/
├── analytics/                        # Analytics Engine Module
│   ├── __init__.py
│   ├── config.py                     # Analytics-specific configuration
│   │
│   ├── features/                     # Feature Engineering
│   │   ├── __init__.py
│   │   ├── user_traffic.py           # User traffic features
│   │   ├── ap_stats.py               # AP statistics features
│   │   ├── device_behavior.py        # Device behavior features
│   │   └── security.py               # Security-related features
│   │
│   ├── models/                       # ML Model Wrappers
│   │   ├── __init__.py
│   │   ├── user_anomaly.py           # IsolationForest for users
│   │   ├── ap_anomaly.py             # IsolationForest for APs
│   │   ├── user_clustering.py        # KMeans for user profiling
│   │   ├── capacity_forecast.py      # Time-series forecasting
│   │   └── scoring.py                # Composite scoring (AP, UX)
│   │
│   ├── pipelines/                    # End-to-End Pipelines
│   │   ├── __init__.py
│   │   ├── user_usage_daily.py       # Daily user usage aggregation
│   │   ├── user_anomaly_train.py     # User anomaly model training
│   │   ├── user_anomaly_score.py     # User anomaly scoring
│   │   ├── ap_health_hourly.py       # Hourly AP health collection
│   │   ├── ap_anomaly_train.py       # AP anomaly model training
│   │   ├── ap_anomaly_score.py       # AP anomaly scoring
│   │   ├── ap_score_daily.py         # Daily AP score calculation
│   │   ├── user_profiling.py         # User clustering/profiling
│   │   ├── auth_failure_analysis.py  # Security: auth failures
│   │   ├── availability_daily.py     # Device availability
│   │   ├── capacity_forecast.py      # Capacity forecasting
│   │   └── ux_score_daily.py         # UX score calculation
│   │
│   ├── tasks.py                      # TaskIQ task definitions
│   └── utils.py                      # Shared utilities
│
├── models/
│   └── analytics.py                  # SQLModel definitions (all 18 tables)
│
├── schemas/
│   └── analytics.py                  # Pydantic schemas for API
│
├── api/routes/
│   └── analytics.py                  # API endpoints
```

---

## 6. Dependencies

Add to `pyproject.toml`:

```toml
[tool.poetry.group.analytics]
optional = true

[tool.poetry.group.analytics.dependencies]
# Core numerical & dataframe
numpy = "^2.0"
pandas = "^2.2"

# Machine Learning
scikit-learn = "^1.5"
scipy = "^1.14"

# Model persistence
joblib = "^1.4"

# Optional: visualization for debugging/reports
matplotlib = { version = "^3.9", optional = true }
seaborn = { version = "^0.13", optional = true }
```

---

## 7. TaskIQ Integration

### 7.1 Scheduled Tasks

```python
# backend/app/analytics/tasks.py

# ============================================
# PHASE 1: Wajib (🟥)
# ============================================

@scheduler.task(schedule="0 1 * * *")  # 1 AM daily
async def daily_user_usage_aggregation():
    """Aggregate user usage from radacct to analytics_user_daily_usage."""

@scheduler.task(schedule="0 */1 * * *")  # Every hour
async def hourly_ap_stats_collection():
    """Collect AP hourly stats to analytics_ap_hourly_stats."""

@scheduler.task(schedule="0 2 * * *")  # 2 AM daily
async def daily_user_anomaly_training():
    """Train user anomaly detection model (IsolationForest)."""

@scheduler.task(schedule="0 */1 * * *")  # Every hour
async def hourly_user_anomaly_scoring():
    """Score users for anomaly detection."""

@scheduler.task(schedule="0 */1 * * *")  # Every hour
async def hourly_ap_health_analysis():
    """Calculate AP health metrics."""

@scheduler.task(schedule="*/10 * * * *")  # Every 10 minutes
async def auth_failure_analysis():
    """Analyze auth failures for brute-force detection."""

@scheduler.task(schedule="0 3 * * *")  # 3 AM daily
async def daily_availability_calculation():
    """Calculate device availability and SLA metrics."""

# ============================================
# PHASE 2: Menengah (🟧)
# ============================================

@scheduler.task(schedule="0 3 * * *")  # 3 AM daily
async def daily_ap_anomaly_training():
    """Train AP anomaly detection model."""

@scheduler.task(schedule="0 */1 * * *")  # Every hour
async def hourly_ap_anomaly_scoring():
    """Score APs for anomaly detection."""

@scheduler.task(schedule="0 4 * * *")  # 4 AM daily
async def daily_ap_score_calculation():
    """Calculate daily AP health scores."""

@scheduler.task(schedule="0 4 * * 0")  # Sundays 4 AM
async def weekly_user_profiling():
    """Cluster users into behavior profiles."""

@scheduler.task(schedule="0 5 * * 0")  # Sundays 5 AM
async def weekly_capacity_forecast():
    """Generate capacity forecasts for 7/30/90 days."""

@scheduler.task(schedule="0 6 * * *")  # 6 AM daily
async def daily_ux_score_calculation():
    """Calculate UX scores per user/AP/site."""

# ============================================
# PHASE 3: Bonus (🟩)
# ============================================

@scheduler.task(schedule="0 */1 * * *")  # Every hour
async def hourly_suspicious_traffic_detection():
    """Detect suspicious traffic patterns."""

@scheduler.task(schedule="0 7 * * *")  # 7 AM daily
async def daily_event_correlation():
    """Correlate infrastructure events with user impact."""

@scheduler.task(schedule="0 8 * * *")  # 8 AM daily
async def daily_config_impact_analysis():
    """Analyze before/after impact of config changes."""
```

---

## 8. Implementation Roadmap

```mermaid
gantt
    title Analytics Engine Implementation Roadmap
    dateFormat  YYYY-MM-DD

    section Phase 1 🟥 Wajib
    User Daily Usage Pipeline       :p1a, 2025-01-01, 7d
    AP Hourly Stats Pipeline        :p1b, after p1a, 5d
    User Anomaly Detection          :p1c, after p1b, 7d
    AP Health Metrics               :p1d, after p1c, 5d
    Auth Failure Detection          :p1e, after p1d, 5d
    Availability & SLA              :p1f, after p1e, 5d

    section Phase 2 🟧 Menengah
    AP Anomaly Detection            :p2a, after p1f, 7d
    AP Health Scoring               :p2b, after p2a, 5d
    User Profiling (Clustering)     :p2c, after p2b, 7d
    Peak Hour Patterns              :p2d, after p2c, 5d
    Capacity Forecasting            :p2e, after p2d, 7d
    UX Score Calculation            :p2f, after p2e, 5d

    section Phase 3 🟩 Bonus
    Suspicious Traffic Detection    :p3a, after p2f, 7d
    Event Correlation               :p3b, after p3a, 7d
    Config Impact Analysis          :p3c, after p3b, 5d
    Location Growth Analysis        :p3d, after p3c, 5d
```

### Phase Details

| Phase      | Focus              | Tables Created | Tasks   |
| ---------- | ------------------ | -------------- | ------- |
| **1 (🟥)** | Core Intelligence  | 8 tables       | 7 tasks |
| **2 (🟧)** | Advanced Analytics | 6 tables       | 6 tasks |
| **3 (🟩)** | Research/Bonus     | 4 tables       | 4 tasks |

---

## 9. API Endpoints

### 9.1 Endpoint Reference

| Method | Path                                       | Description           | Priority |
| ------ | ------------------------------------------ | --------------------- | -------- |
| GET    | `/api/v1/analytics/users/top-usage`        | Top users by usage    | 🟥       |
| GET    | `/api/v1/analytics/users/{username}/usage` | User usage history    | 🟥       |
| GET    | `/api/v1/analytics/users/anomalies`        | Anomalous users list  | 🟥       |
| GET    | `/api/v1/analytics/aps/health`             | AP health overview    | 🟥       |
| GET    | `/api/v1/analytics/aps/{nas_id}/health`    | AP health details     | 🟥       |
| GET    | `/api/v1/analytics/aps/anomalies`          | Anomalous APs list    | 🟧       |
| GET    | `/api/v1/analytics/aps/scores`             | AP health scores      | 🟧       |
| GET    | `/api/v1/analytics/security/alerts`        | Security alerts       | 🟥       |
| GET    | `/api/v1/analytics/security/auth-failures` | Auth failure analysis | 🟥       |
| GET    | `/api/v1/analytics/availability/sla`       | SLA metrics           | 🟥       |
| GET    | `/api/v1/analytics/capacity/forecast`      | Capacity forecasts    | 🟧       |
| GET    | `/api/v1/analytics/users/profiles`         | User profiles         | 🟧       |
| GET    | `/api/v1/analytics/ux/scores`              | UX scores overview    | 🟧       |
| GET    | `/api/v1/analytics/patterns/peak-hours`    | Peak hour patterns    | 🟧       |
| GET    | `/api/v1/analytics/models`                 | Model registry        | 🟥       |

---

## 10. Related Documentation

- [02-ARCHITECTURE.md](./02-ARCHITECTURE.md) - System Architecture
- [05-DATABASE-MODELS.md](./05-DATABASE-MODELS.md) - All Database Models
- [10-VISION-GOALS-KPIs.md](./10-VISION-GOALS-KPIs.md) - KPI Definitions
- [07-INFRASTRUCTURE.md](./07-INFRASTRUCTURE.md) - Docker & TaskIQ

---

_Documentation: Analytics Engine Module - Network Intelligence_
_Total Tables: 18 | Total TaskIQ Jobs: 17 | API Endpoints: 15_
_Last Updated: 2025-12-12_
