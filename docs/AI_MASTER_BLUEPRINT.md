# CNIAP AI/Master Blueprint: From Detection to Action

Dokumen ini adalah cetak biru teknis (Technical Blueprint) untuk arsitektur kecerdasan CNIAP. Dokumen ini menjelaskan bagaimana mesin deteksi saat ini bekerja dan bagaimana **Pydantic AI** akan dipasang di atasnya sebagai "Layer Agentic".

---

## 🏗️ BAGIAN 1: Fondasi Saat Ini (The Muscle)
Ini adalah sistem yang **sudah berjalan** di kode kita sekarang (`anomaly_service.py`). Fungsinya adalah **Deteksi Cepat**.

### 1.1 Teknolog Stack
*   **Engine**: Scikit-Learn (Python Standard ML Library).
*   **Algorithm**: `LocalOutlierFactor` (Unsupervised Learning).
*   **Accelerator**: `Polars` (Rust DataFrame) untuk memproses jutaan baris data log dalam milidetik.
*   **Trigger**: `TaskIQ` (Background Worker) yang berjalan setiap 5-10 menit.

### 1.2 Cara Kerja (Workflow)
1.  **Ingestion**: Worker mengambil data mentah dari tabel `radacct` (Radius Accounting).
2.  **Aggregation**: Data diringkas oleh Polars menjadi vektor fitur: `[total_bytes, session_duration, auth_failures]`.
3.  **Inference**: Algoritma LOF membandingkan User A dengan "Kerumunan" User lain.
    *   *Apakah User A perilakunya aneh sendiri?*
4.  **Output**: Jika Skor Anomali < -1.5 (Threshold), tandai sebagai ANOMALY.
    *   Result: `{"username": "budi", "score": -2.1, "status": "ANOMALY"}`

### 1.3 Keterbatasan
*   **Bisu**: Dia hanya memberi tahu "Ada yang aneh", tapi tidak tahu "Kenapa aneh".
*   **Pasif**: Dia tidak bisa melakukan apa-apa selain melapor ke DB.

---

## 🧠 BAGIAN 2: Pydantic AI (The Brain)
Ini adalah layer baru yang akan kita terapkan. Fungsinya adalah **Investigasi & Eksekusi**.

### 2.1 Konsep Utama: "Agentic Workflow"
Pydantic AI bukan algoritma matematika, melainkan **Orkestrator**. Dia bertindak seperti "Manajer" yang memiliki akses ke berbagai alat (Tools).

### 2.2 Arsitektur Integrasi (Layering)
Kita tidak mengganti ML lama. Kita menumpuk Pydantic AI di atasnya.

```mermaid
graph TD
    A[Raw Traffic Logs] --> B(Classical ML / Scikit-Learn);
    B -->|Filter: High Efficiency| C{Is Anomaly?};
    C -- No --> D[Ignore / Log Normal];
    C -- YES (Trigger) --> E[🔴 Pydantic AI Agent];
    
    subgraph "The Agentic Layer"
    E --> F[Tool: Get User Logs];
    E --> G[Tool: Check IP Reputation];
    E --> H[Tool: Check Previous Incidents];
    F & G & H --> I(LLM Reasoning Engine);
    I -->|Structured Decision| J[Action Plan];
    end
    
    J --> K{Execution};
    K -->|Option A| L[Block Port (CoA)];
    K -->|Option B| M[Send WhatsApp Alert];
```

### 2.3 Cara Kerja Pydantic AI di CNIAP
Saat ML Lama berteriak "ANOMALI!", Pydantic AI bangun:

1.  **Receiving Context**: "Halo Agent, User 'Budi' skor anomalinya -2.1. Tolong cek!"
2.  **autonomous Investigation (Tool Use)**:
    *   *Agent berpikir*: "Saya perlu lihat log login Budi." -> Memanggil `get_user_logs('budi')`.
    *   *Agent melihat*: "Ada 50 log 'Password Salah' dalam 1 menit."
    *   *Agent berpikir*: "Ini pasti Brute Force. Saya cek IP-nya." -> Memanggil `check_ip('192.168.1.5')`.
    *   *Agent melihat*: "IP ini dari Gedung Rektorat (High Priority)."
3.  **Synthesis (Reasoning)**:
    *   "Ini serangan Brute Force, TAPI karena ini dari Gedung Rektorat, saya tidak boleh asal blokir. Saya harus lapor Admin dulu."
4.  **Structured Output**: Agent menghasilkan objek JSON yang rapi:
    ```json
    {
      "incident_type": "Brute Force Attempt",
      "risk_level": "HIGH",
      "narrative": "User Budi melakukan 50x percobaan login gagal dari Gedung Rektorat.",
      "recommendation": "NOTIFY_ONLY",
      "reason": "Source IP is White-Listed Location (Rectorate)."
    }
    ```

### 2.4 Mengapa "Pydantic" AI?
Kenapa tidak pakai framework lain?
*   **Type-Safe**: Output AI dijamin pasti JSON yang valid. Sistem kita tidak akan *crash* karena AI membalas dengan format yang salah.
*   **Python Native**: Terintegrasi langsung dengan kode Backend FastAPI kita yang penuh dengan Pydantic Models.

---

## 🚀 Kesimpulan Strategi
1.  **Bottom Layer (Si Otot)**: Tetap gunakan **Scikit-Learn + Polars** untuk memproses data massal secara cepat & hemat.
2.  **Top Layer (Si Otak)**: Gunakan **Pydantic AI** untuk menangani *Exception* (Anomali) secara cerdas.

**Hasil Akhir**: Sistem yang cepat mendeteksi (Real-time) tapi juga cerdas dalam merespons (Context-Aware), tanpa membebani resource server secara berlebihan karena Agent hanya bekerja saat diperlukan.
