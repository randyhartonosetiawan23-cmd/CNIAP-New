# Ikhtisar Arsitektur Frontend (Frontend Architecture Overview)

Dokumen ini menjelaskan arsitektur teknis, standar aksesibilitas, dan pedoman pengembangan untuk Frontend CNIAP yang dibangun di atas **Next.js 16** dan **React 19**.

---

## 1. Tumpukan Teknologi (Tech Stack)

| Teknologi | Versi | Peran & Tujuan |
| :--- | :--- | :--- |
| **Next.js** | 16.x | *App Router Framework*. Menangani routing, server-side rendering, dan optimasi performa. |
| **React** | 19.x | *UI Library*. Menggunakan fitur modern seperti Server Components, Suspense, dan Actions. |
| **TypeScript** | 5.x | *Type Safety*. Menjamin integritas data dan meminimalkan runtime error. |
| **Tailwind CSS** | 4.x | *Utility-First CSS*. Styling cepat, konsisten, dan file CSS yang kecil di produksi. |
| **Zustand** | 4.x | *State Management*. Pengelolaan state global yang ringan (opsional, karena Server State diutamakan). |
| **Recharts / ECharts** | 5.x | *Data Visualization*. Grafik interaktif performa tinggi untuk dashboard analitik. |

---

## 2. Struktur Proyek (Project Structure)

Kami menerapkan struktur yang berorientasi fitur (*Feature-First*), mengelompokkan kode berdasarkan domain bisnis, bukan jenis file.

```
frontend/src/
├── app/                    # Next.js App Router (Routes & Pages)
│   ├── (auth)/             # Grup Route Auth (Login, Register)
│   ├── (dashboard)/        # Grup Route Dashboard (Layout Terproteksi)
│   │   ├── users/
│   │   ├── monitor/
│   │   └── settings/
│   └── layout.tsx          # Root Layout (Theme Provider, Glossary)
├── components/
│   ├── ui/                 # Atomic Desain (Button, Input, Card) - Reusable & Accessible
│   ├── features/           # Komponen Domain Spesifik (misal: TopologyMap, UserGrid)
│   │   ├── auth/
│   │   └── dashboard/
│   └── layout/             # Shell Aplikasi (Sidebar, Header)
├── lib/                    # Utilitas inti, konfigurasi, dan helpers
├── services/               # API Client & Data Fetchers
└── types/                  # Definisi Tipe TS Global
```

---

## 3. Standar Aksesibilitas (WCAG 2.2 Compliance)

CNIAP berkomitmen untuk mencapai kepatuhan **WCAG 2.2 Level AA** guna memastikan aplikasi dapat digunakan oleh semua pengguna, termasuk penyandang disabilitas.

### Prinsip Utama (POUR)

#### 1. Perceivable (Dapat Diterima)

* **Kontras Warna**: Teks normal wajib memiliki rasio kontras minimal **4.5:1** terhadap latar belakang. Teks besar/UI komponen minimal **3:1**.
* **Alternatif Teks**: Semua gambar informatif (bukan dekoratif) wajib memiliki atribut `alt` yang deskriptif.
* **Independensi Warna**: Informasi tidak boleh disampaikan hanya melalui warna (gunakan ikon atau label teks tambahan).

#### 2. Operable (Dapat Dioperasikan)

* **Keyboard Accessible**: Semua fungsi interaktif (tombol, link, form) dapat diakses dan dioperasikan sepenuhnya menggunakan keyboard (Tab, Enter, Space, Arrow Keys).
* **Focus Visible**: Elemen yang menerima fokus keyboard wajib memiliki indikator visual yang jelas (misal: *outline* tebal). CNIAP menggunakan *High Contrast Focus Ring* global di `globals.css`.
* **No Keyboard Trap**: Pengguna tidak boleh terjebak dalam satu komponen tanpa jalan keluar.

#### 3. Understandable (Dapat Dimengerti)

* **Label & Instruksi**: Input form harus memiliki label yang jelas (visible label) atau `aria-label` yang sesuai.
* **Konsistensi**: Pola navigasi dan UI harus konsisten di seluruh halaman aplikasi.
* **Error Identification**: Pesan error form harus jelas, spesifik, dan menunjukkan cara perbaikan.

#### 4. Robust (Tangguh)

* **WAI-ARIA**: Menggunakan peran (roles) dan atribut ARIA standar untuk komponen kompleks yang tidak memiliki padanan HTML semantik asli.

### Implementasi WAI-ARIA

Gunakan ARIA hanya jika HTML semantik (`<button>`, `<main>`, `<nav>`) tidak mencukupi.

* **Status Dinamis**: Gunakan `aria-live="polite"` untuk notifikasi *toast* agar screen reader membacakan pesan tanpa memotong ucapan saat ini.
* **State Komponen**: Gunakan `aria-expanded` pada menu dropdown/accordion dan `aria-pressed` pada tombol toggle.
* **Modal Dialog**: Gunakan `role="dialog"`, `aria-modal="true"`, dan `aria-labelledby` untuk judul modal. Pastikan fokus terkunci di dalam modal saat aktif.

---

## 4. Alur Data (Data Flow Architecture)

```mermaid
graph TB
    subgraph "Client Side"
        Browser[User Browser]
        ReactClient[React Client Components<br>(Interactivity)]
    end

    subgraph "Server Side (Next.js)"
        RSC[React Server Components<br>(Data Fetching)]
        SA[Server Actions<br>(Mutations)]
    end

    subgraph "Backend"
        FastAPI[FastAPI Backend]
    end

    Browser -->|Request Page| RSC
    RSC -->|Fetch Data (Server-to-Server)| FastAPI
    RSC -->|Hydrate| ReactClient
    ReactClient -->|User Interaction| SA
    SA -->|Submit Data| FastAPI
    FastAPI -->|JSON Response| SA
    SA -->|Revalidate Path| RSC
```

### Pola Data Fetching

* **Server Components (Default)**: Fetching data dilakukan di server (RSC) untuk performa dan keamanan (token tidak terekspos ke klien).
* **Server Actions**: Mutasi data (POST/PUT/DELETE) ditangani oleh Server Actions, menghilangkan kebutuhan akan API Routes perantara di Next.js.
* **Client Fetching**: Hanya digunakan untuk data real-time atau polling (misal: update status live) menggunakan `useEffect` atau `SWR/TanStack Query`.

> *"Accessibility is not a feature, it is a human right."*
