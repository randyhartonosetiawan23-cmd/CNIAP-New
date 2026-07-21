# Referensi Arsitektur Frontend Vite & React SPA

<!-- 2026-07-20 / Create Vite & React 19 architecture documentation / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

> **Versi Dokumen**: 4.0.0 (Version Accurate) | **Pembaruan Terakhir**: Juli 2026
> **Framework**: Vite `8.0.8` | **React**: `19.2.6` | **TypeScript**: `5.9.3`
> **Routing**: React Router `7.17.0` | **Styling**: Tailwind CSS `4.3.0` | **State/Query**: TanStack Query `5.100.10`

Dokumen ini adalah panduan arsitektur definitif untuk pengembangan frontend Single Page Application (SPA) CNIAP versi 2.2.0+.

---

## 1. Spesifikasi Versi Teknologi (Q3 2026)

| Komponen | Versi Aktual | Catatan |
| :--- | :--- | :--- |
| **Vite** | `8.0.8` | Next-generation frontend tooling & dev server |
| **React** | `19.2.6` | Component library with Concurrent rendering features |
| **React Router** | `7.17.0` | SPA client-side routing |
| **TypeScript** | `5.9.3` | Strict type checking enabled |
| **Tailwind CSS** | `4.3.0` | Utility-first CSS framework with compiled assets |
| **TanStack Query** | `5.100.10` | Client-side query caching & data fetching state |
| **Vitest** | `4.1.6` | Unit testing runner |
| **Playwright** | `1.60.0` | E2E testing framework |

---

## 2. SPA Architecture & Routing

CNIAP bermigrasi dari Next.js App Router server-side rendering (SSR) ke arsitektur **Single Page Application (SPA)** murni menggunakan **Vite** dan **React Router**.

### 2.1 Client-Side Routing
Seluruh rute didefinisikan secara client-side di `src/routes/AppRoutes.tsx` menggunakan React Router `<Routes>` dan `<Route>` dengan *lazy loading* untuk optimasi *bundle size*.

```tsx
// src/routes/AppRoutes.tsx
import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router";
import { RootLayout } from "@/layouts/RootLayout";

const HomePage = lazy(() => import("@/app/page"));
const DashboardPage = lazy(() => import("@/app/dashboard/page"));

export function AppRoutes() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <Routes>
        <Route element={<RootLayout />}>
          <Route index element={<HomePage />} />
          <Route path="dashboard" element={<DashboardPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
```

---

## 3. Data Fetching & Caching dengan TanStack Query

Mutasi data dan pembacaan state dari API dilakukan secara asinkron menggunakan **TanStack Query** (React Query). Caching dikonfigurasi secara optimal untuk meminimalkan beban I/O ke API.

### 3.1 Fetching Hook
```tsx
import { useQuery } from "@tanstack/react-query";
import { fetchDevices } from "@/services/deviceService";

export function useDevices() {
  return useQuery({
    queryKey: ["devices"],
    queryFn: fetchDevices,
    staleTime: 30_000, // 30 detik cache data segar
    gcTime: 5 * 60_000, // Simpan garbage collection data selama 5 menit
  });
}
```

### 3.2 Global Query Client Configuration
Query Client dikonfigurasi secara terpusat di `src/providers/QueryProvider.tsx` untuk menjaga konsistensi state.

---

## 4. State Management & Context

Aplikasi menggunakan React Context untuk data global yang membutuhkan sinkronisasi cepat (misalnya: Authentication State, Realtime WebSocket Events).

### 4.1 Auth Context
Mengelola token JWT, status login pengguna, dan izin akses (RBAC) pada sisi client.
### 4.2 Realtime Context
Membuka koneksi WebSocket tunggal ke Backend dan mendistribusikan event real-time (seperti perubahan status NAS atau metrik NetFlow) ke komponen-komponen yang membutuhkan.

---

## 5. Struktur Folder Proyek (Vite SPA)

```
frontend/
├── public/                 # Static assets (favicons, logos)
├── src/
│   ├── app/                # Page components (Vite views)
│   ├── components/         # Reusable UI widgets
│   ├── config/             # Navigation menu & theme constants
│   ├── context/            # Auth, Realtime (WS) contexts
│   ├── hooks/              # Custom React hooks
│   ├── layouts/            # Layout wrappers (Root, Dashboard, Portal)
│   ├── lib/                # Library wrappers (API Client, axios config)
│   ├── providers/          # Query, Auth, UI Providers
│   ├── routes/             # AppRoutes.tsx routing config
│   ├── services/           # API interaction layer
│   ├── styles/             # Global CSS & Tailwind styling
│   ├── types/              # Global TypeScript declaration files
│   ├── utils/              # Helper functions & formatters
│   ├── App.tsx             # Root component
│   └── main.tsx            # DOM Entry point
├── package.json
├── vite.config.ts          # Vite build config
└── tsconfig.json           # TS rules
```

---

## 6. Referensi Eksternal

*   [Vite Documentation](https://vite.dev/guide/)
*   [React Router v7 Documentation](https://reactrouter.com/)
*   [React 19 Documentation](https://react.dev/)
*   [TanStack Query v5](https://tanstack.com/query/v5)
*   [Tailwind CSS v4](https://tailwindcss.com/)
