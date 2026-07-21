# Arsitektur Frontend CNIAP
## Vite & React 19 SPA

<!-- 2026-07-20 / Update frontend overview / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

> **Version**: 2.2.0  
> **Last Updated**: 20 Juli 2026  
> **Location**: `/frontend/src/`  
> **Status**: 0 TypeScript errors, Build success

---

## 1. Overview

Frontend CNIAP adalah **Management Plane** yang menyediakan:
- Dashboard real-time dengan widget system
- Network topology visualization
- User & device management
- Policy configuration UI
- Analytics & reporting

### Technology Stack

| Component | Technology | Version |
|-----------|------------|---------|
| **Framework** | Vite 8 & React Router v7 | 8.0.8 / 7.17.0 |
| **UI Library** | React | 19.2.6 |
| **Language** | TypeScript | 5.9.3 (strict) |
| **Styling** | Tailwind CSS | 4.3.0 |
| **Charts** | ECharts | 6.0.0 |
| **State** | TanStack Query | 5.100.10 |
| **Animations** | Framer Motion | 12.38.0 |
| **UI Primitives** | Radix UI | Latest |

---

## 2. Project Structure

```
frontend/src/
├── app/                    # Page components (Vite views)
│   ├── (auth)/             # Auth views (Login, Register)
│   ├── (dashboard)/        # Protected dashboard views
│   │   ├── dashboard/
│   │   ├── users/
│   │   ├── radius-users/
│   │   ├── sessions/
│   │   ├── topology/
│   │   ├── policy/
│   │   ├── hotspot/
│   │   ├── vouchers/
│   │   ├── alerts/
│   │   ├── monitoring/
│   │   ├── analytics/
│   │   ├── automation/
│   │   ├── settings/
│   │   ├── security/
│   │   └── zabbix/
│   ├── login/
│   ├── portal/
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── ui/                 # Atomic design components (75+)
│   ├── features/           # Domain-specific components
│   │   ├── auth/
│   │   ├── dashboard/
│   │   ├── map/
│   │   └── widgets/
│   ├── layout/             # Shell components
│   ├── charts/             # Chart components
│   ├── widgets/            # Dashboard widgets
│   └── dashboard/          # Dashboard core
├── services/               # API clients
├── lib/                    # Utilities
├── hooks/                  # Custom hooks
└── types/                  # TypeScript definitions
```

---

## 3. Statistics

| Metric | Count |
|--------|-------|
| **Pages** | 59 |
| **Components** | 169 |
| **UI Components** | 75+ |
| **TypeScript Errors** | 0 |
| **ESLint Errors** | 0 |
| **Themes** | 4 |

---

## 4. Design System

### 4.1 Enterprise Design System v2.0

CNIAP menggunakan design system enterprise dengan:
- **Glass Morphism**: Backdrop blur effects
- **CSS Variables**: Semantic color tokens
- **CVA (Class Variance Authority)**: Type-safe variants

### 4.2 Theme System (4 Themes)

| Theme | Type | Description |
|-------|------|-------------|
| **Midnight** | Dark | Default dark theme with blue accents |
| **Dawn** | Light | Clean light theme |
| **Abyss** | Dark (Neutral) | Deep dark with minimal color |
| **Slate** | Light (Neutral) | Subtle gray-based light theme |

### 4.3 Color Tokens

```css
/* Primary semantic tokens */
--background: /* Theme background */
--foreground: /* Theme foreground */
--card: /* Card background */
--card-foreground: /* Card text */
--primary: /* Primary action */
--primary-foreground: /* Primary text */
--secondary: /* Secondary elements */
--muted: /* Muted elements */
--accent: /* Accent highlights */
--destructive: /* Error/danger */
--border: /* Border color */
--ring: /* Focus ring */
```

### 4.4 Component Variants (Button Example)

```typescript
const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-md...",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground...",
        destructive: "bg-destructive text-destructive-foreground...",
        outline: "border border-input bg-background...",
        secondary: "bg-secondary text-secondary-foreground...",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4...",
        premium: "bg-gradient-to-r from-primary to-accent...",
        primary: "bg-primary text-primary-foreground..."
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3",
        lg: "h-11 rounded-md px-8",
        icon: "h-10 w-10"
      }
    }
  }
)
```

---

## 5. Accessibility (WCAG 2.2 AA)

### 5.1 POUR Principles

| Principle | Implementation |
|-----------|----------------|
| **Perceivable** | 4.5:1 contrast ratio, alt texts |
| **Operable** | Full keyboard navigation, visible focus |
| **Understandable** | Clear labels, consistent patterns |
| **Robust** | Semantic HTML, ARIA attributes |

### 5.2 Key Implementations

- **Focus Ring**: High contrast focus indicators
- **Screen Reader**: `aria-live` for dynamic content
- **Keyboard Nav**: Tab order, arrow key support
- **Color Independence**: Icons + text, not color alone

---

