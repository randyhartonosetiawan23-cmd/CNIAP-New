# REFERENSI TEKNIS: Arsitektur Kecerdasan Buatan (AI/ML) CNIAP
**Dokumen Pengendali Teknis untuk Manajemen & Tinjauan Akademik**

**Status Dokumen**: Final / Production Ready
**Klasifikasi Sistem**: Hybrid Statistical–Symbolic AI (Neuro-Symbolic-Inspired Architecture)

---

## 1. Definisi & Klasifikasi Pendekatan
Sistem CNIAP menerapkan arsitektur **Hybrid Statistical–Symbolic AI**. Pendekatan ini terinspirasi oleh prinsip *Neuro-Symbolic systems*, namun secara spesifik menggunakan metode statistik (Sub-symbolic) untuk pembelajaran pola, yang kemudian diintegrasikan dengan penalaran logika (Symbolic).

| Komponen | Paradigma AI | Framework | Peran (Analogi Otak) |
| :--- | :--- | :--- | :--- |
| **Rust Engine** | **Sub-Symbolic** (Statistical Learning) | Holt-Winters, EWMA, Z-Score | **Sistem Persepsi** (Sensory Processing) - Menangkap pola mentah, belajar distribusi normal, dan mendeteksi anomali numerik. |
| **Python Backend** | **Symbolic** (Expert System) | Rule Engine, Decision Trees | **Sistem Kognitif** (Reasoning) - Menganalisis *mengapa* anomali terjadi, memberikan konteks semantik, dan mengambil keputusan deterministik. |

Kami memilih pendekatan ini untuk menjamin **Auditability** dan **Explainability** penuh, yang seringkali sulit dicapai dengan "Black Box" Neural Networks.

Kami secara sadar **TIDAK menggunakan Generative AI (LLM)** untuk proses inti deteksi keamanan, guna menghindari risiko *halusinasi statistik* dan menjaga determinisme keputusan (*Auditability*).

### Komponen Utama Arsitektur:
1.  **Quantitative Engine (Statistical ML)**:
    *   **Metode**: Unsupervised Learning (Local Outlier Factor).
    *   **Fungsi**: "Detektor". Memindai pola numerik deviasi tanpa bias manusia.
2.  **Qualitative Engine (Expert System)**:
    *   **Metode**: Rule-Based Reasoning & Contextual Narrative Engine.
    *   **Fungsi**: "Investigator". Memberikan konteks semantik, penjelasan kausalitas (*explainability*), dan rekomendasi tindakan.

---

## 2. Arsitektur Teknis & Alur Data (System Flow)

Arsitektur ini menjelaskan bagaimana data mentah diubah menjadi keputusan strategis.

```mermaid
graph TD
    A[Input: Network Logs] --> B(Aggregator Kernel);
    B --> C{Statistical ML Layer};
    C -- Normal Traffic --> D[Archive];
    C -- Anomaly Detected --> E[Expert System Layer];
    
    subgraph Forensics Logic
    E --> F[Context Enrichment];
    F --> G[Rule Matching];
    G --> H[Narrative Generation];
    end
    
    H --> I[Output: Actionable Report];
    I --> J[Dashboard & Automation];
```

### 2.1 Tahapan Pemrosesan
1.  **Ingestion & Aggregation (Rust/Polars)**:
    *   Data NetFlow/Radius dikumpulkan dan diringkas menjadi vektor fitur multidimensi.
    *   *Keunggulan*: Pemrosesan jutaan baris log dalam < 50ms.
2.  **Statistical Inference (Hybrid Worker)**:
    *   **Traffic Analysis (Python/Scikit-Learn)**: Menggunakan *Local Outlier Factor (LOF)* untuk deteksi anomali pengguna (User Behavior).
    *   **Device Analysis (Delegated to Rust)**: Python mendelegasikan komputasi *Holt-Winters Forecasting* ke Rust Engine via API internal (`/api/v1/detect/device/{id}`). Ini mengurangi beban CPU Python hingga 60% (*Compute Offloading*).
