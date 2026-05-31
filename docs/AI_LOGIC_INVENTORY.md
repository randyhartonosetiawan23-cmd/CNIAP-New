# Inventory Logic AI / ML & Rules (Status: 2026-05-31)

<!--
[2026-05-31 Codex]
CHANGE  : Corrected the AI/ML inventory to reflect the current Rust-to-backend runtime path.
REASON  : The previous version still described Rust anomaly exposure as pending and implied the backend was using demo-only anomaly logic.
IMPACT  : Documentation only; no runtime behavior change.
REF     : backend/app/domains/ai/services/anomaly_service.py, backend/app/domains/ai/ml/inference_service.py, rust_engine/src/anomaly.rs, rust_engine/src/prediction.rs
-->

Dokumen ini adalah inventarisasi lengkap logika deteksi, aturan (rules), dan mekanisme AI yang terimplementasi dalam kode sumber CNIAP v2.

---

## 1. Layer 1: Sub-Symbolic / Statistical Detection (Rust Engine)
**Status**: ✅ Implemented (Internal + Backend Integration)
**Lokasi**: `rust_engine/src/anomaly.rs`

Layer ini bekerja pada level paket/flow jaringan dengan kecepatan tinggi. Logika bersifat **unsupervised** atau **statistical baseline**.

| No | Tipe Intelejen | Nama Logika | Deskripsi Teknis & Threshold |
| :--- | :--- | :--- | :--- |
| 1. | **Statistical** | **Adaptive EWMA Burst** | Menggunakan *Exponentially Weighted Moving Average* untuk membentuk baseline dinamik per-IP. <br> **Rule**: Trigger jika `Z-Score > 3.0` (3 Sigma Deviation). |
| 2. | **Statistical** | **Seasonal Anomaly (HW)** | Menggunakan *Holt-Winters Forecasting* untuk memprediksi trafik per-jam. <br> **Rule**: Trigger jika deviasi > 300% (`ratio > 3.0`) dari prediksi. |
| 3. | **Heuristic** | **Volume Anomaly** | Deteksi transfer data masif yang tidak wajar. <br> **Rule**: `Bytes > 100 MB` per flow. |
| 4. | **Heuristic** | **Port Anomaly** | Deteksi penggunaan port tinggi yang mencurigakan. <br> **Rule**: `DstPort > 10000` AND `Bytes > 10 MB`. |
| 5. | **Heuristic** | **Scan Pattern** | Deteksi indikasi scanning jaringan (reconnaissance). <br> **Rule**: `> 50 Unique Destination IPs` dalam 5 menit. |
| 6. | **Protocol** | **Suspicious Protocol** | Deteksi covert channel atau tunneling tidak sah. <br> **Rule**: Protocol match `GRE (47)`, `ESP (50)`, `AH (51)`. |

---

## 2. Layer 2: Symbolic / Expert Reasoning (Python Backend)
**Status**: ✅ Implemented (Logic Templates) | ⚠️ Partial Data Feed
**Lokasi**: `backend/app/domains/analytics/services/logic_reporter.py`

Layer ini memberikan "makna" (Semantics) pada data anomali dan menentukan tindakan (Action).

| No | Tipe Logika | Nama Rule | Deskripsi & Trigger Logic |
| :--- | :--- | :--- | :--- |
| 1. | **Reasoning** | **BRUTE_FORCE** | Analisa pola kegagalan otentikasi. <br> **Indikator**: Login gagal beruntun > N kali. <br> **Action**: Auto-block IP & Recommendation Reset Password. |
| 2. | **Reasoning** | **DATA_EXFILTRATION** | Analisa kebocoran data. <br> **Indikator**: Upload volume besar dengan durasi cepat ke host eksternal. <br> **Action**: Interview User & Check DLP Logs. |
| 3. | **Reasoning** | **SUSPICIOUS_SITE_ACCESS** | Analisa akses konten terlarang/berisiko. <br> **Indikator**: Akses ke domain Blacklist atau kategori Gambling/Malware. <br> **Action**: Block Domain & User Advice. |
| 4. | **Reasoning** | **TRAFFIC_SPIKE** | (Generic) Deteksi lonjakan beban jaringan. <br> **Indikator**: Agregat trafik global > Threshold statis. |

---

## 3. Analysis: Apakah Sudah Lengkap?

### Jawaban: **Secara unit dan runtime utama sudah terintegrasi; sisanya adalah layer fallback/support.**

Rute operasional yang aktif sekarang adalah:

1.  **Rust Engine** mendeteksi anomali dan forecasting trafik di hot path (`rust_engine/src/anomaly.rs`, `rust_engine/src/prediction.rs`).
2.  **Backend AI service** mengonsumsi hasil Rust melalui `anomaly_service.py` dan `ml_inference_service.py`, lalu menerjemahkannya ke read model, reasoning, dan forensic output.
3.  **Python ML utilities** seperti `adaptive_forecast.py`, `profiling_service.py`, dan `fingerprinting.py` dipakai sebagai fallback/support, bukan sebagai sumber kebenaran utama untuk anomaly runtime.

### Pembagian peran yang benar

| Layer | Peran | Status runtime |
| :--- | :--- | :--- |
| Rust `anomaly.rs` | Statistical anomaly detection real-time | `active` |
| Rust `prediction.rs` | Holt-Winters forecasting real-time | `active` |
| Backend `anomaly_service.py` | Consume Rust signals + forensic reasoning | `active` |
| Backend `ml_inference_service.py` | Persistent inference ensemble (IsolationForest / LOF / optional LSTM / autoencoder) | `active` bila model tersedia |
| `adaptive_forecast.py` | Fallback forecasting helper | `fallback` |
| `profiling_service.py` | Low-level device profiling helper | `support` |
| `fingerprinting.py` | Device classification enrichment | `support` |

### Catatan teknis

- Dokumentasi lama yang menyebut Rust belum diekspos ke backend sudah tidak akurat lagi.
- Yang masih tersisa adalah validasi model, retensi artefak, dan penajaman ambang anomali per domain data.
