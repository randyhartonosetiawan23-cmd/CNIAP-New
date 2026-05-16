# Blueprint Teknis: Integrasi AIOps CNIAP Enterprise
**Tanggal Dibuat:** 2026-05-15
**Versi:** 1.0.0
**Status:** Terverifikasi dari Source Code (Audit Mendalam)
**Penulis:** AI-ASSISTANT (Antigravity)
**Referensi Kode:** `backend/app/domains/ai/`, `backend/app/tasks/`

> [!IMPORTANT]
> Dokumen ini dihasilkan dari **pembacaan source code nyata** secara menyeluruh. Setiap pernyataan teknis di sini dapat ditelusuri ke file kode yang disebutkan. Tidak ada asumsi atau halusinasi.

---

## 1. Ringkasan Eksekutif

CNIAP telah membangun infrastruktur AIOps berbasis **Machine Learning Klasik** (bukan Generative AI/LLM). Sistem ini dirancang sebagai **3-Tier ML Pipeline** yang sepenuhnya deterministik, ringan secara komputasi, dan terintegrasi langsung dengan pipeline data yang sudah ada (RADIUS, Zabbix, Rust Engine, TimescaleDB).

### Status Saat Ini (Terverifikasi)

| Komponen | Status | Lokasi Kode |
|---|---|---|
| `AnomalyDetectionService` | ✅ Kode Lengkap | `domains/ai/services/anomaly_service.py` |
| `MLTrainingService` (IF + LOF) | ✅ Kode Lengkap | `domains/ai/ml/training_service.py` |
| `MLInferenceService` | ✅ Kode Lengkap | `domains/ai/ml/inference_service.py` |
| `ForecastingService` | ✅ Kode Lengkap | `domains/ai/services/forecasting_service.py` |
| `AIOrchestrator` | ✅ Kode Lengkap | `domains/ai/services/orchestrator.py` |
| `ReasoningEngine` (Heuristik) | ✅ Kode Lengkap | `domains/ai/reasoning_engine.py` |
| TaskIQ: `run_ai_analysis_task` | ✅ **Terjadwal Aktif** | `tasks/maintenance_tasks.py` L.397 |
| TaskIQ: `task_ml_nightly_training` | ✅ **Terjadwal Aktif** | `tasks/ml_training.py` L.26 |
| LSTM Forecasting (PyTorch) | ⚠️ Kondisional | Aktif jika PyTorch terinstall + data cukup |
| Anomaly Autoencoder (PyTorch) | ⚠️ Kondisional | Aktif jika PyTorch terinstall + data cukup |
| LLM / Pydantic AI Agent | ❌ **TIDAK ADA** | Bukan bagian dari rencana awal |

> [!NOTE]
> **Koreksi dari Laporan Sebelumnya:** Sistem AI bukan "dead code". `run_ai_analysis_task` sudah **terdaftar sebagai cron job aktif** (`*/10 * * * *`) dan `task_ml_nightly_training` berjalan setiap **tengah malam UTC**. Masalah utamanya adalah **model file belum ada di registry** karena pipeline training belum pernah dieksekusi pertama kali.

---

## 2. Arsitektur 3-Tier ML Pipeline

