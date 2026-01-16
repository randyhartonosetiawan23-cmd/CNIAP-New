# Panduan Branding & Sistem Desain (Branding & Design System Guidelines)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Author**: CNIAP Design Team

---

Dokumen ini menjabarkan identitas visual, prinsip antarmuka pengguna (UI), dan pengalaman pengguna (UX) untuk CNIAP Enterprise.

> **Filosofi Desain**: *"Constructed Intelligence"* - Menggabungkan presisi teknik dengan estetika organik modern.

---

## 1. Identitas Visual (Visual Identity)

### 1.1 Logo: "The Neuro-Link" (v10)
Logo v10 merepresentasikan sinergi antara konektivitas jaringan (network) dan kecerdasan buatan (intelligence).
*   **Bentuk**: Simpul-simpul jaringan yang saling terhubung membentuk pola heksagonal tak terputus.
*   **Makna**: Stabilitas, Kecepatan, dan Keamanan Zero Trust.

### 1.2 Palet Warna (Enterprise Color Palette)

Kami menggunakan palet warna adaptif (Light/Dark Mode) berbasis **HSL** untuk fleksibilitas tema.

| Nama Warna | Kode Hex (Light) | Kode Hex (Dark) | Penggunaan | Semiotika |
| :--- | :--- | :--- | :--- | :--- |
| **Primary (Maritime Navy)** | `#0f172a` | `#f8fafc` | Header, Aksi Utama | Profesionalisme, Kepercayaan |
| **Accent (Electric Teal)** | `#0d9488` | `#14b8a6` | Tombol CTA, Link Aktif | Energi, Modernitas, Sinyal Baik |
| **Secondary (Slate Mist)** | `#64748b` | `#94a3b8` | Teks Sekunder, Border | Netralitas, Keseimbangan |
| **Danger (System Red)** | `#ef4444` | `#f87171` | Error, Alert Kritis | Urgensi, Peringatan |
| **Success (Signal Green)** | `#10b981` | `#34d399` | Status Online, Validasi | Kestabilan, Positif |
| **Warning (Amber)** | `#f59e0b` | `#fbbf24` | Peringatan Menengah | Perhatian |

---

## 2. Sistem Antarmuka (UI System)

### 2.1 Tipografi
Menggunakan *Typeface* sans-serif modern yang sangat mudah dibaca pada layar digital.
*   **Font Family**: `Inter` (Primary), `JetBrains Mono` (Code/Monospace).
*   **Skala**: Mengikuti skala modular `1.250` (Major Third).
    *   H1: `2.441rem` (Bold)
    *   H2: `1.953rem` (SemiBold)
    *   Body: `1rem` (Regular)

### 2.2 Komponen "Glassmorphism" Modern
UI menggunakan efek *frosted glass* (kaca buram) halus untuk memberikan kedalaman (depth) tanpa mengganggu konten.
*   **Background**: `bg-opacity-80` dengan `backdrop-blur-md`.
*   **Border**: `border w-1px` solid dengan opasitas sangat rendah (`border-white/10`).
*   **Shadow**: Bayangan lembut (`shadow-lg`) untuk elevasi.

### 2.3 Ikonografi
Menggunakan kumpulan ikon **Lucide React** yang konsisten, bersih, dan *pixel-perfect*.

---

## 3. Pengalaman Pengguna (UX & Accessibility)

### 3.1 Kepatuhan WCAG 2.2
Setiap komponen desain diverifikasi untuk memenuhi standar aksesibilitas:
*   **High Contrast**: Semua teks penting memenuhi rasio kontras 4.5:1.
*   **Focus States**: Indikator fokus yang jelas (ring tebal) untuk navigasi keyboard.
*   **Color Independence**: Warna tidak pernah menjadi satu-satunya indikator status (selalu disertai label/ikon).

### 3.2 Interaksi Mikro (Micro-interactions)
*   **Hover Effects**: Transisi halus (150ms ease-out) pada tombol dan kartu.
*   **Loading States**: Skeleton loader animatif, bukan spinner kosong, untuk persepsi kecepatan.
*   **Feedback**: Umpan balik visual instan (Toast/Snackbars) untuk setiap aksi pengguna.

### 3.3 Tata Letak (Layout)
*   **Responsif**: Grid sistem 12-kolom yang beradaptasi fluid dari Mobile (`xs`) hingga Monitor Ultra-Wide (`2xl`).
*   **Spacing**: Sistem spasi berbasis kelipatan 4px (`0.25rem`) untuk ritme vertikal yang konsisten.

### 3.4 Competitive UX Edge (vs Legacy Tools)
Berbeda dengan tool warisan (Zabbix/The Dude) yang "Padat & Kaku", CNIAP mengutamakan **"Cognitive Ease"**. Informasi disajikan bertahap (*Progressive Disclosure*) agar operator tidak mengalami kelelahan visual (*Dashboard Fatigue*).

---

> *"Design is not just what it looks like and feels like. Design is how it works."* — Steve Jobs
