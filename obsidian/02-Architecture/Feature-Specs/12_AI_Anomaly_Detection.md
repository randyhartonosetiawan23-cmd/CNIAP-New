# Fitur: AI & Anomaly Detection (Deteksi Anomali Berbasis AI)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Modul Backend**: `app/domains/ai/`  
> **Engine**: Rust Engine (`rust_engine/`) untuk ML inference

---

## 1. Overview

### 1.1 Tujuan Bisnis
AI & Anomaly Detection menyediakan kemampuan machine learning untuk mengidentifikasi pola abnormal dan ancaman keamanan:
- **Network Anomaly Detection**: Deteksi perilaku jaringan tidak normal
- **User Behavior Analytics (UBA)**: Analisis perilaku pengguna
- **Predictive Maintenance**: Prediksi kegagalan perangkat
- **Security Threat Detection**: Identifikasi ancaman keamanan
- **Capacity Planning**: Rekomendasi kapasitas berbasis tren

### 1.2 Kapabilitas Utama
- ✅ Real-time anomaly detection
- ✅ Multiple ML models (Isolation Forest, LSTM, Autoencoders)
- ✅ Self-learning baseline establishment
- ✅ Configurable sensitivity levels
- ✅ Explainable AI (XAI) - alasan deteksi
- ✅ Integration dengan alerting system
- ✅ Model versioning & A/B testing

---

## 2. Arsitektur

### 2.1 Diagram Komponen
```
┌─────────────────────────────────────────────────────────────────┐
│                    AI & ANOMALY DETECTION                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Data Sources                           ML Pipeline              │
│  ┌─────────────┐                    ┌────────────────────────┐  │
│  │ Traffic     │──────┐             │   Feature Engineering  │  │
│  │ Analysis    │      │             │   ┌────────────────┐   │  │
│  └─────────────┘      │             │   │ Time-series    │   │  │
│  ┌─────────────┐      │             │   │ Aggregation    │   │  │
│  │ Auth Logs   │──────┤────────────>│   └────────────────┘   │  │
│  └─────────────┘      │             │   ┌────────────────┐   │  │
│  ┌─────────────┐      │             │   │ Statistical    │   │  │
│  │ Device      │──────┤             │   │ Features       │   │  │
│  │ Metrics     │      │             │   └────────────────┘   │  │
│  └─────────────┘      │             └───────────┬────────────┘  │
│  ┌─────────────┐      │                         │               │
│  │ User        │──────┘                         ▼               │
│  │ Activity    │                    ┌────────────────────────┐  │
│  └─────────────┘                    │     Model Inference     │  │
│                                     │   ┌────────────────┐   │  │
│                                     │   │ Isolation      │   │  │
│                                     │   │ Forest         │   │  │
│                                     │   └────────────────┘   │  │
│                                     │   ┌────────────────┐   │  │
│                                     │   │ LSTM           │   │  │
│                                     │   │ (Time-series)  │   │  │
│                                     │   └────────────────┘   │  │
│                                     │   ┌────────────────┐   │  │
│                                     │   │ Autoencoder    │   │  │
│                                     │   │ (Reconstruction)│   │  │
│                                     │   └────────────────┘   │  │
│                                     └───────────┬────────────┘  │
│                                                 │               │
│                                                 ▼               │
│                                     ┌────────────────────────┐  │
│                                     │   Anomaly Scoring &     │  │
│                                     │   Classification        │  │
│                                     └───────────┬────────────┘  │
│                                                 │               │
│              ┌──────────────────────────────────┴───────────┐   │
│              ▼                                              ▼   │
│  ┌────────────────────────┐                  ┌────────────────┐ │
│  │   Alert Generation     │                  │   Dashboard    │ │
│  │   & Notification       │                  │   Visualization│ │
│  └────────────────────────┘                  └────────────────┘ │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 2.2 ML Inference Flow
```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│  Data    │    │ Feature  │    │   ML     │    │  Alert   │
│  Stream  │    │ Extract  │    │ Inference│    │  Engine  │
└────┬─────┘    └────┬─────┘    └────┬─────┘    └────┬─────┘
     │               │               │               │
     │ Raw metrics   │               │               │
     │──────────────>│               │               │
     │               │               │               │
     │               │ Feature vector│               │
     │               │──────────────>│               │
     │               │               │               │
     │               │               │ Anomaly score │
     │               │               │──────────────>│
     │               │               │               │
     │               │               │               │ Alert
     │               │               │               │(if threshold)