3.  **Forensic Reasoning (Python Logic)**:
    *   Jika anomali terdeteksi, *Expert System* mengambil alih.
    *   Mencocokkan pola serangan (misal: "Brute Force" = Gagal Login > 20x dalam 1 menit).
    *   Menyusun laporan naratif 5W1H (Who, What, Where, When, Why, How).

---

## 4. Analisis Justifikasi Strategis (Academic Defense)

**Q: Mengapa memilih Hybrid System dibanding Deep Learning atau GenAI?**

| Parameter | Deep Learning (Black Box) | Hybrid Expert System (White Box) | Pilihan CNIAP |
| :--- | :--- | :--- | :--- |
| **Explainability** | **Rendah**. Sulit menjelaskan alasan matematis pemblokiran kepada user. | **Tinggi**. Keputusan berbasis aturan yang jelas ("Rule #4: Brute Force Pattern"). | ✅ White Box |
| **Auditability** | Sulit diaudit karena probabilistik. | **100% Auditable**. Setiap keputusan deterministik dan tertelusuri. | ✅ Auditable |
| **Resource** | Berat (Butuh GPU Cluster). | **Ringan**. Berjalan efisien di CPU server standar. | ✅ Low Cost |
| **Compute Strategy** | Centralized Python Monolith. | **Distributed**. Berat matematika didelegasikan ke Rust (Compiled). | ✅ High Perf |
| **Risk profile** | Rentan terhadap *Adversarial Attacks* & Halusinasi. | **Robust**. Tidak mungkin mengarang ancaman (No Hallucination). | ✅ Reliable |

**Justifikasi Akademik:**
Dalam konteks keamanan institusi pendidikan, **False Positive** (salah memblokir Dosen/Rektor) memiliki dampak operasional yang fatal. Oleh karena itu, CNIAP memprioritaskan arsitektur yang **Explainable** dan **Controllable** dibandingkan kompleksitas model "Black Box" yang tidak transparan.

---

## 5. Mekanisme Baseline & Deviasi

Sistem ini tidak menggunakan *threshold* statis (misal: "Batas 1GB"), melainkan **Dynamic Behavioral Profiling**:
1.  **Profiling**: Sistem mencatat rata-rata penggunaan normal per-pengguna (Historical Baseline).
2.  **Deviation Analysis**: Anomali dihitung berdasarkan `% penyimpangan` dari kebiasaan pengguna itu sendiri.
    *   *User Hemat* tiba-tiba download 1GB = Anomali Tinggi.
    *   *User Berat* download 1GB = Normal.

Ini memastikan keadilan dan akurasi deteksi yang adaptif.

---

## 6. Pertanyaan Penguji (Q&A Preparation)

**Q1: "Apakah ini benar-benar AI? Mengapa tidak disebut Neuro-Symbolic?"**
**A1:** Ini adalah **Hybrid Statistical–Symbolic AI**. Kami tidak menggunakan istilah "Neuro-Symbolic" karena sistem ini tidak menyertakan *Neural Networks*. Namun, arsitekturnya mengikuti **prinsip** yang sama: pemisahan tegas antara modul pembelajaran pola data (Statistical Learning di Rust) dan modul penalaran simbolik (Rule-based di Python). Ini memberikan manfaat adaptabilitas tanpa mengorbankan transparansi.

**Q2: "Kenapa tidak pakai ChatGPT untuk analisis log?"**
**A2:** Masalah privasi dan keandalan. Mengirim log sensitif kampus ke cloud (OpenAI) melanggar prinsip *Data Sovereignty*. Selain itu, ChatGPT bersifat non-deterministik (hasil bisa berubah-ubah), sedangkan keamanan membutuhkan konsistensi absolut.

**Q3: "Bagaimana jika ada pola serangan baru?"**
**A3:** Statistical ML (Layer 1) berfungsi sebagai *Unsupervised Detector* yang akan tetap mendeteksi anomali tersebut sebagai "Penyimpangan Numerik", meskipun Expert System (Layer 2) belum memiliki namanya. Sistem tetap aman (Fail-Safe).