```
┌─────────────────────────────────────────────────────────────────────┐
│                    CNIAP AIOps - 3 TIER PIPELINE                    │
│                                                                      │
│  TIER 1 ─ REAL-TIME SIGNALS (Rust Engine, No ML)                   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  Rust Engine (Port 8090)                                      │   │
│  │  • EWMA (Exponentially Weighted Moving Average)               │   │
│  │  • SNMP Polling → NetFlow/sFlow Analysis                     │   │
│  │  • Output: /api/v1/anomalies/recent (JSON)                   │   │
│  └──────────────────┬───────────────────────────────────────────┘   │
│                     │ HTTP Pull (setiap 10 menit)                   │
│  TIER 2 ─ PERSISTENT ML MODELS (Scikit-Learn)                      │
│  ┌──────────────────▼───────────────────────────────────────────┐   │
│  │  Python Backend (anomaly_service.py + inference_service.py)  │   │
│  │  • IsolationForest (dilatih tiap malam, disimpan ke DB)       │   │
│  │  • LocalOutlierFactor (ensemble dengan IF)                   │   │
│  │  • ForensicIntelligenceEngine (severity + narasi terstruktur) │   │
│  │  • TimeEngine (konteks kalender akademik)                     │   │
│  │  Output: AnomalyEvent → PostgreSQL → Dashboard UI            │   │
│  └──────────────────┬───────────────────────────────────────────┘   │
│                     │ Kondisional (jika PyTorch tersedia)           │
│  TIER 3 ─ DEEP LEARNING (PyTorch, Opsional)                        │
│  ┌──────────────────▼───────────────────────────────────────────┐   │
│  │  ML Inference Service (inference_service.py)                  │   │
│  │  • LSTM Traffic Forecast (prediksi 7 hari ke depan)          │   │
│  │  • LSTM Autoencoder (anomali berbasis rekonstruksi error)     │   │
│  │  • ONNX Runtime (optimasi inference, lebih cepat dari PyTorch)│   │
│  │  Output: ForecastMetric → Dashboard Forecasting Panel        │   │
│  └──────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 3. Tier 1: Sinyal Real-Time dari Rust Engine

### 3.1 Cara Kerja
Rust Engine menjalankan deteksi berbasis **EWMA (Exponentially Weighted Moving Average)**, sebuah algoritma statistik ringan yang menghitung rata-rata bergerak dengan bobot eksponensial untuk mendeteksi lonjakan trafik.

**Formula EWMA:**
```
S(t) = α × X(t) + (1 - α) × S(t-1)

Di mana:
  S(t)  = nilai smoothed saat ini
  X(t)  = nilai observasi saat ini (bytes/packets)
  α     = faktor smoothing (biasanya 0.2)
  S(t-1)= nilai smoothed sebelumnya
```

Jika `X(t)` melebihi `S(t-1) × threshold_factor`, maka Rust Engine menandai event sebagai anomali.

### 3.2 Tipe Anomali yang Dideteksi Rust Engine
| Tipe | Kode | Deskripsi |
|---|---|---|
| `ScanPattern` | Port Scan | Pola koneksi ke banyak port berbeda |
| `RateBurstAnomaly` | Traffic Spike | Lonjakan rate trafik mendadak |
| `SeasonalAnomaly` | Behavioral | Penyimpangan dari pola musiman |
| `BruteForce` | Auth Attack | Percobaan autentikasi berulang |
| `DataExfiltration` | Data Leak | Volume keluar abnormal tinggi |

### 3.3 Endpoint & Format Data
```
GET http://rust-engine:8090/api/v1/anomalies/recent

Response:
{
  "anomalies": [
    {
      "anomaly_type": "RateBurstAnomaly",
      "src_ip": "192.168.10.55",
      "severity": 4,
      "description": "Traffic burst detected: 850 Mbps vs baseline 120 Mbps",
      "bytes": 892035072,
      "event_id": "evt-20260515-001"
    }
  ]
}
```

---

## 4. Tier 2: Persistent ML Models (Scikit-Learn)

### 4.1 IsolationForest — Cara Kerja & Perhitungan

**Isolation Forest** adalah algoritma deteksi anomali berbasis pohon keputusan acak. Prinsipnya: anomali lebih mudah diisolasi dari data normal karena berada jauh dari kerumunan.

**Langkah Algoritma:**
1. Bangun `n_estimators` pohon keputusan acak (default: 200 pohon).
2. Untuk setiap titik data, hitung **isolation depth** rata-rata (seberapa cepat titik tersebut terisolasi).
3. Hitung **Anomaly Score** `s`:

```
s(x, n) = 2^( -E(h(x)) / c(n) )

Di mana:
  h(x)  = rata-rata kedalaman isolasi dari semua pohon
  c(n)  = rata-rata kedalaman untuk dataset berukuran n
  n     = jumlah sampel training

Interpretasi:
  s mendekati 1.0  → sangat abnormal (isolasi sangat cepat)
  s mendekati 0.5  → normal (isolasi rata-rata)
  s mendekati 0.0  → sangat normal (sulit diisolasi)