```

---

## 3. Model Data

### 3.1 Entity Relationship
```mermaid
erDiagram
    MLModel ||--o{ ModelVersion : "has"
    MLModel ||--o{ AnomalyRule : "uses"
    AnomalyRule ||--o{ AnomalyEvent : "generates"
    AnomalyEvent ||--o| User : "involves"
    AnomalyEvent ||--o| Device : "involves"
    
    MLModel {
        uuid id PK
        string name
        enum type
        string description
        json hyperparameters
        boolean is_active
    }
    
    ModelVersion {
        uuid id PK
        uuid model_id FK
        int version
        string artifact_path
        float accuracy
        datetime trained_at
        json metrics
        enum status
    }
    
    AnomalyRule {
        uuid id PK
        uuid model_id FK
        string name
        enum category
        float threshold
        enum severity
        boolean is_enabled
        json conditions
    }
    
    AnomalyEvent {
        uuid id PK
        uuid rule_id FK
        datetime detected_at
        float anomaly_score
        json features
        json explanation
        uuid entity_id
        enum entity_type
        enum status
    }
```

### 3.2 Tabel Database

#### `ml_models`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `name` | VARCHAR(100) | UNIQUE, NOT NULL | Nama model |
| `type` | ENUM | NOT NULL | isolation_forest/lstm/autoencoder/ensemble |
| `description` | TEXT | | Deskripsi model |
| `hyperparameters` | JSONB | | Konfigurasi model |
| `input_features` | JSONB | | Features yang digunakan |
| `is_active` | BOOLEAN | DEFAULT true | Status aktif |

#### `anomaly_events`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `rule_id` | UUID | FK → anomaly_rules | Rule yang trigger |
| `detected_at` | TIMESTAMPTZ | NOT NULL | Waktu deteksi |
| `anomaly_score` | FLOAT | NOT NULL | Skor anomali (0-1) |
| `features` | JSONB | | Feature values saat deteksi |
| `explanation` | JSONB | | XAI explanation |
| `entity_id` | UUID | | Entity terkait (user/device) |
| `entity_type` | ENUM | | user/device/network/application |
| `status` | ENUM | DEFAULT 'open' | open/investigating/resolved/false_positive |

---

## 4. API Endpoints

### 4.1 Model Management
```
GET    /api/v1/ai/models                        # List models
GET    /api/v1/ai/models/{id}                   # Get model detail
PUT    /api/v1/ai/models/{id}                   # Update model config
POST   /api/v1/ai/models/{id}/train             # Trigger retraining
GET    /api/v1/ai/models/{id}/versions          # List model versions
POST   /api/v1/ai/models/{id}/deploy/{version}  # Deploy specific version
GET    /api/v1/ai/models/{id}/metrics           # Get performance metrics
```

### 4.2 Anomaly Detection
```
GET  /api/v1/ai/anomalies                       # List anomaly events
GET  /api/v1/ai/anomalies/{id}                  # Get anomaly detail
PUT  /api/v1/ai/anomalies/{id}/status           # Update status
POST /api/v1/ai/anomalies/{id}/feedback         # Provide feedback (false positive)
GET  /api/v1/ai/anomalies/summary               # Anomaly summary
GET  /api/v1/ai/anomalies/trends                # Anomaly trends over time
```

### 4.3 Rule Management
```
GET    /api/v1/ai/rules                         # List detection rules
POST   /api/v1/ai/rules                         # Create rule
GET    /api/v1/ai/rules/{id}                    # Get rule detail
PUT    /api/v1/ai/rules/{id}                    # Update rule
DELETE /api/v1/ai/rules/{id}                    # Delete rule
POST   /api/v1/ai/rules/{id}/test               # Test rule with sample data
```

### 4.4 Real-time Detection
```
GET /api/v1/ai/realtime/status                  # Detection engine status
GET /api/v1/ai/realtime/stream                  # WebSocket for live anomalies
GET /api/v1/ai/realtime/baseline                # Current baseline values
```

### 4.5 Contoh Request/Response

#### Get Anomaly Detail
```http
GET /api/v1/ai/anomalies/550e8400-e29b-41d4-a716-446655440000
```

**Response:**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "detected_at": "2026-01-08T10:30:00Z",
  "rule": {
    "id": "rule-001",
    "name": "Unusual Login Pattern",
    "category": "user_behavior",
    "severity": "high"
  },
  "anomaly_score": 0.92,
  "entity": {
    "type": "user",
    "id": "user-123",
    "username": "john.doe",
    "department": "IT"
  },
  "features": {
    "login_count_1h": 45,
    "unique_ips_1h": 12,
    "failed_attempts_1h": 8,
    "unusual_time": true,
    "new_location": true
  },
  "explanation": {
    "primary_factors": [
      {
        "feature": "login_count_1h",
        "value": 45,
        "baseline": 3.2,
        "deviation": 14.1,
        "contribution": 0.35
      },
      {
        "feature": "unique_ips_1h",
        "value": 12,
        "baseline": 1.5,
        "deviation": 8.0,
        "contribution": 0.30
      }
    ],
    "summary": "User menunjukkan 45 login attempts dalam 1 jam (normal: 3) dari 12 IP berbeda (normal: 1-2). Pola ini menunjukkan kemungkinan credential stuffing atau account compromise."
  },
  "recommended_actions": [
    "Verify with user directly",
    "Check source IPs for known malicious indicators",
    "Review recent access logs",
    "Consider temporary account suspension"
  ],
  "status": "open",
  "assigned_to": null
}
```

---

## 5. ML Models

### 5.1 Model Types

#### Isolation Forest
```python
# Untuk point anomaly detection
from sklearn.ensemble import IsolationForest

model = IsolationForest(
    n_estimators=100,
    max_samples='auto',
    contamination=0.01,
    random_state=42
)
```
**Use Cases:**
- Unusual bandwidth consumption
- Abnormal login patterns
- Device metric anomalies

#### LSTM Autoencoder
```python
# Untuk time-series anomaly detection
import tensorflow as tf

model = tf.keras.Sequential([
    tf.keras.layers.LSTM(64, return_sequences=True, input_shape=(timesteps, features)),
    tf.keras.layers.LSTM(32, return_sequences=False),
    tf.keras.layers.RepeatVector(timesteps),
    tf.keras.layers.LSTM(32, return_sequences=True),
    tf.keras.layers.LSTM(64, return_sequences=True),
    tf.keras.layers.TimeDistributed(tf.keras.layers.Dense(features))
])
```
**Use Cases:**
- Traffic pattern anomalies
- Seasonal trend deviations
- Time-based attack detection

#### Ensemble Model
```python
# Kombinasi multiple models
class EnsembleAnomalyDetector:
    def __init__(self):
        self.models = [
            IsolationForestModel(),
            LSTMAutoencoderModel(),
            StatisticalModel()
        ]
        self.weights = [0.4, 0.4, 0.2]
    
    def predict(self, features):
        scores = [m.predict(features) for m in self.models]
        return sum(s * w for s, w in zip(scores, self.weights))
```

### 5.2 Model Performance Metrics
| Model | Precision | Recall | F1 Score | Latency |
| :--- | :--- | :--- | :--- | :--- |
| Isolation Forest | 0.89 | 0.85 | 0.87 | < 5ms |
| LSTM Autoencoder | 0.92 | 0.88 | 0.90 | < 20ms |
| Statistical | 0.82 | 0.95 | 0.88 | < 1ms |
| Ensemble | 0.91 | 0.90 | 0.90 | < 25ms |

---

## 6. Detection Categories

### 6.1 Network Anomalies
| Anomaly Type | Features Used | Threshold |
| :--- | :--- | :--- |
| Bandwidth spike | bytes_per_second, packets_per_second | > 3σ |
| Port scan | unique_dst_ports, packets_per_dest | > 100 ports/min |
| DDoS | flows_per_second, source_diversity | > 10,000 fps |
| Data exfiltration | bytes_out, unusual_destination | > 1 GB to new dest |

### 6.2 User Behavior Anomalies
| Anomaly Type | Features Used | Threshold |
| :--- | :--- | :--- |
| Credential stuffing | failed_logins, unique_usernames | > 50/min |
| Account takeover | new_device, new_location, unusual_time | score > 0.8 |
| Privilege escalation | permission_changes, admin_actions | sudden spike |
| Insider threat | data_access_volume, off_hours_activity | deviation > 5σ |

### 6.3 Device Anomalies
| Anomaly Type | Features Used | Threshold |
| :--- | :--- | :--- |
| CPU spike | cpu_usage_trend | sustained > 90% |
| Memory leak | memory_growth_rate | linear increase |
| Disk failure | io_errors, latency | > 10 errors/hour |
| Config drift | config_changes, unauthorized_access | any unauthorized |

---

## 7. Feature Engineering

### 7.1 Time-Window Features
```python
# Feature extraction untuk user behavior
class UserFeatureExtractor:
    def extract(self, user_id: str, window: timedelta) -> dict:
        return {
            # Activity features
            "login_count": self.count_logins(user_id, window),
            "unique_ips": self.count_unique_ips(user_id, window),
            "unique_devices": self.count_unique_devices(user_id, window),
            "failed_attempts": self.count_failed_logins(user_id, window),
            
            # Temporal features
            "hour_of_day": datetime.now().hour,
            "day_of_week": datetime.now().weekday(),
            "is_weekend": datetime.now().weekday() >= 5,
            "is_business_hours": 9 <= datetime.now().hour <= 17,
            
            # Behavioral features
            "avg_session_duration": self.avg_session_duration(user_id, window),
            "actions_per_session": self.avg_actions(user_id, window),
            "data_accessed_bytes": self.data_volume(user_id, window),
            
            # Location features
            "country_count": self.count_countries(user_id, window),
            "new_location": self.is_new_location(user_id),
        }
```

### 7.2 Statistical Features
```python
# Rolling statistics untuk baseline comparison
class StatisticalFeatures:
    def compute(self, current: float, historical: list) -> dict:
        hist_array = np.array(historical)
        return {
            "current": current,
            "mean": np.mean(hist_array),
            "std": np.std(hist_array),
            "z_score": (current - np.mean(hist_array)) / np.std(hist_array),
            "percentile": percentileofscore(hist_array, current),
            "iqr_score": self.iqr_score(current, hist_array),
        }
```

---

## 8. Baseline Learning

### 8.1 Adaptive Baseline
```
┌─────────────────────────────────────────────────────────────┐
│                   Baseline Learning Process                  │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│   Week 1-2: Learning Phase                                   │
│   ├─ Collect metrics without alerting                        │
│   ├─ Build statistical profiles                              │
│   └─ Identify patterns (daily, weekly cycles)                │
│                                                              │
│   Week 3+: Active Detection                                  │
│   ├─ Compare real-time vs baseline                           │
│   ├─ Generate anomaly scores                                 │
│   └─ Continuous baseline refinement                          │
│                                                              │
│   Ongoing: Feedback Loop                                     │
│   ├─ False positive feedback                                 │
│   ├─ Model retraining (weekly)                               │
│   └─ Threshold adjustment                                    │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### 8.2 Baseline Configuration
```json
{
  "baseline_config": {
    "learning_period_days": 14,
    "update_frequency": "daily",
    "seasonality": {
      "daily": true,
      "weekly": true,
      "monthly": false
    },
    "outlier_removal": {
      "method": "iqr",
      "multiplier": 1.5
    },
    "min_data_points": 1000
  }
}
```

---

## 9. Explainable AI (XAI)

### 9.1 SHAP Values
```python
import shap

class AnomalyExplainer:
    def explain(self, model, features: np.ndarray) -> dict:
        explainer = shap.TreeExplainer(model)
        shap_values = explainer.shap_values(features)
        
        return {
            "feature_importance": dict(zip(
                self.feature_names,
                np.abs(shap_values).mean(axis=0)
            )),
            "top_contributors": self._get_top_contributors(shap_values),
            "summary": self._generate_summary(shap_values)
        }
```

### 9.2 Human-Readable Explanations
```python
def generate_explanation(self, anomaly: AnomalyEvent) -> str:
    templates = {
        "high_login_count": "User showed {value} login attempts in {window} (baseline: {baseline})",
        "new_location": "Access from new location: {location} (never seen before)",
        "unusual_time": "Activity at {time} is outside normal hours ({normal_hours})",
    }
    
    explanations = []
    for factor in anomaly.top_factors:
        template = templates.get(factor.feature, "{feature}: {value}")
        explanations.append(template.format(**factor.__dict__))
    
    return " | ".join(explanations)
```

---

## 10. Integration dengan Alert System

### 10.1 Alert Generation Flow
```python
class AnomalyAlertGenerator:
    async def process_anomaly(self, event: AnomalyEvent):
        # Check if should alert based on severity and score
        if event.anomaly_score < event.rule.threshold:
            return
        
        # Deduplicate (don't alert if similar recent alert)
        if await self.is_duplicate(event):
            return
        
        # Create alert
        alert = Alert(
            title=f"Anomaly Detected: {event.rule.name}",
            severity=event.rule.severity,
            source="ai_detection",
            entity=event.entity,
            details=event.explanation,
            recommended_actions=event.recommended_actions,
        )
        
        # Send notifications based on severity
        await self.notification_service.send(alert)
        
        # Log for audit
        await self.audit_service.log_detection(event)
```

### 10.2 Notification Channels
| Severity | Email | Slack | SMS | PagerDuty |
| :--- | :---: | :---: | :---: | :---: |
| Low | ✅ | - | - | - |
| Medium | ✅ | ✅ | - | - |
| High | ✅ | ✅ | ✅ | - |
| Critical | ✅ | ✅ | ✅ | ✅ |

---

## 11. Performance Optimization

### 11.1 Rust Engine for Inference
```rust
// rust_engine/src/ml/inference.rs

use tract_onnx::prelude::*;

pub struct ModelInference {
    model: SimplePlan<TypedFact, Box<dyn TypedOp>, Graph<TypedFact, Box<dyn TypedOp>>>,
}

impl ModelInference {
    pub fn predict(&self, features: &[f32]) -> Result<f32, InferenceError> {
        let input = tract_ndarray::arr1(features).into_shape((1, features.len()))?;
        let result = self.model.run(tvec!(input.into()))?;
        Ok(result[0].to_array_view::<f32>()?[[0, 0]])
    }
}
```

### 11.2 Performance Metrics
| Operation | Latency | Throughput |
| :--- | :--- | :--- |
| Feature extraction | < 10ms | 10,000/sec |
| Model inference | < 25ms | 5,000/sec |
| Alert generation | < 5ms | 20,000/sec |

---

## 12. Model Training & Updates

### 12.1 Training Pipeline
```
┌────────────┐    ┌────────────┐    ┌────────────┐    ┌────────────┐
│   Data     │    │  Feature   │    │   Model    │    │  Model     │
│ Collection │───>│ Engineering│───>│  Training  │───>│ Validation │
└────────────┘    └────────────┘    └────────────┘    └────────────┘
                                                              │
      ┌───────────────────────────────────────────────────────┘
      ▼
┌────────────┐    ┌────────────┐    ┌────────────┐
│   A/B      │    │  Deploy    │    │  Monitor   │
│   Testing  │───>│  to Prod   │───>│  & Iterate │
└────────────┘    └────────────┘    └────────────┘
```

### 12.2 Retraining Schedule
| Model | Frequency | Trigger |
| :--- | :--- | :--- |
| Isolation Forest | Weekly | Automatic |
| LSTM | Bi-weekly | Automatic |
| Ensemble | Weekly | After component update |
| Baseline | Daily | Automatic |

---

## 13. Security & Privacy

### 13.1 Data Handling
- ✅ Anonymized training data option
- ✅ PII exclusion from model features
- ✅ Model artifact encryption
- ✅ Access logging for AI operations

### 13.2 Model Security
- ✅ Model integrity verification
- ✅ Adversarial input detection
- ✅ Rate limiting on inference API
- ✅ Audit trail for predictions

---

## 14. Referensi Terkait

- [[10_Traffic_Analysis]] - Traffic data input
- [[13_Observability]] - Metrics & logging
- [[02_Authentication_System]] - Auth event data
- [[16_Security_Features]] - Security integration
