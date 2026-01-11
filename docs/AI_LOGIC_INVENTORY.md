# Inventory Logic AI / ML & Rules (Status: 2026-01-11)

Dokumen ini adalah inventarisasi lengkap logika deteksi, aturan (rules), dan mekanisme AI yang terimplementasi dalam kode sumber CNIAP v2.

---

## 1. Layer 1: Sub-Symbolic / Statistical Detection (Rust Engine)
**Status**: ✅ Implemented (Internal) | ⚠️ Pending Integration (API Exposure)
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

### Jawaban: **Secara Unit Sudah Lengkap, Secara Sistem BELUM TERINTEGRASI.**

Saya menemukan **Gap Integrasi (Missing Link)** yang kritis:

1.  **Rust Engine** sudah mendeteksi 6 jenis anomali canggih (Scan, Seasonal, EWMA, dll) dan menyimpannya di memori (`recent_anomalies`).
2.  **NAMUN**, Rust Engine **belum membuka endpoint API** untuk mengirim daftar anomali ini ke Python.
3.  **Akibatnya**, Python Backend (`anomaly_service.py`) saat ini hanya menggunakan logika "Demo Mode" atau hitungan kasar (`total_packets > 100000`) untuk menghasilkan report.

### Rekomendasi Perbaikan Cepat (Architecture Fix):

1.  **Rust Side**: Expose endpoint `GET /api/v1/anomalies/recent`.
2.  **Python Side**: Update `anomaly_service.py` untuk mengonsumsi endpoint tersebut dan memetakan:
    *   Rust `ScanPattern` -> Python `PORT_SCAN` payload.
    *   Rust `SeasonalAnomaly` -> Python `TRAFFIC_SPIKE` payload (dengan detail confidence score).

Jika integasi ini dilakukan, klaim **Hybrid Statistical-Symbolic AI** akan menjadi kenyataan operasional, bukan hanya desain.
