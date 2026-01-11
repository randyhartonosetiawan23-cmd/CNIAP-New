# Analisis Evolusi Kecerdasan CNIAP: Classical ML vs Pydantic AI (Agentic)

Dokumen ini membedah arsitektur AI/ML saat ini dan memproyeksikan transformasi yang terjadi jika kita mengadopsi Pydantic AI.

---

## 🟢 Bab 1: AI/ML CNIAP Saat Ini (The "Silent Watchdog")
Sistem kita saat ini menggunakan pendekatan **Statistical Machine Learning**. Fokusnya adalah kecepatan dan efisiensi matematis.

### 1. Cara Kerjanya (The Mechanism)
Kita menggunakan algoritma **Local Outlier Factor (LOF)**.
- **Filosofi**: "Jika sebuah titik data (User) berada sendirian jauh dari kerumunan (Cluster User Lain), maka dia patut dicurigai."
- **Input**: Data mentah (Durasi Sesi, Jumlah Login Gagal, Total Trafik).
- **Proses**:
    1.  **Polars Engine**: Mengumpulkan jutaan baris log dari database dalam hitungan milidetik.
    2.  **Scikit-Learn**: Menghitung jarak antar titik data pengguna.
    3.  **Skoring**: Memberikan skor anomali (-1 untuk anomali, 1 untuk normal).

### 2. Integrasinya (The Wiring)
- Terpasang sebagai **Background Service (TaskIQ Worker)**.
- Berjalan secara terjadwal (misal: setiap 5 menit).
- Hasil deteksi disimpan kembali ke database PostgreSQL dan memicu notifikasi sederhana jika skor > ambang batas.

### 3. Optimalisasinya (The Tuning)
- **Tanpa GPU**: Karena hanya menghitung jarak Euclidean, CPU biasa sudah sangat cepat.
- **Batch Processing**: Data diproses sekaligus per 1000 user, bukan satu-satu.

---

## 🔵 Bab 2: Transformasi Pydantic AI (The "Active Agent")
Jika kita menerapkan Pydantic AI, kita mengubah sistem dari sekadar "Alat Hitung" menjadi "Agen Cerdas" yang bisa mengambil keputusan.

### 1. Apa yang Terjadi? (The Shift)
Pydantic AI membawa **Large Language Model (LLM)** ke dalam loop proses kita.
- **Peran Baru**: Sistem tidak hanya memberitahu "Ada Anomali", tapi menjelaskan "Kenapa ini anomali" dan "Apa yang harus dilakukan".
- **Analogi**: 
    - ML Lama = CCTV yang berbunyi saat ada gerakan.
    - Pydantic AI = Satpam yang melihat CCTV, mengenali wajah pencuri, dan memutuskan untuk menelepon polisi.

### 2. Apa yang Kita Dapatkan? (The Value)
1.  **Narrative Reporting**: Laporan insiden dalam bahasa manusia lengkap (Bahasa Indonesia/Inggris), bukan grafik angka.
2.  **Autonomous Remediation**: Agen bisa diberi "alat" (Function Calling) untuk memblokir port switch atau memutus sesi pengguna secara otomatis jika tingkat kepercayaan dirinya tinggi.
3.  **Contextual Awareness**: Agen bisa melihat riwayat tiket support atau chat log pengguna untuk memutuskan apakah anomali ini benar-benar serangan atau hanya pengguna yang lupa password.

### 3. Penerapan & Integrasinya (The Architecture)
- **Framework**: Menggunakan library `pydantic-ai`.
- **Flow**:
    1.  **Trigger**: ML Lama mendeteksi anomali (Skor tinggi).
    2.  **Agent Wake-up**: Pydantic AI dipanggil hanya untuk data anomali tersebut (Hemat biaya).
    3.  **Reasoning**: Agen menganalisis data konteks tambahan (Siapa user ini? Di mana posisinya?).
    4.  **Action**: Agen memanggil fungsi `block_user()` jika perlu.
    5.  **Report**: Agen menulis laporan ke tabel `investigation_report`.

### 4. Optimalisasinya (The Cost)
- **Hybrid Approach**: Jangan gunakan AI untuk memindai semua trafik (Boros!). Gunakan ML Lama sebagai filter awal, dan Pydantic AI hanya untuk investigasi lanjutan.
- **Structured Output**: Gunakan fitur validasi Pydantic untuk memastikan AI tidak "berhalusinasi" saat memutuskan blokir IP.

## 🟡 Bab 3: Simulasi Hasil (The "User Experience")

Berikut adalah perbedaan nyata informasi yang akan Anda terima:

| Sistem | Output Laporan (Apa yang Anda lihat) |
| :--- | :--- |
| **ML Saat Ini** | `{"user": "budi_123", "z_score": 4.5, "metric": "auth_fail"}` <br> (Hanya data mentah, Anda harus menebak artinya) |
| **Pydantic AI** | *"Pengguna **Budi Santoso (budi_123)** di **Gedung Pascasarjana Lt.2** sedang melakukan percobaan **Brute Force** (50x gagal login dalam 1 menit) menggunakan perangkat **iPhone 13**. Saran: Blokir sementara."* <br> (Laporan naratif lengkap dengan Konteks Lokasi & Perangkat) |

---

## 📝 Kesimpulan
- **AI Saat Ini**: Sangat efisien, cepat, hemat, tapi "bisu" (hanya angka).
- **Pydantic AI**: Cerdas, bisa bertindak, bisa menjelaskan, tapi lebih berat secara resource/biaya.

**Saran Strategis**: Pertahankan ML Lama sebagai "Saringan Awal", dan gunakan Pydantic AI sebagai "Ditektif" yang bekerja hanya saat alarm berbunyi.