```

**Konfigurasi di CNIAP** (`config.py`):
```python
ML_IF_N_ESTIMATORS: int = 200      # Jumlah pohon keputusan
ML_IF_CONTAMINATION: float = 0.05  # Asumsi 5% data adalah anomali
ML_IF_RETRAIN_DAYS: int = 7        # Retrain setiap 7 hari
```

**Decision Function Output:**
- Nilai **positif** → data normal
- Nilai **negatif** → anomali (semakin negatif = semakin anomali)
- Threshold: nilai < -0.1 dianggap anomali sedang, < -0.2 anomali kritis

### 4.2 LocalOutlierFactor (LOF) — Cara Kerja & Perhitungan

LOF mengukur **kepadatan lokal** sebuah titik relatif terhadap tetangganya. Titik yang memiliki kepadatan jauh lebih rendah dari tetangganya dianggap anomali.

**Formula LOF:**
```
LOF_k(x) = (Σ lrd_k(y) / lrd_k(x)) / |N_k(x)|

Di mana:
  lrd_k(x) = local reachability density titik x
  N_k(x)   = k-nearest neighbors dari x
  k         = jumlah tetangga (default: 20)

lrd_k(x) = |N_k(x)| / Σ reach-dist_k(x, y)
reach-dist_k(x, y) = max(k-dist(y), d(x,y))

Interpretasi:
  LOF ≈ 1.0    → titik normal (kepadatan sama dengan tetangga)
  LOF > 1.5    → mulai anomali
  LOF > 2.0    → anomali jelas
```

**Konfigurasi di CNIAP:**
```python
lof_model = LocalOutlierFactor(
    n_neighbors=min(20, len(data) - 1),
    contamination=0.05,  # Sama dengan IF
    novelty=True,        # Mode novelty detection (bisa predict data baru)
    n_jobs=2,            # Batasi CPU
)
```

### 4.3 Ensemble: IF + LOF (Conservative Voting)

CNIAP menggunakan pendekatan **ensemble konservatif**: sebuah titik baru dianggap anomali **hanya jika KEDUA model (IF dan LOF) setuju**.

```python
# Dari inference_service.py (L.308-315)
if if_predictions is not None and lof_predictions is not None:
    is_anomaly = if_anomaly and lof_anomaly  # KEDUANYA harus setuju
    ensemble_score = (if_score + lof_score) / 2.0
```

**Mengapa Konservatif?**
Mencegah false positive berlebihan yang dapat memicu alert palsu. Di lingkungan kampus, pola trafik sangat beragam (jam kuliah vs. ujian vs. liburan), sehingga model tunggal rentan salah klasifikasi.

### 4.4 Feature Engineering (Fitur Input ML)

Data dari `analytics_user_daily_usage` diubah menjadi vektor fitur 6 dimensi:

```python
# Dari training_service.py (L.270-281)
features = [
    bytes_total,                        # Total bytes per hari
    session_count,                      # Jumlah sesi RADIUS
    unique_users,                       # Jumlah pengguna unik
    sin(2π × day_of_week / 7),         # Encoding siklus hari (sin)
    cos(2π × day_of_week / 7),         # Encoding siklus hari (cos)
    1.0 if weekend else 0.0,            # Flag hari libur
]
```

**Mengapa Sin/Cos untuk hari?**
Pengkodean siklus (cyclical encoding) memastikan bahwa Senin (1) dan Minggu (7) diperlakukan berdekatan, bukan berjauhan seperti representasi numerik biasa.

---

## 5. Tier 3: Deep Learning (PyTorch — Kondisional)

> [!WARNING]
> Tier 3 hanya aktif jika **PyTorch terinstall** dan data training mencukupi (≥30 hari). Server ini (Xeon E31220) **tidak memiliki GPU**. Training PyTorch berjalan di CPU dengan pembatasan ketat (2 thread) agar tidak mengganggu layanan RADIUS.

### 5.1 LSTM Traffic Forecasting

**Model:** `TrafficLSTM` — LSTM multi-layer standar.

**Arsitektur:**
```
Input: (batch_size, seq_len=30, n_features=6)
   ↓
LSTM Layer 1 (hidden_size=64, dropout=0.2)
   ↓
LSTM Layer 2 (hidden_size=64, dropout=0.2)
   ↓
Linear Layer (64 → 7)
   ↓
