# CNIAP v2: Decision Intelligence Architecture
**Blueprint System Intelligence & Integration Strategy**
**Status**: Living Document | **Last Updated**: 2026-01-11

---

## 1. Filosofi Inti: "Decision Intelligence"
CNIAP bukan sekadar alat monitoring. CNIAP adalah **Decision Intelligence System** yang mengubah data mentah menjadi keputusan operasional yang bijak.

*   **Intelligence** = Kemampuan menghubungkan titik-titik data (Data Points) menjadi Konteks.
*   **Decision** = Kemampuan mengambil tindakan (Action) berdasarkan Konteks tersebut.

Kami meninggalkan paradigma "Alerting Spam" dan beralih ke "Situational Awareness".

---

## 2. Arsitektur Tiga Lapis (The Intelligence Stack)

Sistem ini dibangun di atas tiga lapisan yang saling berkomunikasi:

### Layer 1: Unified Observability (The Senses)
*Fungsi: Mengubah Data Mentah menjadi Sinyal (Signals)*

Data dinormalisasi dari berbagai sumber menjadi format standar, bukan silo terpisah.

| Sumber Data | Tipe Sinyal | Contoh Metrik |
| :--- | :--- | :--- |
| **Rust Engine (NetFlow)** | Traffic Pattern | Bytes/sec, Unique IPs, Protocol Frequency |
| **FreeRADIUS** | User Behavior | Login Success/Fail, Session Duration, Roaming |
| **Zabbix** | Infrastructure Health | CPU Load, Interface Error, Latency, Temperature |
| **Identity (LDAP/DB)** | Entity Profile | Role (Dosen/Mhs), Device Type (IoT/Laptop) |
| **Topology** | Spatial Context | Gedung A, Lantai 2, Ruang Server, AP-Corridor |
| **Time Engine** | Temporal Context | Jam Kerja, Hari Libur, Minggu Ujian, Tengah Malam |

### Layer 2: Statistical Anomaly Detection (The Instinct)
*Fungsi: Menemukan Penyimpangan Numerik (Sub-Symbolic)*

Layer ini tidak "berpikir", hanya "merasakan" ketidakwajaran angka. Dijalankan oleh **Rust Engine** untuk kecepatan tinggi.

*   **Algorithms**:
    *   **Holt-Winters**: Deteksi penyimpangan musiman (e.g. Trafik tinggi jam 3 pagi - Anomali Musiman).
    *   **EWMA (Z-Score)**: Deteksi lonjakan tiba-tiba (e.g. 500% spike dalam 1 menit - Burst).
    *   **Scan Heuristics**: Deteksi pola rekognisi (e.g. 50 port berbeda dalam 5 detik).
*   **Output**: `AnomalyEvent` (Raw Signal).

### Layer 3: Symbolic Logic & Reasoning (The Brain)
*Fungsi: Memberikan Makna dan Keputusan (Symbolic Context)*

Dijalankan oleh **Python Logic Engine**. Menerima `AnomalyEvent` dari Layer 2 dan menggabungkannya dengan Konteks (Layer 1).

**Rumus Keputusan:**
```
DECISION = (ANOMALY_SIGNAL + ENTITY_CONTEXT + SITUATIONAL_CONTEXT) -> POLICY_ACTION
```

#### Contoh Logika Berbasis Konteks:

**Skenario 1: Download Besar (10GB)**
*   **Konteks A**: User = `Mahasiswa`, Lokasi = `Kantin`, Waktu = `Jam Makan Siang`.
    *   *Keputusan*: **Low Severity**. Mungkin download game/film. -> *Action*: QoS Throttle Only.
*   **Konteks B**: User = `Staff Keuangan`, Lokasi = `Ruang Server`, Waktu = `Jam 2 Pagi`.
    *   *Keputusan*: **CRITICAL Severity**. Indikasi *Data Exfiltration*. -> *Action*: Block Port + Alert Admin.

---

## 3. Integrasi Lintas Fitur (The Nervous System)

AI tidak berdiri sendiri. Ia adalah perekat antar fitur.

1.  **FreeRADIUS Integration**:
    *   *Role*: Enforcer.
    *   *Flow*: AI mendeteksi akun kompromi -> AI kirim perintah `CoA-Disconnect` ke FreeRADIUS -> User ditendang.

2.  **Zabbix Integration**:
    *   *Role*: Validator.
    *   *Flow*: AI deteksi "Trafik Drop" -> Cek Zabbix "Interface Down?" -> Jika Ya, ini Masalah Teknis (bukan Anomali Security).

3.  **Policy Engine Integration**:
    *   *Role*: Rulebook.
    *   *Flow*: AI tidak *hardcode* hukuman. AI bertanya ke Policy: "Apa hukuman untuk 'High Severity' bagi 'Dosen'?" -> Policy menjawab: "Notify Only".

4.  **Automation Integration**:
    *   *Role*: Executor.
    *   *Flow*: AI merekomendasikan "Isolasi VLAN" -> Automation Runner (Nornir) mengeksekusi script switch config.
    
5.  **Notification System Integration**:
    *   *Role*: Messenger.
    *   *Flow*: AI ("Critical Anomaly") -> Logic Reporter ("Narrative") -> Notification Service (Persist to DB) -> Frontend (Toast & Bell).

---

## 4. Evolusi Dashboard (Situation Room)

Dashboard CNIAP berevolusi dari sekadar "Grafik Statistik" menjadi "Situation Room".

*   **Hierarki Visual**: Gedung -> Lantai -> Ruangan -> Perangkat.
*   **Contextual Overlay**: Saat melihat AP, user melihat:
    *   Load saat ini vs Baseline Normal (AI).
    *   Daftar User berisiko di AP tersebut (Identity).
    *   Status fisik AP (Zabbix).
*   **Narrative Reporting**: "Gedung A mengalami lonjakan trafik jam 10:00 karena *Update OS Massal* (Pattern: Apple CDN), bukan serangan."

---

## 5. Roadmap Menuju Neuro-Symbolic (Future)

Arsitektur ini didesain **Forward-Compatible**.
Saat ini kita menggunakan "Statistical Learning" (Sub-symbolic) + "Logic Rules" (Symbolic).
Di masa depan, kita bisa mengganti atau menambah modul statistik dengan **Deep Neural Network** tanpa merombak logika symbolic di atasnya.

*   *Current*: Rust (Holt-Winters) -> Python (Rules).
*   *Future*: Rust (Transformer/LSTM) -> Python (Rules).

Ini menjamin CNIAP tetap relevan secara teknologi dalam jangka panjang.
