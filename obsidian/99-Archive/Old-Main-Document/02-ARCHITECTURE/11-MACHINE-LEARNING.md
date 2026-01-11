# 🧠 Machine Learning & Network Intelligence Stack

## 1. Overview

Network Intelligence adalah **core fitur** yang membuat CNIAP layak disebut "Intelligence" platform. Ini bukan sekadar monitoring, tapi **predictive analytics** dan **anomaly detection** berbasis ML.

```mermaid
flowchart TB
    subgraph "Data Sources"
        RADACCT[(radacct<br/>RADIUS Accounting)]
        AUTH[(auth_events<br/>Login Events)]
        ZABBIX[(Zabbix<br/>Device Metrics)]
        NETFLOW[(NetFlow<br/>Traffic Data)]
    end

    subgraph "ML Pipeline"
        INGEST[Data Ingestion<br/>TaskIQ Jobs]
        FEATURE[Feature Engineering<br/>pandas + numpy]
        TRAIN[Model Training<br/>scikit-learn]
        PREDICT[Prediction<br/>Real-time Scoring]
    end

    subgraph "Intelligence Output"
        ANOMALY[Anomaly Detection]
        CLUSTER[User Clustering]
        FORECAST[Capacity Forecast]
        ALERT[Smart Alerts]
    end

    RADACCT --> INGEST
    AUTH --> INGEST
    ZABBIX --> INGEST
    NETFLOW --> INGEST

    INGEST --> FEATURE --> TRAIN --> PREDICT

    PREDICT --> ANOMALY
    PREDICT --> CLUSTER
    PREDICT --> FORECAST
    PREDICT --> ALERT

    style TRAIN fill:#FF9800,color:#fff
    style PREDICT fill:#4CAF50,color:#fff
```

---

## 2. Technology Stack

### 2.1 Core Dependencies

| Library | Version | Purpose | Why Chosen |
|---------|---------|---------|------------|
| **numpy** | ^2.3.5 | Numeric computing | Foundation for all ML, fast array operations |
| **pandas** | ^2.3.3 | Data manipulation | TimescaleDB query → DataFrame, aggregation |
| **scikit-learn** | ^1.8.0 | Machine learning | Industry standard, well-documented |
| **scipy** | ^1.16.3 | Scientific computing | Required by scikit-learn, stats functions |
| **joblib** | ^1.5.2 | Model persistence | Save/load trained models efficiently |

### 2.2 Optional Dependencies (Phase 3)

| Library | Version | Purpose | Install When |
|---------|---------|---------|--------------|
| **matplotlib** | ^3.10.8 | Plotting | PDF report generation |
| **seaborn** | ^0.13.2 | Statistical viz | Advanced analytics dashboards |

### 2.3 Architecture Decision: scikit-learn vs Deep Learning

| Aspect | scikit-learn (Chosen) | TensorFlow/PyTorch |
|--------|----------------------|-------------------|
| Data size | 10K-1M rows ✅ | >1M rows |
| Model complexity | Traditional ML ✅ | Deep learning |
| Training time | Seconds-minutes ✅ | Hours |
| Resource usage | Low (CPU) ✅ | High (GPU) |
| Interpretability | High ✅ | Low |
| Team expertise | Common ✅ | Specialized |

**Decision:** scikit-learn is sufficient for CNIAP's use cases (anomaly detection, clustering, forecasting).

---

## 3. ML Use Cases Detail

### 3.1 Anomaly Detection (🔴 Priority: CRITICAL)

**Business Need:** Detect unusual user/device behavior before it becomes a problem.

```mermaid
flowchart LR
    subgraph "Input Features"
        F1[total_download]
        F2[session_count]
        F3[unique_locations]
        F4[peak_hours_activity]
    end

    subgraph "Model"
        ISO[IsolationForest<br/>Anomaly Detector]
    end

    subgraph "Output"
        SCORE[anomaly_score<br/>0.0 - 1.0]
        FLAG[is_anomaly<br/>true/false]
    end

    F1 --> ISO
    F2 --> ISO
    F3 --> ISO
    F4 --> ISO

    ISO --> SCORE --> FLAG
```