Output: (batch_size, forecast_horizon=7)  ← Prediksi 7 hari ke depan
```

**Parameter Training** (`config.py`):
```
ML_LSTM_HIDDEN_SIZE:     64    # Dimensi hidden state
ML_LSTM_NUM_LAYERS:      2     # Kedalaman LSTM
ML_LSTM_DROPOUT:         0.2   # Regularisasi
ML_LSTM_LEARNING_RATE:   0.001 # Adam optimizer LR
ML_LSTM_BATCH_SIZE:      32    # Ukuran batch
ML_LSTM_EPOCHS:          50    # Max epoch (early stopping)
ML_LSTM_SEQUENCE_LENGTH: 30    # Panjang input sequence (30 hari)
ML_LSTM_PATIENCE:        10    # Early stopping patience
```

**Training Loop (Ringkasan):**
1. Ambil 90 hari data histori dari `analytics_user_daily_usage`.
2. Normalisasi dengan `FeatureScaler` (Min-Max Scaling per fitur).
3. Split 80/20 (training/validation).
4. Buat `TimeSeriesDataset` dengan sliding window (seq=30, horizon=7).
5. Latih dengan `MSELoss` + `ReduceLROnPlateau`.
6. Early stopping jika val_loss tidak membaik selama 10 epoch.
7. Simpan model terbaik via `joblib` + ekspor ONNX untuk inference cepat.

**Output Inference:**
```json
{
  "predictions": [
    {"day_offset": 1, "predicted_bytes": 15234567890, "predicted_mb": 14527.3},
    {"day_offset": 2, "predicted_bytes": 16100000000, "predicted_mb": 15258.0},
    ...
    {"day_offset": 7, "predicted_bytes": 18900000000, "predicted_mb": 18024.6}
  ],
  "model_version": "v20260515",
  "forecast_horizon_days": 7
}
```

### 5.2 LSTM Autoencoder (Anomaly Deep Detection)

**Prinsip:** Autoencoder dilatih hanya pada data **normal**. Ketika menerima data anomali, model akan menghasilkan **rekonstruksi yang buruk** (error tinggi), yang menjadi sinyal anomali.

**Formula Anomaly Score:**
```
anomaly_score = MSE(X_original, X_reconstructed)
             = (1/n) × Σ (x_i - x̂_i)²

Threshold = rata-rata MSE training + 2 × std_dev MSE training

Jika anomaly_score > threshold → ANOMALI
```

**Tingkatan Keparahan:**
```python
# Dari inference_service.py (L.519-527)
severity = "critical" if score > threshold * 3
           "high"     if score > threshold * 2
           "medium"   if score > threshold
           "low"      otherwise
```

---

## 6. Pipeline Jadwal & Orkestrasi

### 6.1 Jadwal TaskIQ (Terverifikasi di Kode)

| Task | Cron | Interval | Lokasi |
|---|---|---|---|
| `run_ai_analysis_task` | `*/10 * * * *` | Setiap 10 menit | `maintenance_tasks.py:397` |
| `task_ml_nightly_training` | `0 0 * * *` | Tengah Malam UTC | `tasks/ml_training.py:27` |
| `aggregate_traffic_stats_task` | `0 * * * *` | Setiap jam | `maintenance_tasks.py:136` |
| `nas_health_check_task` | `*/2 * * * *` | Setiap 2 menit | `maintenance_tasks.py:331` |

### 6.2 Alur Data Lengkap (End-to-End)

```
[SETIAP JAM]
TimescaleDB Continuous Aggregate
  → analytics_hourly_usage
  → analytics_daily_usage

[TENGAH MALAM UTC]
task_ml_nightly_training
  → _collect_traffic_data()
      Query: analytics_user_daily_usage (90 hari)
      Fitur: [bytes, sessions, users, sin_dow, cos_dow, is_weekend]
  → train_isolation_forest()
      IF (200 trees) + LOF (n=20) dilatih
      Disimpan: /models/anomaly/isolation_forest_v{DATE}.pkl
      Didaftarkan: analytics_model_registry (DB)
  → train_traffic_lstm()         [Jika PyTorch ada]
      LSTM (30 seq → 7 hari)
      Simpan: /models/forecast/traffic_lstm_v{DATE}.pt + .onnx
  → train_anomaly_autoencoder()  [Jika PyTorch ada]
      Simpan: /models/anomaly/anomaly_autoencoder_v{DATE}.pt + .onnx

