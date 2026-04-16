# Referensi Arsitektur Frontend Next.js

> **Versi Dokumen**: 4.0.0 (Version Accurate) | **Pembaruan Terakhir**: Januari 2026
> **Framework**: Next.js `16.1.1` | **React**: `19.2.3` | **TypeScript**: `5.9.3`
> **Styling**: Tailwind CSS `4.1.18` | **Testing**: Vitest `4.0.16`

Dokumen ini adalah panduan arsitektur definitif untuk pengembangan frontend CNIAP versi 2.2.0.

---

## 1. Spesifikasi Versi Teknologi (Q1 2026)

| Komponen | Versi Aktual | Catatan |
| :--- | :--- | :--- |
| **Next.js** | `16.1.1` | App Router, Partial Prerendering |
| **React** | `19.2.3` | Server Components, Actions, Suspense |
| **TypeScript** | `5.9.3` | Strict mode enabled |
| **Tailwind CSS** | `4.1.18` | CSS-first config, Lightning CSS |
| **Vitest** | `4.0.16` | Unit testing framework |
| **Playwright** | `1.57.0` | E2E testing |
| **Radix UI** | `Latest` | Headless UI primitives |
| **Framer Motion** | `12.23.26` | Animation library |
| **TanStack Table** | `8.21.3` | Data table |
| **ECharts** | `6.0.0` | Charting library |

---

## 2. Filosofi App Router: Server First

Di Next.js 16, semua komponen adalah **Server Component** secara default.

### 2.1 Kapan Menggunakan Client Component (`"use client"`)?
Hanya gunakan `"use client"` untuk:
*   Event listeners (`onClick`, `onChange`)
*   React hooks (`useState`, `useEffect`, `useContext`)
*   Browser APIs (`localStorage`, `window`, `navigator`)

```tsx
// app/dashboard/page.tsx (Server Component - Default)
import { Suspense } from "react";
import TrafficChart from "./_components/TrafficChart"; // Client
import RecentLogs from "./_components/RecentLogs";     // Server

export default async function DashboardPage() {
  const meta = await fetchDashboardMeta(); // Fetch di server

  return (
    <main>
      <h1>{meta.title}</h1>
      <TrafficChart initialData={meta.chartData} />
      <Suspense fallback={<Skeleton />}>
        <RecentLogs />
      </Suspense>
    </main>
  );
}
```

---

## 3. Data Fetching & Caching

### 3.1 Server Component Fetching
```tsx
// Revalidate setiap 60 detik (ISR)
const res = await fetch('https://api.cniap/data', { 
  next: { revalidate: 60 } 
});

// On-demand revalidation via tags
const res = await fetch('https://api.cniap/data', { 
  next: { tags: ['dashboard-data'] } 
});
```

### 3.2 Client-side dengan TanStack Query
```tsx
"use client";

import { useQuery } from "@tanstack/react-query";

export function DeviceList() {
  const { data, isLoading } = useQuery({
    queryKey: ["devices"],
    queryFn: () => fetch("/api/devices").then(r => r.json()),
    staleTime: 60_000,
  });

  if (isLoading) return <Spinner />;
  return <ul>{data.map(d => <li key={d.id}>{d.name}</li>)}</ul>;
}
```

---

## 4. Server Actions: Mutasi Data Aman

Server Actions adalah fungsi yang berjalan di server tapi dipanggil dari Client Component.

### 4.1 Implementasi dengan Zod Validation
```tsx
// app/actions/create-voucher.ts
"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";

const schema = z.object({
  amount: z.number().min(1000).max(10_000_000),
  quantity: z.number().min(1).max(100),
});

export async function createVoucherAction(formData: FormData) {
  // 1. Auth Check
  const session = await auth();
  if (!session) throw new Error("Unauthorized");

  // 2. Validation
  const parsed = schema.safeParse({
    amount: Number(formData.get("amount")),
    quantity: Number(formData.get("quantity")),
  });

  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  // 3. Database Operation
  await db.voucher.createMany({ data: parsed.data });

  // 4. Revalidate UI
  revalidatePath("/vouchers");
  return { success: true };
}
```

---

## 5. Middleware (Edge Runtime)

Middleware berjalan di Edge sebelum request mencapai route handler.

```ts
// middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const token = request.cookies.get('session_token');

  if (request.nextUrl.pathname.startsWith('/dashboard')) {
    if (!token) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
  }
  
  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/admin/:path*'],
};
```

---

## 6. Optimasi Performa

### 6.1 Font Optimization
```tsx
import { Inter } from 'next/font/google';

const inter = Inter({ 
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export default function Layout({ children }) {
  return <html className={inter.variable}>{children}</html>;
}
```

### 6.2 Image Optimization
```tsx
import Image from "next/image";

<Image 
  src="/hero.png" 
  alt="Dashboard Hero" 
  width={800} 
  height={400} 
  priority  // Preload untuk LCP
  placeholder="blur"
  blurDataURL="data:image/..."
/>
```

### 6.3 Bundle Analysis
```bash
# Analyze bundle size
ANALYZE=true pnpm run build
```

---

## 7. Struktur Folder Proyek

```
frontend/
├── app/                    # App Router
│   ├── (auth)/             # Route group (tidak mempengaruhi URL)
│   │   ├── login/
│   │   └── register/
│   ├── (dashboard)/        # Protected routes
│   │   ├── layout.tsx      # Dashboard layout
│   │   ├── page.tsx        # /dashboard
│   │   └── devices/
│   ├── api/                # API Routes
│   ├── layout.tsx          # Root layout
│   └── globals.css
├── components/             # Reusable components
│   ├── ui/                 # Primitives (Button, Input, etc)
│   └── features/           # Feature-specific
├── lib/                    # Utilities
│   ├── utils.ts            # cn(), formatters
│   └── api.ts              # API client
├── hooks/                  # Custom hooks
├── types/                  # TypeScript types
├── public/                 # Static assets
├── package.json
├── tailwind.config.ts
└── tsconfig.json
```

---

## 8. Referensi Eksternal

*   [Next.js 16 Documentation](https://nextjs.org/docs)
*   [React 19 Features](https://react.dev/blog/2024/04/25/react-19)
*   [Tailwind CSS 4.0](https://tailwindcss.com/docs)