**Algorithm:** IsolationForest

| Parameter | Value | Reason |
|-----------|-------|--------|
| `n_estimators` | 100 | Balance speed/accuracy |
| `contamination` | 0.05 | Expect 5% anomalies |
| `max_samples` | 'auto' | sqrt(n_samples) |
| `random_state` | 42 | Reproducibility |

**Implementation:**
```python
from sklearn.ensemble import IsolationForest
import pandas as pd
import numpy as np

class UserAnomalyDetector:
    """Detect anomalous user behavior patterns."""

    def __init__(self):
        self.model = IsolationForest(
            n_estimators=100,
            contamination=0.05,
            max_samples='auto',
            random_state=42,
            n_jobs=-1  # Use all CPU cores
        )
        self.feature_columns = [
            'total_download_bytes',
            'session_count',
            'unique_nas_count',
            'active_hours_count',
            'download_to_mean_ratio',
        ]

    def train(self, df: pd.DataFrame) -> None:
        """Train on historical user data."""
        X = df[self.feature_columns].fillna(0)
        self.model.fit(X)

    def predict(self, df: pd.DataFrame) -> pd.DataFrame:
        """Score new data for anomalies."""
        X = df[self.feature_columns].fillna(0)

        # -1 = anomaly, 1 = normal
        predictions = self.model.predict(X)
        scores = self.model.decision_function(X)

        # Normalize score to 0-1 (higher = more anomalous)
        normalized_scores = 1 - (scores - scores.min()) / (scores.max() - scores.min())

        df['anomaly_score'] = normalized_scores
        df['is_anomaly'] = predictions == -1

        return df
```

**Data Sources:**
- `radacct` → session data
- `analytics_user_daily_usage` → aggregated features

**Output Table:** `analytics_user_anomaly`

---

### 3.2 User Clustering (🟡 Priority: MEDIUM)

**Business Need:** Segment users into profiles (Light, Normal, Heavy, Power) for QoS policies.

```mermaid
flowchart LR
    subgraph "User Features"
        A[avg_daily_download]
        B[avg_session_count]
        C[avg_session_duration]
        D[device_count]
    end

    subgraph "Clustering"
        KMEANS[KMeans<br/>k=4]
    end

    subgraph "Profiles"
        P1[Light User<br/>< 500MB/day]
        P2[Normal User<br/>500MB-2GB]
        P3[Heavy User<br/>2GB-10GB]
        P4[Power User<br/>> 10GB]
    end

    A --> KMEANS
    B --> KMEANS
    C --> KMEANS
    D --> KMEANS

    KMEANS --> P1
    KMEANS --> P2
    KMEANS --> P3
    KMEANS --> P4
```

**Algorithm:** KMeans

| Parameter | Value | Reason |
|-----------|-------|--------|
| `n_clusters` | 4 | Light/Normal/Heavy/Power |
| `init` | 'k-means++' | Better initialization |
| `n_init` | 10 | Multiple initializations |
| `random_state` | 42 | Reproducibility |

**Implementation:**
```python
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

class UserProfiler:
    """Cluster users into behavior profiles."""

    CLUSTER_LABELS = {
        0: 'light_user',
        1: 'normal_user',
        2: 'heavy_user',
        3: 'power_user',
    }

    def __init__(self):
        self.model = KMeans(
            n_clusters=4,
            init='k-means++',
            n_init=10,
            random_state=42,
        )
        self.scaler = StandardScaler()
        self.feature_columns = [
            'avg_daily_download',
            'avg_session_count',
            'avg_session_duration',
            'device_count',
        ]

    def train(self, df: pd.DataFrame) -> None:
        """Train clustering model."""
        X = df[self.feature_columns].fillna(0)
        X_scaled = self.scaler.fit_transform(X)
        self.model.fit(X_scaled)

        # Sort clusters by download amount
        self._reorder_clusters(df, X_scaled)

    def predict(self, df: pd.DataFrame) -> pd.DataFrame:
        """Assign users to clusters."""
        X = df[self.feature_columns].fillna(0)
        X_scaled = self.scaler.transform(X)

        clusters = self.model.predict(X_scaled)

        df['cluster_id'] = clusters
        df['cluster_label'] = df['cluster_id'].map(self.CLUSTER_LABELS)

        return df
```

