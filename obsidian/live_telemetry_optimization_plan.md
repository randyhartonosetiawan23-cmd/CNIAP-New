# RENCANA IMPLEMENTASI: OPTIMASI AGREGASI TELEMETRI LIVE NAS

<!-- 2026-07-20 / Update frontend references / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

**Tanggal:** 2026-07-20  
**Operational Year:** 2026  
**Klasifikasi:** Optimasi Performa L7 & Real-Time Cache  
**Referensi Aturan:** [Rule 1, Rule 2, Rule 7, Rule 16]

---

## 1. TUJUAN & DESAIN ARSITEKTUR
Tujuan dari optimasi ini adalah memindahkan beban kalkulasi real-time telemetry (sesi aktif, online/offline, degradasi, throughput bandwidth, dsb.) dari sisi klien (Frontend browser `.reduce` calculations) ke sisi backend (FastAPI + Redis Pipeline) secara tersentralisasi.

### Sebelum Optimasi (Client-Side Aggregation):
1. Frontend menarik seluruh daftar perangkat NAS (`limit=100` secara default, memotong data NAS jika > 100).
2. Frontend menghitung sum/agregasi di memory client.
*   **Masalah:** Bottleneck bandwidth jika daftar NAS > 1000, data summary terpotong akibat limitasi default `/radius/nas` API, dan pemborosan CPU browser klien.

### Setelah Optimasi (Backend Redis Pipeline + 5s Cache):
1. Backend menyediakan endpoint `/api/v1/radius/nas/telemetry/summary` yang mengagregasikan status live dari semua perangkat monitored secara instant.
2. Menggunakan Redis Pipeline untuk menarik data dari `settings.REDIS_DB_RUST` (DB 2) dan `settings.REDIS_DB_GO` (DB 1) dalam satu kali request network roundtrip (Sangat cepat!).
3. Hasil agregasi disimpan di Redis cache selama 5 detik (`radius:nas:telemetry:summary`) untuk menghindari CPU thrasher di backend saat multi-user memantau dashboard.
4. Frontend memanggil endpoint summary ini secara berkala setiap 5 menit (atau reaktif via WebSocket) tanpa perlu menarik data mentah seluruh NAS.

---

## 2. DETAIL RENCANA EKSESKUSI

### Langkah 1: Backend FastAPI (Schema & Router)
*   **Schema Baru:** Buat skema Pydantic `NasTelemetrySummary` di `backend/app/domains/radius/schemas/nas.py`.
    ```python
    class NasTelemetrySummary(BaseModel):
        total: int
        online: int
        offline: int
        degraded: int
        sessions: int
        traffic_in_bps: int
        traffic_out_bps: int
        average_latency_ms: float
        availability_pct: float
        failed_auth: int = 0
    ```
*   **Logic Service Baru:** Buat method `get_nas_telemetry_summary` di `NasService` (`backend/app/domains/radius/services/nas_service.py`).
    *   Query monitored NAS IDs.
    *   Gunakan Redis pipeline untuk menarik seluruh keys `telemetry:nas:{nas_id}:state`.
    *   Iterasi dan kalkulasikan total sesi aktif, latency rata-rata, throughput RX/TX, dsb.
*   **Endpoint Baru:** Tambahkan route `/radius/nas/telemetry/summary` di `backend/app/domains/radius/router.py` dengan proteksi Redis cache 5 detik.

### Langkah 2: Frontend Vite/React
*   **Type definition:** Tambahkan interface `NasTelemetrySummary` di `frontend/src/app/radius/nas/nas-inventory.types.ts`.
*   **Client Fetcher:** Daftarkan fungsi pemanggil `getNasTelemetrySummary()` di frontend API layer.
*   **Component Refactoring:** Ubah dashboard page view untuk memanggil API summary live telemetry ini, lalu integrasikan ke dashboard card `<NasObservabilityGrid>` secara mulus!

---

## 3. LANGKAH PENJAMINAN MUTU (QUALITY ASSURANCE)
1. Menghindari suppression warning (`# noqa` / `@ts-ignore`) untuk mematuhi **Rule 11 (Zero-Warning Standard)**.
2. Menjalankan `pnpm tsc --noEmit` untuk menjamin compiler TypeScript bersih dari error tipe data.
3. Menjalankan test regression unit/integration backend.

---

*Rencana disiapkan oleh Antigravity (2026-05-18) — Siap dieksekusi secara instan.*
