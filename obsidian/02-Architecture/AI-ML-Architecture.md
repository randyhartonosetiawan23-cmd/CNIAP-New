---
layout: default
title: AI & Machine Learning Architecture
date_created: 2026-04-03
---
# AI & Machine Learning Architecture Analysis (2026-Ready)

## 1. Pendekatan Arsitektur (Intelligence Plane)
Sesuai dengan praktik arsitektur Zero Trust & *observability-first* di CNIAP, modul Machine Learning diposisikan khusus sebagai **Intelligence Plane**. Artinya:
- Plane AI/ML berjalan secara independen dan non-blocking. Kegagalan atau lag pada sisi ML **tidak akan berdampak (fail-safe)** pada performa otentikasi jaringan (*Control Plane* seperti layanan RADIUS) atau traffic handling utama.
- Interaksi sistem terpusat melalui antrean task asynchronous (TaskIQ + RabbitMQ) guna memastikan skalabilitas tinggi untuk data analitik.

## 2. Teknologi & Stack Utama AI/ML
Platform dirancang menggunakan *tooling* modern dan efisien, menghindari *overhead* komputasi besar yang tidak perlu. Spesifikasi stack:

- **SciKit-Learn (`>=1.8.0`)**  
  Digunakan dalam `Anomaly Service` untuk pendeteksian anomali lalu lintas jaringan mendadak (Tier 2). Model seperti algoritma `IsolationForest` dijalankan pada lapisan ini untuk memisahkan lalu lintas normal (*baseline*) dan tak wajar secara efisien.
  
- **PyTorch CPU-Only (`torch>=2.7.0`) & ONNX (`>=1.18.0`)**  
  Digunakan pada lapisan *Deep Learning* untuk pemodelan pola traffic secara mendalam (*time-series forecasting*) seperti penggunaan arsitektur **LSTM / GRU** (Tier 3).
  Proses eksekusi jaringan saraf ini diserialisasi dan dijalankan secara andal lewat modul **ONNX Runtime Engine** (`onnxruntime>=1.22.0`). Sistem menerapkan **Automated Adaptive Inference**:
  - Prioritas utama menggunakan ONNX session untuk efisiensi CPU maksimal.
  - Fallback otomatis ke PyTorch `state_dict` jika binary ONNX tidak ditemukan.
  - Metadata `engine_type` diekspos ke frontend (NOC Dashboard) untuk transparansi operasional (*No-Gap Integration*).

- **Data Engineering (Polars & PyArrow)**  
  Tansformasi dan manipulasi data yang besar akan diolah memakai **Polars** (`polars[rtcompat]>=1.38.1`) yang kompatibel pada CPU tanpa set instruksi usang, serta **PyArrow (`>=14.0.0`)** guna optimalisasi format **zero-copy memory allocation**, mengatasi isu kehabisan RAM yang sering terjadi jika menggunakan Pandas lama.

- **Analisis Saintifik**  
  Menggunakan ekosistem **SciPy (`>=1.17.1`)** dan **Statsmodels (`>=0.14.0`)** untuk proyeksi tren konvensional yang tak mewajibkan *neural net* (contoh: ARIMA / SARIMAX).

## 3. Sistem Tiered Anomaly Detection
Sistem AI mengkategorikan insiden keamanan dalam 3 lapisan bertahap agar tidak menghabiskan CPU secara terus-menerus:
- **Tier 1 (Rust Engine Filter)**: Heuristik dan filtering ekstrim, *live-streaming* deteksi volumetrik dilakukan pada Rust tanpa intervensi AI berat.
- **Tier 2 (ML - Scikit-Learn)**: Inspeksi lanjutan melalui metrik statistik AI yang mengevaluasi peringatan di RabbitMQ sebelum menindaklanjutinya.  
- **Tier 3 (Deep Net - LSTM / ONNX)**: Engine tingkat tinggi untuk mencari kerentanan keamanan tersembunyi yang kompleks.

## 4. Siklus Pelatihan & Inferensi (*Nightly Pipeline*)
- Logika AI ditempatkan secara rapi dan domain-driven di `backend/app/domains/ai/`.
- Terdapat metode penjadwalan **Nightly Training Pipeline** `training_service.py` untuk menyesuaikan pemahaman trafik baru dari jam 00:00 - 04:00 UTC saat jaringan sepi.
- Modul pendamping AI seperti `reasoning_engine.py` dan `recommendation_engine.py` tidak hanya bertugas melapor grafik trafik (*forecasting*), melainkan secara otomatis mengeluarkan taktik mitigasi (*Reasoning Action Plan*) dari anomali agar siap ditindaklanjuti secara langsung.

**Kesimpulan Standar Operasional (2026):**
Arsitektur disusun berdasarkan prinsip "Sederhana, Handal, Aman". Fokus pada PyTorch versi *inference CPU* serta isolasi fungsional via asinkron RabbitMQ terbukti sangat cocok untuk platform infrastruktur enterprise yang tak membutuhkan cluster GPU terspesialisasi, melainkan keandalan maksimal (*zero-error / fail-safe*).