**Output Table:** `analytics_user_profile`

---

### 3.3 Capacity Forecasting (🟡 Priority: MEDIUM)

**Business Need:** Predict when AP/VLAN will reach capacity to plan upgrades.

```mermaid
flowchart LR
    subgraph "Historical Data"
        HIST[30-90 days<br/>client_count, traffic]
    end

    subgraph "Forecasting"
        LR[Linear Regression<br/>+ Seasonality]
    end

    subgraph "Predictions"
        PRED[7/30/90 day<br/>forecasts]
        THRESH[Threshold<br/>breach date]
    end

    HIST --> LR --> PRED --> THRESH
```

**Algorithm:** Linear Regression (with optional Prophet for seasonality)

**Implementation:**
```python
from sklearn.linear_model import LinearRegression
import numpy as np

class CapacityForecaster:
    """Forecast capacity metrics for planning."""

    def __init__(self):
        self.model = LinearRegression()

    def train(self, df: pd.DataFrame, target_col: str) -> None:
        """Train on historical time series."""
        df = df.sort_values('timestamp')

        # Create numeric time feature
        df['day_number'] = (df['timestamp'] - df['timestamp'].min()).dt.days

        X = df[['day_number']].values
        y = df[target_col].values

        self.model.fit(X, y)

    def forecast(self, days_ahead: int) -> dict:
        """Predict future values."""
        future_days = np.array([[d] for d in range(days_ahead)])
        predictions = self.model.predict(future_days)

        return {
            'predictions': predictions,
            'trend': 'increasing' if self.model.coef_[0] > 0 else 'decreasing',
            'daily_change': self.model.coef_[0],
        }

    def predict_threshold_date(self, threshold: float, current_day: int) -> int:
        """Predict when metric will exceed threshold."""
        if self.model.coef_[0] <= 0:
            return None  # Never reaches if decreasing

        # threshold = intercept + coef * days
        # days = (threshold - intercept) / coef
        days_to_threshold = (threshold - self.model.intercept_) / self.model.coef_[0]
        return max(0, int(days_to_threshold) - current_day)
```

**Output Table:** `analytics_capacity_forecast`

---

### 3.4 Security: Failed Login Detection (🔴 Priority: CRITICAL)

**Business Need:** Detect brute-force attacks and account abuse.

**Implementation:**
```python
class BruteForceDetector:
    """Detect brute-force login attempts."""

    THRESHOLDS = {
        'warning': {'count': 5, 'window_minutes': 10},
        'critical': {'count': 10, 'window_minutes': 10},
    }

    def analyze(self, df: pd.DataFrame) -> pd.DataFrame:
        """Analyze login failures for brute-force patterns."""
        # Group by username and time window
        df['window'] = df['timestamp'].dt.floor('10min')

        grouped = df.groupby(['username', 'window']).agg({
            'event_id': 'count',
            'source_ip': 'nunique',
        }).rename(columns={
            'event_id': 'failure_count',
            'source_ip': 'unique_ips',
        })

        # Flag based on thresholds
        grouped['is_brute_force'] = grouped['failure_count'] >= self.THRESHOLDS['critical']['count']
        grouped['severity'] = grouped['failure_count'].apply(self._get_severity)

        return grouped.reset_index()

    def _get_severity(self, count: int) -> str:
        if count >= self.THRESHOLDS['critical']['count']:
            return 'CRITICAL'
        elif count >= self.THRESHOLDS['warning']['count']:
            return 'WARNING'
        return 'NORMAL'
```

**Output Table:** `analytics_auth_failures`, `analytics_security_alerts`

---

## 4. Model Management

### 4.1 Model Registry

