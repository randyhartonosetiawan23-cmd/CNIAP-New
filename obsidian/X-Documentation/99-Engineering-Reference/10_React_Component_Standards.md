# Standar Komponen React (React Component Standards)

> **Versi Dokumen**: 3.0.0 (Gold Standard) | **Pembaruan Terakhir**: Januari 2026
> **Library**: React 18.3+ (Server Components Native) | **Paradigma**: Functional Components Only

Dokumen ini adalah standar definitif untuk penulisan komponen React di ekosistem CNIAP. Setiap developer WAJIB mengikuti konvensi ini untuk menjaga konsistensi, keterbacaan, dan maintainability kode.

---

## 1. Anatomi Komponen Standar

Setiap file komponen harus mengikuti urutan bagian yang konsisten.

```tsx
// 1. IMPORTS - Diurutkan: React, Third-party, Internal, Types, Styles
import { useState, useCallback, memo } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { ButtonProps } from "./Button.types";

// 2. CONSTANTS - Jika dipakai internal oleh komponen ini saja
const ANIMATION_DURATION = 0.2;

// 3. TYPE/INTERFACE - Definisi props (jika tidak di file terpisah)
interface InternalState {
  isHovered: boolean;
}

// 4. COMPONENT DEFINITION
/**
 * Button komponen utama untuk aksi pengguna.
 * @param variant - Gaya visual: 'primary' | 'secondary' | 'destructive'
 * @param size - Ukuran: 'sm' | 'md' | 'lg'
 * @param isLoading - Tampilkan spinner dan disable interaksi
 */
export const Button = memo(function Button({
  variant = "primary",
  size = "md",
  isLoading = false,
  children,
  className,
  ...rest
}: ButtonProps) {
  // 4a. STATE & REFS
  const [isHovered, setIsHovered] = useState(false);

  // 4b. DERIVED STATE / MEMOIZATION
  const buttonClasses = cn(
    "btn-base",
    variantStyles[variant],
    sizeStyles[size],
    isLoading && "opacity-50 cursor-wait",
    className
  );

  // 4c. EVENT HANDLERS (useCallback jika dipass ke child)
  const handleMouseEnter = useCallback(() => setIsHovered(true), []);
  const handleMouseLeave = useCallback(() => setIsHovered(false), []);

  // 4d. EFFECTS (useEffect)
  // ...

  // 5. RENDER
  return (
    <motion.button
      className={buttonClasses}
      disabled={isLoading}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      whileTap={{ scale: 0.98 }}
      {...rest}
    >
      {isLoading ? <Spinner size="sm" /> : children}
    </motion.button>
  );
});

// 6. DISPLAY NAME (Untuk DevTools debugging, otomatis jika pakai named function)
Button.displayName = "Button";
```

---

## 2. Pola Komposisi: Compound Components

Untuk komponen kompleks dengan banyak bagian (misal: Dialog, Tabs), gunakan pola **Compound Components** menggunakan Context.

### Contoh: Custom Tabs
```tsx
// Tabs.tsx
const TabsContext = createContext<{ activeTab: string; setActiveTab: (id: string) => void } | null>(null);

export function Tabs({ children, defaultTab }: TabsProps) {
  const [activeTab, setActiveTab] = useState(defaultTab);
  return (
    <TabsContext.Provider value={{ activeTab, setActiveTab }}>
      <div className="tabs-container">{children}</div>
    </TabsContext.Provider>
  );
}

export function TabList({ children }: { children: React.ReactNode }) {
  return <div role="tablist" className="tab-list">{children}</div>;
}

export function Tab({ id, children }: { id: string; children: React.ReactNode }) {
  const context = useContext(TabsContext);
  if (!context) throw new Error("Tab must be used within Tabs");
  const isActive = context.activeTab === id;
  return (
    <button
      role="tab"
      aria-selected={isActive}
      onClick={() => context.setActiveTab(id)}
      className={cn("tab", isActive && "tab-active")}
    >
      {children}
    </button>
  );
}

export function TabPanel({ id, children }: { id: string; children: React.ReactNode }) {
  const context = useContext(TabsContext);
  if (!context) throw new Error("TabPanel must be used within Tabs");
  if (context.activeTab !== id) return null;
  return <div role="tabpanel">{children}</div>;
}

// Penggunaan:
<Tabs defaultTab="devices">
  <TabList>
    <Tab id="devices">Perangkat</Tab>
    <Tab id="users">Pengguna</Tab>
  </TabList>
  <TabPanel id="devices"><DeviceList /></TabPanel>
  <TabPanel id="users"><UserList /></TabPanel>
</Tabs>
```