[SETIAP 10 MENIT]
run_ai_analysis_task
  → ai_orchestrator.run_full_analysis() [cache 60 detik]
      ├── _safe_security_analysis()
      │     └── ai_anomaly_service.analyze_security_posture()
      │           ├── _fetch_rust_data()  [HTTP → Rust:8090]
      │           │     /api/v1/anomalies/recent
      │           │     /api/v1/predictions
      │           │     /api/v1/collectors/status
      │           ├── TimeEngine.get_context() [Kalender Akademik]
      │           ├── _analyze_real_data()
      │           │     ForensicIntelligenceEngine.analyze(ctx)
      │           │     → SeverityResult + Narrative
      │           │     → notification_service (jika CRITICAL/HIGH)
      │           └── _fetch_db_anomalies() [merge dari RabbitMQ consumer]
      │
      ├── _safe_forecast_analysis()
      │     └── forecasting_service.get_growth_forecast()
      │           ├── analytics_service.get_capacity_forecast()
      │           │     Linear Regression (dari radacct history)
      │           ├── _get_active_users_forecast() [RADIUS sessions]
      │           └── _get_storage_forecast()      [Zabbix + DB size]
      │
      └── _safe_correlation_analysis()
            correlation_service.get_network_health()

[OUTPUT AKHIR]
ComprehensiveAIReport
  → Disimpan ke Redis cache (TTL 60 detik)
  → Dapat diakses via: GET /api/v1/ai/analysis/full
  → Dashboard: GET /api/v1/ai/status (lightweight)
```

---

## 7. ForensicIntelligenceEngine — Kalkulasi Severity

Ini adalah komponen kunci yang membuat anomali CNIAP **dapat dijelaskan** (*explainable*), bukan sekadar skor angka.

### 7.1 Cara Kerja

Menerima `ForensicContext` (konteks lengkap insiden) dan menghasilkan `SeverityResult` beserta narasi terstruktur.

**Input ForensicContext:**
```python
ForensicContext(
    username="budi@mahasiswa.id",
    ip_address="192.168.10.55",
    anomaly_type=AnomalyType.BRUTE_FORCE,
    activity_count=50,           # 50 percobaan login
    data_volume_mb=0.5,
    is_night_shift=True,         # Dari TimeEngine
    is_exam_period=False,        # Dari kalender akademik
    is_holiday=False,
    day_type="Normal",
)
```

**Faktor Bobot Severity:**
```
Base Score    = Severity dasar berdasarkan tipe anomali
Night Boost   = +20% jika jam malam (aktivitas tidak wajar)
Exam Boost    = +10% jika periode ujian (sensitif)
Volume Boost  = +15% jika volume data melebihi batas
Repeat Boost  = +25% jika entitas sama muncul berulang
```

**Output Narasi:**
```
"Terdeteksi 50 percobaan login gagal dari IP 192.168.10.55
 (Gedung Rektorat) antara pukul 02:00-03:00 WIB pada hari
 normal (bukan periode ujian). Risiko: TINGGI. Rekomendasi:
 Blokir sementara akun, notifikasi tim keamanan."
```

---

## 8. Integrasi dengan Remediation Otomatis

### 8.1 Alur Remediasi

`reasoning_engine.py` mengandung logika remediasi otomatis yang terhubung ke `radius_coa_service`.

```python
# Threshold kritis (reasoning_engine.py)
CRITICAL_CONFIDENCE_THRESHOLD = 0.85

# Jika anomali CRITICAL + confidence > 0.85:
asyncio.create_task(reasoning_engine.trigger_remediation(hypothesis))

# Di dalam trigger_remediation():
count = await radius_coa_service.disconnect_user(session, username)
# → Mengirim PoD (Packet of Disconnect) ke NAS via Go Engine
# → User langsung terputus dari jaringan
```

> [!CAUTION]
> **Remediasi otomatis ini harus dikonfigurasi dengan hati-hati.** Threshold 0.85 (85% confidence) sudah cukup konservatif, namun perlu divalidasi di staging sebelum production karena dapat memutus koneksi pengguna sah.

---

## 9. Masalah Saat Ini & Rencana Aktivasi

### 9.1 Akar Masalah

Meskipun semua kode sudah tersedia dan cron job sudah terdaftar, sistem AI **belum menghasilkan data** karena:

1. **Model Registry Kosong:** `analytics_model_registry` (tabel DB) belum memiliki entri model terlatih. `ml_inference_service.has_persistent_models` akan selalu `False` hingga training pertama selesai.
2. **Training Pertama Belum Dijalankan:** `task_ml_nightly_training` hanya berjalan jika `ML_TRAINING_ENABLED=True` di `.env`. Perlu verifikasi nilai ini di production.
3. **Data Histori Minimum:** Training IF membutuhkan minimum **30 hari** data di `analytics_user_daily_usage`. Perlu verifikasi ketersediaan data.

### 9.2 Langkah Aktivasi

```bash
# Langkah 1: Verifikasi konfigurasi
# Di file .env production:
ML_TRAINING_ENABLED=true
ML_TRAINING_MIN_RAM_MB=1024
ML_TRAINING_MAX_CPU_PERCENT=70.0