```sql
CREATE TABLE analytics_model_registry (
    id SERIAL PRIMARY KEY,
    model_name VARCHAR(64) UNIQUE NOT NULL,
    model_type VARCHAR(32) NOT NULL,  -- 'anomaly', 'clustering', 'forecast'
    version VARCHAR(32) NOT NULL,
    algorithm VARCHAR(50) NOT NULL,
    parameters JSONB NOT NULL,
    training_metadata JSONB NOT NULL,  -- samples, date range, metrics
    file_path VARCHAR(255),
    is_active BOOLEAN DEFAULT FALSE,
    trained_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 4.2 Model Persistence

```python
import joblib
from pathlib import Path

class ModelManager:
    """Manage ML model lifecycle."""

    MODEL_DIR = Path("/app/data/models")

    def save_model(self, model, name: str, version: str) -> str:
        """Save trained model to disk."""
        self.MODEL_DIR.mkdir(parents=True, exist_ok=True)

        path = self.MODEL_DIR / f"{name}_v{version}.joblib"
        joblib.dump(model, path)

        return str(path)

    def load_model(self, name: str, version: str = None):
        """Load model from disk."""
        if version:
            path = self.MODEL_DIR / f"{name}_v{version}.joblib"
        else:
            # Load latest active model
            path = self._get_latest_model_path(name)

        return joblib.load(path)
```

---

## 5. Pipeline Architecture

### 5.1 Training Pipeline (Scheduled)

```mermaid
sequenceDiagram
    participant SCHED as TaskIQ Scheduler
    participant WORKER as TaskIQ Worker
    participant DB as TimescaleDB
    participant MODEL as Model Storage

    Note over SCHED: Cron: Every Sunday 02:00
    SCHED->>WORKER: train_models.kiq()

    WORKER->>DB: SELECT 30 days aggregated data
    DB-->>WORKER: DataFrame

    WORKER->>WORKER: Feature engineering
    WORKER->>WORKER: Train IsolationForest
    WORKER->>WORKER: Train KMeans
    WORKER->>WORKER: Train LinearRegression

    WORKER->>MODEL: Save models (joblib)
    WORKER->>DB: UPDATE model_registry

    WORKER-->>SCHED: Training complete
```

### 5.2 Inference Pipeline (Real-time)

```mermaid
sequenceDiagram
    participant API as FastAPI
    participant WORKER as TaskIQ Worker
    participant MODEL as Cached Model
    participant DB as TimescaleDB

    API->>WORKER: score_user_anomaly.kiq(username)

    WORKER->>DB: SELECT user_daily_usage WHERE username=?
    DB-->>WORKER: User features

    WORKER->>MODEL: Load cached model
    WORKER->>WORKER: Predict anomaly score

    WORKER->>DB: INSERT analytics_user_anomaly
    WORKER-->>API: {anomaly_score: 0.85, is_anomaly: true}
```

---

## 6. TaskIQ Jobs

### 6.1 Training Jobs

```python
from app.core.taskiq_broker import create_task

@create_task(
    task_name="analytics.train_anomaly_model",
    max_retries=2,
    retry_delay=300.0,
    priority=7,  # Low priority (background)
)
async def train_anomaly_model() -> dict:
    """Weekly anomaly model retraining."""
    # Fetch training data
    df = await fetch_user_usage_data(days=30)

    # Train model
    detector = UserAnomalyDetector()
    detector.train(df)

    # Save model
    manager = ModelManager()
    path = manager.save_model(detector.model, "user_anomaly", "1.0.0")

    # Register in database
    await register_model(
        name="user_anomaly",
        algorithm="IsolationForest",
        path=path,
    )

    return {"status": "success", "model_path": path}


@create_task(
    task_name="analytics.daily_user_scoring",
    max_retries=3,
    retry_delay=60.0,
    priority=5,
)
async def daily_user_scoring() -> dict:
    """Daily anomaly scoring for all users."""
    # Load model
    model = ModelManager().load_model("user_anomaly")

    # Fetch today's data
    df = await fetch_user_usage_data(days=1)

    # Score all users
    detector = UserAnomalyDetector()
    detector.model = model
    results = detector.predict(df)

    # Save to database
    await save_anomaly_results(results)

    anomalies = results[results['is_anomaly']].shape[0]
    return {"status": "success", "anomalies_found": anomalies}