---

## 3. Konvensi Penamaan

| Jenis | Konvensi | Contoh |
| :--- | :--- | :--- |
| **Komponen** | PascalCase | `UserProfileCard.tsx` |
| **Hook Kustom** | camelCase, awalan `use` | `useDebounce.ts` |
| **Utilitas** | camelCase | `formatCurrency.ts` |
| **Konstanta** | SCREAMING_SNAKE_CASE | `MAX_RETRY_COUNT` |
| **Props Interface** | NamaKomponen + `Props` | `ButtonProps` |
| **Event Handler** | `handle` + Aksi | `handleSubmit`, `handleInputChange` |
| **Boolean Props** | Awalan `is`, `has`, `should` | `isLoading`, `hasError` |

---

## 4. Aturan Props & Default Values

### 4.1 Destructuring di Parameter
Selalu destructure props langsung di parameter fungsi untuk kejelasan.
```tsx
// ✅ BENAR
function Card({ title, children, className }: CardProps) { ... }

// ❌ SALAH
function Card(props: CardProps) { ... }
```

### 4.2 Nilai Default
Gunakan default assignment di destructuring, BUKAN `defaultProps` (deprecated).
```tsx
function Badge({ count = 0, max = 99 }: BadgeProps) { ... }
```

### 4.3 Spreading Props (`...rest`)
Teruskan props yang tidak di-handle ke elemen root untuk fleksibilitas (misal: `data-testid`, `aria-*`).
```tsx
function Input({ label, ...rest }: InputProps) {
  return (
    <label>
      {label}
      <input {...rest} /> {/* Menerima onChange, value, type, dll */}
    </label>
  );
}
```

---

## 5. Optimasi Render (Memoization)

### 5.1 `React.memo`
Bungkus komponen yang menerima props stabil tapi parent sering re-render.
```tsx
export const ExpensiveList = memo(function ExpensiveList({ items }: Props) {
  // Render list besar...
});
```

### 5.2 `useCallback` & `useMemo`
*   `useCallback`: Untuk fungsi yang di-pass ke child component (mencegah child re-render).
*   `useMemo`: Untuk komputasi berat (filter/sort list besar).

**Peringatan**: Jangan over-optimize. Hanya gunakan jika ada masalah performa terukur.

---

## 6. Testing Komponen (React Testing Library)

Setiap komponen interaktif WAJIB memiliki tes.

```tsx
// Button.test.tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { Button } from "./Button";

describe("Button", () => {
  it("should call onClick when clicked", () => {
    const handleClick = vi.fn();
    render(<Button onClick={handleClick}>Klik Saya</Button>);
    
    fireEvent.click(screen.getByRole("button", { name: /klik saya/i }));
    
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("should be disabled when isLoading is true", () => {
    render(<Button isLoading>Submit</Button>);
    expect(screen.getByRole("button")).toBeDisabled();
  });
});
```

---

## 7. Referensi Eksternal

*   [React TypeScript Cheatsheets](https://react-typescript-cheatsheet.netlify.app/)
*   [Bulletproof React Architecture](https://github.com/alan2207/bulletproof-react)
*   [Kent C. Dodds - Compound Components](https://kentcdodds.com/blog/compound-components-with-react-hooks)