## 6. Data Flow Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     CLIENT SIDE                              │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐     │
│  │   Browser   │───>│   React     │───>│   Zustand   │     │
│  │             │    │   Client    │    │   Store     │     │
│  └─────────────┘    └─────────────┘    └─────────────┘     │
└─────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                     SERVER SIDE                              │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐     │
│  │   Server    │───>│   Server    │───>│   API       │     │
│  │  Component  │    │   Actions   │    │   Routes    │     │
│  └─────────────┘    └─────────────┘    └─────────────┘     │
└─────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                     BACKEND                                  │
│  ┌─────────────────────────────────────────────────────┐   │
│  │              FastAPI Backend (:8000)                 │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### Data Fetching Patterns

| Pattern | Use Case | Location |
|---------|----------|----------|
| **Server Components** | Initial data, SEO | RSC (default) |
| **Server Actions** | Mutations | Form submissions |
| **Client Fetch** | Real-time data | useEffect, SWR |

---

## 7. Key Pages (59 Total)

### Authentication
- `/login` - Login with MFA support
- `/portal` - Captive portal for guests

### Dashboard
- `/dashboard` - Widget-based dashboard with drill-down
- `/` - Landing/redirect

### User Management
- `/users` - Admin user management
- `/radius-users` - RADIUS user management
- `/sessions` - Active session monitoring

### Network
- `/topology` - Interactive network map
- `/ipam` - IP Address Management
- `/nas` - NAS device management

### Policy & Security
- `/policy` - Policy editor
- `/security` - Security operations
- `/alerts` - Alert management

### Monitoring
- `/monitoring` - Infrastructure monitoring
- `/noc` - NOC dashboard
- `/zabbix` - Zabbix integration

### Billing
- `/vouchers` - Voucher management
- `/hotspot/plans` - Hotspot plans
- `/hotspot/profiles` - Hotspot profiles

### Automation
- `/automation` - Automation dashboard
- `/automation/ansible` - Ansible playbooks

### Analytics
- `/analytics` - Analytics dashboard
- `/traffic` - Traffic analysis

### Settings
- `/settings` - System settings
- `/settings/profile` - User profile
- `/settings/features` - Feature flags
- `/settings/integrations` - Integrations
- `/settings/backup` - Backup management

---

## 8. Component Library

### 8.1 UI Components (`/components/ui/`)

| Category | Components |
|----------|------------|
| **Forms** | Button, Input, Select, Checkbox, Switch, Textarea |
| **Layout** | Card, Dialog, Sheet, Tabs, Accordion |
| **Feedback** | Alert, Toast, Progress, Skeleton |
| **Navigation** | Breadcrumb, Dropdown, Menu |
| **Data** | Table, DataTable, Badge |
| **Overlay** | Modal, Popover, Tooltip |

### 8.2 Feature Components

| Feature | Components |
|---------|------------|
| **Dashboard** | DashboardClient, WidgetWrapper, TimeRange |
| **Widgets** | KPIWidget, ChartWidget, ListWidget, MapWidget |
| **Charts** | LineChart, AreaChart, BarChart, PieChart |
| **Map** | NetworkMap, TopologyCanvas |
| **Auth** | LoginForm, MFAChallenge |

---

## 9. Widget System

### 9.1 Widget Architecture

```typescript
interface Widget {
  id: string;
  type: WidgetType;
  title: string;
  config: WidgetConfig;
  size: { w: number; h: number };
  position: { x: number; y: number };
}

type WidgetType = 
  | "kpi"
  | "chart"
  | "list"
  | "map"
  | "status"
  | "alert"
  | "custom";
```

### 9.2 Widget Features

- **Drag & Drop**: Reposition widgets
- **Resize**: Configurable widget sizes
- **Edit Mode**: Customize widget config
- **Drill-down**: Click for details
- **Time Range**: Synchronized time selection
- **Refresh**: Auto-refresh intervals

---

## 10. API Integration

### 10.1 Service Layer (`/services/`)

```typescript
// services/api.ts - Base API client
const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Request interceptor for auth
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
```

### 10.2 API Services

| Service | Purpose |
|---------|---------|
| `authApi.ts` | Authentication |
| `radiusApi.ts` | RADIUS management |
| `monitoringApi.ts` | Infrastructure |
| `zabbixApi.ts` | Zabbix integration |
| `ansibleApi.ts` | Ansible automation |
| `awxApi.ts` | AWX integration |

---

## 11. Performance Optimizations

### 11.1 Next.js Features

- **App Router**: Server Components by default
- **Streaming**: Progressive rendering
- **Caching**: Request deduplication
- **Image Optimization**: next/image
- **Font Optimization**: next/font

### 11.2 Bundle Optimization

- **Code Splitting**: Per-route bundles
- **Tree Shaking**: Unused code removal
- **Dynamic Imports**: Lazy loading

---

## 12. Development Guide

### 12.1 Setup

```bash
cd frontend
pnpm install
pnpm dev
```

### 12.2 Build

```bash
pnpm build
pnpm start
```

### 12.3 Type Check

```bash
pnpm exec tsc --noEmit
```

### 12.4 Lint

```bash
pnpm lint
```

---

## 13. Testing

### 13.1 Unit Tests

```bash
pnpm test
```

### 13.2 E2E Tests

```bash
pnpm exec playwright test
```

---

**Document Version**: 2.2.0  
**Last Updated**: 17 Januari 2026
