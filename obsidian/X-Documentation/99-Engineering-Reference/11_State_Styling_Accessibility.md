# Referensi State Management, Styling System & Aksesibilitas

> **Versi Dokumen**: 3.0.0 (Gold Standard) | **Pembaruan Terakhir**: Januari 2026
> **State**: React Context + Zustand | **Styling**: Tailwind CSS 3.4+ | **Standar A11y**: WCAG 2.2 Level AA

Dokumen ini mengatur tiga pilar penting pengalaman pengguna frontend: bagaimana data aplikasi dikelola, bagaimana tampilan visual dikontrol, dan bagaimana memastikan aplikasi dapat diakses oleh semua orang.

---

## 1. Strategi State Management

Kami menggunakan pendekatan berlapis untuk state, bukan satu solusi global.

| Jenis State | Solusi | Contoh |
| :--- | :--- | :--- |
| **UI State (Lokal)** | `useState`, `useReducer` | Modal open/close, form input |
| **Server State** | TanStack Query (React Query) | Data dari API (cache, refetch) |
| **Global Client State** | Zustand | Theme, sidebar collapse, user preferences |
| **URL State** | `nuqs` atau `useSearchParams` | Filter tabel, pagination |

### 1.1 Zustand: Global State Ringan
```typescript
// stores/ui-store.ts
import { create } from "zustand";
import { persist } from "zustand/middleware";

interface UIState {
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      isSidebarCollapsed: false,
      toggleSidebar: () => set((s) => ({ isSidebarCollapsed: !s.isSidebarCollapsed })),
    }),
    { name: "ui-preferences" } // Key di localStorage
  )
);

// Penggunaan di komponen:
const { isSidebarCollapsed, toggleSidebar } = useUIStore();
```

### 1.2 React Query: Server State
```typescript
// hooks/use-devices.ts
import { useQuery } from "@tanstack/react-query";
import { getDevices } from "@/api/devices";

export function useDevices(filter: DeviceFilter) {
  return useQuery({
    queryKey: ["devices", filter],
    queryFn: () => getDevices(filter),
    staleTime: 60_000, // Data dianggap fresh selama 1 menit
  });
}
```

---

## 2. Sistem Styling: Tailwind CSS

### 2.1 Konfigurasi Tema (`tailwind.config.ts`)
Kami mendefinisikan Design Tokens untuk konsistensi visual.

```typescript
import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class", // Toggle via class pada <html>
  theme: {
    extend: {
      colors: {
        // Semantic Colors (menggunakan CSS Variables untuk theming)
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        border: "hsl(var(--border))",
        ring: "hsl(var(--ring))",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
};

export default config;
```

### 2.2 CSS Variables untuk Dark Mode (`globals.css`)
```css
@layer base {
  :root {
    --background: 0 0% 100%;
    --foreground: 222.2 84% 4.9%;
    --primary: 221.2 83.2% 53.3%;
    --primary-foreground: 210 40% 98%;
    /* ... */
  }

  .dark {
    --background: 222.2 84% 4.9%;
    --foreground: 210 40% 98%;
    --primary: 217.2 91.2% 59.8%;
    --primary-foreground: 222.2 47.4% 11.2%;
    /* ... */
  }
}
```

### 2.3 Utility `cn()` untuk Conditional Classes
```typescript
// lib/utils.ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Penggunaan:
<div className={cn("p-4 rounded-md", isActive && "bg-primary", className)} />
```

---

## 3. Aksesibilitas (Accessibility / A11y)

### 3.1 Prinsip WCAG 2.2 Level AA (Target CNIAP)
1.  **Perceivable**: Konten bisa dilihat/didengar semua orang.
2.  **Operable**: Bisa digunakan dengan keyboard.
3.  **Understandable**: Mudah dipahami.
4.  **Robust**: Bekerja di berbagai teknologi asistif.

### 3.2 Checklist Wajib per Komponen

| Aspek | Implementasi | Contoh |
| :--- | :--- | :--- |
| **Fokus Keyboard** | Semua elemen interaktif bisa di-Tab | `tabIndex={0}` |
| **Focus Visible** | Ring fokus jelas saat navigasi keyboard | `focus-visible:ring-2` |
| **Label Deskriptif** | Semua input memiliki label | `<label htmlFor="...">` |
| **Kontras Warna** | Rasio minimal 4.5:1 untuk teks normal | Gunakan warna dari theme |
| **Alt Text** | Semua `<Image>` punya `alt` deskriptif | `alt="Grafik trafik harian"` |
| **Aria Live Regions** | Notifikasi toast diumumkan screen reader | `aria-live="polite"` |
| **Role & State** | Gunakan ARIA untuk UI custom | `role="dialog" aria-modal="true"` |

### 3.3 Contoh Modal Aksesibel
```tsx
<Dialog.Root>
  <Dialog.Trigger asChild>
    <Button>Buka Modal</Button>
  </Dialog.Trigger>
  <Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 bg-black/50" />
    <Dialog.Content
      className="fixed top-1/2 left-1/2 ..."
      aria-describedby="modal-desc"
    >
      <Dialog.Title>Konfirmasi Hapus</Dialog.Title>
      <Dialog.Description id="modal-desc">
        Apakah Anda yakin ingin menghapus item ini?
      </Dialog.Description>
      <Dialog.Close asChild>
        <Button variant="destructive">Hapus</Button>
      </Dialog.Close>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
```

---

## 4. Referensi Eksternal

*   [Zustand Documentation](https://docs.pmnd.rs/zustand/getting-started/introduction)
*   [Tailwind CSS Theming](https://tailwindcss.com/docs/customizing-colors)
*   [WCAG 2.2 Quick Reference](https://www.w3.org/WAI/WCAG22/quickref/)
*   [Radix UI Primitives (A11y-first)](https://www.radix-ui.com/primitives)