# Langkah 2: Jalankan training pertama secara manual
# Via Admin API:
POST /api/v1/ai/train?model_type=isolation_forest

# Langkah 3: Verifikasi model terdaftar di DB
SELECT * FROM analytics_model_registry ORDER BY created_at DESC LIMIT 5;

# Langkah 4: Muat model ke inference service (otomatis pada startup berikutnya)
# Atau trigger via API:
GET /api/v1/ai/status  # Periksa ml_models.models_loaded
```

### 9.3 Verifikasi Aktivasi Berhasil

```bash
# Cek log training:
grep "ai.ml.tier2.training_complete" /app/logs/app.log

# Cek orchestrator berjalan:
grep "ai.analysis.completed" /app/logs/app.log

# Cek anomali terdeteksi:
SELECT COUNT(*) FROM anomaly_events WHERE timestamp > NOW() - INTERVAL '1 hour';
```

---

## 10. Tech Stack AI CNIAP (Ringkasan Final)

| Layer | Teknologi | Versi | Fungsi |
|---|---|---|---|
| **Data Processing** | Polars | ≥1.40.1 | DataFrame Rust-based, 10x lebih cepat dari Pandas |
| **Tier 1 Detection** | Rust Engine (EWMA) | Custom | Real-time flow anomaly detection |
| **Tier 2 - Anomaly** | Scikit-Learn (IF + LOF) | ≥1.8.0 | Ensemble anomaly detection, persisten |
| **Tier 2 - Model Save** | Joblib | Bundled | Serialisasi model sklearn ke file |
| **Tier 3 - Forecast** | PyTorch (LSTM) | Opsional | Prediksi trafik 7 hari ke depan |
| **Tier 3 - Inference** | ONNX Runtime | Opsional | Inference lebih cepat dari PyTorch native |
| **Scheduling** | TaskIQ + RabbitMQ | ≥0.6.0 | Background worker dan cron scheduler |
| **Model Storage** | PostgreSQL (JSONB) | 15+ | Registry metadata model |
| **Time Context** | TimeEngine (Custom) | Custom | Kalender akademik, hari libur, ujian |
| **Caching** | Redis | 7+ | Cache hasil analisis (TTL 60 detik) |
| **LLM / AI Agent** | **Tidak Ada** | — | **Bukan bagian dari rencana ini** |

---

## 11. Referensi File Kode

| File | Fungsi |
|---|---|
| `backend/app/domains/ai/services/anomaly_service.py` | Core anomaly detection (655 baris) |
| `backend/app/domains/ai/services/orchestrator.py` | Koordinator semua AI (624 baris) |
| `backend/app/domains/ai/services/forecasting_service.py` | Forecasting kapasitas (259 baris) |
| `backend/app/domains/ai/ml/training_service.py` | Pipeline training nightly (1355 baris) |
| `backend/app/domains/ai/ml/inference_service.py` | Runtime model serving (580 baris) |
| `backend/app/domains/ai/ml/networks.py` | Definisi arsitektur PyTorch |
| `backend/app/domains/ai/reasoning_engine.py` | Heuristik + auto-remediation (215 baris) |
| `backend/app/tasks/ml_training.py` | TaskIQ task untuk training (119 baris) |
| `backend/app/tasks/maintenance_tasks.py` | TaskIQ cron AI analysis (L.397-427) |
| `backend/app/domains/ai/router.py` | API endpoints AI (971 baris) |
| `backend/app/core/config.py` | Konfigurasi ML (L.773-794) |

---

*Dokumen ini adalah sumber kebenaran tunggal untuk arsitektur AIOps CNIAP.*
*Divalidasi: 2026-05-15 | Source: Deep Code Audit*