```

### 6.2 Scheduled Jobs

```python
# In app/tasks/analytics_scheduler.py

from taskiq import TaskiqScheduler

# Training: Weekly on Sunday 02:00
@broker.task(schedule=[{"cron": "0 2 * * 0"}])
async def weekly_model_training():
    await train_anomaly_model()
    await train_user_clustering()
    await train_capacity_forecast()

# Scoring: Daily at 03:00
@broker.task(schedule=[{"cron": "0 3 * * *"}])
async def daily_analytics():
    await daily_user_scoring()
    await daily_ap_health_scoring()

# Aggregation: Hourly
@broker.task(schedule=[{"cron": "0 * * * *"}])
async def hourly_aggregation():
    await aggregate_user_daily_usage()
    await aggregate_ap_hourly_stats()
```

---

## 7. API Endpoints

### 7.1 Analytics API

```python
from fastapi import APIRouter, Depends

router = APIRouter(prefix="/analytics", tags=["Analytics"])

@router.get("/users/{username}/anomaly-score")
async def get_user_anomaly_score(username: str):
    """Get anomaly score for a specific user."""
    result = await db.fetch_one(
        "SELECT * FROM analytics_user_anomaly "
        "WHERE username = $1 ORDER BY created_at DESC LIMIT 1",
        username
    )
    return result

@router.get("/users/{username}/profile")
async def get_user_profile(username: str):
    """Get user behavior profile (cluster)."""
    result = await db.fetch_one(
        "SELECT * FROM analytics_user_profile WHERE username = $1",
        username
    )
    return result

@router.get("/ap/{nas_id}/health-score")
async def get_ap_health_score(nas_id: int):
    """Get AP health score."""
    result = await db.fetch_one(
        "SELECT * FROM analytics_ap_score "
        "WHERE nas_id = $1 ORDER BY created_at DESC LIMIT 1",
        nas_id
    )
    return result

@router.get("/capacity/forecast/{entity_type}/{entity_id}")
async def get_capacity_forecast(entity_type: str, entity_id: int):
    """Get capacity forecast for AP/VLAN."""
    result = await db.fetch_all(
        "SELECT * FROM analytics_capacity_forecast "
        "WHERE entity_type = $1 AND entity_id = $2",
        entity_type, entity_id
    )
    return result

@router.get("/security/alerts")
async def get_security_alerts(severity: str = None):
    """Get security alerts."""
    query = "SELECT * FROM analytics_security_alerts WHERE is_acknowledged = FALSE"
    if severity:
        query += f" AND severity = '{severity}'"
    query += " ORDER BY created_at DESC"
    return await db.fetch_all(query)
```

---

## 8. Dashboard Integration

### 8.1 Real-time Metrics

| Metric | Update Frequency | Chart Type |
|--------|------------------|------------|
| Active anomalies | Real-time | Counter badge |
| User profile distribution | Daily | Pie chart |
| AP health scores | Hourly | Heatmap |
| Capacity forecast | Weekly | Line chart |
| Security alerts | Real-time | Alert list |

### 8.2 Frontend Components

```tsx
// NetworkIntelligenceDashboard.tsx
export function NetworkIntelligenceDashboard() {
  return (
    <div className="grid grid-cols-3 gap-4">
      {/* Anomaly Counter */}
      <MetricCard
        title="Active Anomalies"
        value={anomalyCount}
        trend={anomalyTrend}
        icon={<AlertTriangle />}
      />

      {/* User Profiles */}
      <UserProfileChart data={profileDistribution} />

      {/* AP Health Heatmap */}
      <APHealthHeatmap data={apHealthScores} />

      {/* Capacity Forecast */}
      <CapacityForecastChart data={forecasts} />

      {/* Security Alerts */}
      <SecurityAlertList alerts={securityAlerts} />
    </div>
  );
}
```

---

_See also: [13-ANALYTICS-ENGINE.md](../13-ANALYTICS-ENGINE.md) for detailed database schemas_
_See also: [07-IMPLEMENTATION-ROADMAP.md](./07-IMPLEMENTATION-ROADMAP.md) for timeline_
