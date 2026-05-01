# 🏛️ CNIAP ENTERPRISE STYLE GUIDE v3.1
**[DATE: 2026-04-30]** | **Status: ✅ Official Standard**

Dokumen ini adalah panduan tunggal (**Single Source of Truth**) untuk seluruh implementasi UI/UX di ekosistem CNIAP (Campus Network Intelligence Platform). Seluruh engineer wajib mematuhi standar ini untuk menjaga konsistensi, stabilitas visual, dan aksesibilitas platform.

---

## 🎨 1. CORE PALETTE (THE ZINC CALIBRATION)
Kita menggunakan palet **Zinc/Neutral** untuk meminimalkan kelelahan mata (*eye strain*) dan memberikan kesan industrial yang kokoh.

| Category | Token | HEX | Usage |
| :--- | :--- | :--- | :--- |
| **Primary Background** | `Zinc-950` | `#09090b` | Background halaman utama & Left Pane. |
| **Surface/Panel** | `Zinc-900` | `#18181b` | Background kartu, modal, dan sidebar. |
| **Borders** | `Zinc-800` | `#27272a` | Garis pemisah, border input, dan stroke. |
| **Subtle Borders** | `Zinc-800/50`| - | Border untuk elemen sekunder. |
| **Action / Brand** | `Blue-600` | `#2563eb` | Tombol CTA utama, Link, dan Active state. |
| **Selection** | `Blue-600/30`| - | Warna highlight saat teks dipilih. |

---

## 🔡 2. TYPOGRAPHY (NOC READABILITY)
Kita menggunakan font sans-serif modern (**Inter** atau **Plus Jakarta Sans**) dengan hirarki yang sangat ketat.

| Role | Utility | Weight | Usage |
| :--- | :--- | :--- | :--- |
| **Page Title** | `text-3xl` | `font-bold` | Judul utama halaman (misal: "System Dashboard"). |
| **Section Header**| `text-xl` | `font-semibold`| Judul section atau Card header. |
| **Primary Label** | `text-sm` | `font-medium` | Label form input, nama fitur. |
| **Body Text** | `text-sm` | `font-normal` | Deskripsi, teks paragraf, nilai data. |
| **Micro Label** | `text-xs` | `font-medium` | Metadata, info versi, uppercase labels. |
| **Data/Code** | `font-mono` | `font-normal` | Nilai IP Address, MAC, Log, dan Command. |

---

## 🧱 3. COMPONENT ARCHITECTURE (SOLID & PRECISE)
Filosofi: **"Solid over Glass"**. Menghindari transparansi berlebih demi kejelasan data.

### A. Form Input
- **Background**: Solid `#09090b` (Zinc-950).
- **Border**: 1px solid `#27272a` (Zinc-800).
- **Focus State**: `ring-1 ring-blue-600` dengan `border-blue-600`.
- **Placeholder**: `text-zinc-500` (muted).

### B. Action Buttons
- **Primary**: Background Blue-600 solid, text White, `rounded-lg` (8px).
- **Secondary**: Background Zinc-900, border Zinc-800, text Zinc-300.
- **Hover State**: Transisi halus 200ms, peningkatan brightness 5-10%.

### C. Status Indicators (Semantic)
Warna status harus "damped" (redup) agar tidak menyebabkan kelelahan visual.
- **Healthy**: `emerald-500` (#10b981) - Titik solid tanpa glow.
- **Degraded**: `amber-500` (#f59e0b) - Indikasi perhatian.
- **Critical**: `red-500` (#ef4444) - Hanya untuk alert yang membutuhkan tindakan segera.

---

## 📐 4. LAYOUT & SPACING
- **Base Grid**: 4px / 8px (Tailwind standard).
- **Page Padding**: `p-6` atau `p-8` untuk monitor lebar.
- **Card Gap**: `gap-6`.
- **Split-Screen Ratio**: 40% Left Pane (Branding/Info), 60% Right Pane (Action/Form).

---

## 🚫 5. UI PROHIBITIONS (LARANGAN KERAS)
1. **❌ NO GLOW**: Dilarang menggunakan `drop-shadow-glow` atau neon effect.
2. **❌ NO VIBRANT NAVY**: Dilarang kembali ke palet biru dongker jenuh.
3. **❌ NO MOCK JARGON**: Gunakan istilah teknis standar (Sign in, Username, Password).
4. **❌ NO GLASSMORPHISM**: Gunakan hanya pada elemen yang tidak kritikal bagi pembacaan data.

---

**"Design is not just what it looks like and feels like. Design is how it works."**
*Standard ini wajib diimplementasikan di seluruh halaman CNIAP v3.1.*
