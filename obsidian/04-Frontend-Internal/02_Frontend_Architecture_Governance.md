# CNIAP Frontend Architecture Governance

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Subtitle**: "UI Constitution"

> **Prinsip Utama**: Stack sudah benar. Yang mengatur adalah konstitusi ini.

---

## 1. Core Architectural Principles

### 1.1 Component Hierarchy

```
@cniap/ui (Internal Package)
    ├── primitives/     ← Radix wrappers (Button, Dialog, Select)
    ├── patterns/       ← Composite components (DataTable, FormField)
    ├── charts/         ← ECharts/Recharts wrappers
    ├── layouts/        ← Dashboard, Page containers
    └── tokens/         ← Colors, spacing, motion
```

### 1.2 Server vs Client Component Rules

| Context | Component Type | Allowed Actions |
|---------|---------------|-----------------|
| **Data Display** (Tables, Lists) | Server Component | Fetch, render, stream |
| **Static UI** (Headers, Footers) | Server Component | Pure render |
| **Interactive** (Forms, Modals) | Client Component | useState, events |
| **Real-time Data** (Widgets) | Client Component | WebSocket, polling |

> ⚠️ **RULE**: Never mix Server Actions inside Client Components without explicit `'use server'` boundary.

### 1.3 Hydration Safety Checklist

- [ ] No `window` access in Server Components
- [ ] No `localStorage` in initial render
- [ ] Use `useEffect` for browser-only logic
- [ ] Wrap dynamic imports with `next/dynamic`

---

## 2. Library Usage Matrix

### 2.1 Chart Libraries

| Library | USE FOR | DO NOT USE FOR |
|---------|---------|----------------|
| **ECharts** | Time-series, Analytics, Traffic graphs, Heatmaps | Simple stats, small widgets |
| **Recharts** | KPI widgets, Quick stats, Inline charts | Complex dashboards, real-time data |
| **ECharts-GL** | 3D visualizations, Globe views | Regular 2D charts |

### 2.2 Map & Topology

| Library | USE FOR | DO NOT USE FOR |
|---------|---------|----------------|
| **Leaflet** | Geographic maps, GeoJSON overlays | Network diagrams |
| **ReactFlow** | Network topology, Policy flows | Geographic data |
| **Dagre** | Auto-layout for ReactFlow | Manual positioning |

### 2.3 Animation (Framer Motion)

| Context | Allowed | Forbidden |
|---------|---------|-----------|
| Page transitions | ✅ `fade`, `slide` | ❌ Complex sequences |
| Micro-interactions | ✅ Button hover, card lift | ❌ Distracting loops |
| Loading states | ✅ Skeleton pulse | ❌ Bouncing elements |
| Dashboards/NOC | ❌ MINIMAL ONLY | ❌ Any animation |

> **RULE**: NOC screens = ZERO animation. User fokus pada data, bukan UI.

### 2.4 UI Primitives (Radix → @cniap/ui)

| Radix Component | @cniap/ui Wrapper | Standard Props |
|-----------------|-------------------|----------------|
| `Dialog` | `<Modal>` | `size`, `destructive`, `loading` |
| `Select` | `<Select>` | `searchable`, `multi`, `loading` |
| `Popover` | `<Dropdown>` | `align`, `side`, `triggerAsChild` |
| `Tabs` | `<Tabs>` | `variant`, `fullWidth` |
| `Tooltip` | `<Tooltip>` | `delay`, `side` |
| `Progress` | `<ProgressBar>` | `variant`, `showLabel` |

---

## 3. Component Standards

### 3.1 Button Variants (FINAL)

```tsx
// @cniap/ui/Button
<Button variant="primary" />      // Main CTA
<Button variant="secondary" />    // Secondary actions
<Button variant="outline" />      // Tertiary
<Button variant="ghost" />        // Inline/subtle
<Button variant="destructive" />  // Delete, dangerous
<Button variant="link" />         // Navigation-like

// Sizes
<Button size="sm" />   // 28px height
<Button size="md" />   // 36px height (default)
<Button size="lg" />   // 44px height

// States
<Button loading />     // Shows spinner
<Button disabled />    // Greyed out
```

### 3.2 Modal (Dialog) Standard

```tsx
<Modal 
  title="Confirm Action"
  description="This action cannot be undone."
  size="sm" | "md" | "lg" | "full"
  destructive={false}
>
  <Modal.Body>
    {/* Content */}
  </Modal.Body>
  <Modal.Footer>
    <Button variant="outline" onClick={onCancel}>Cancel</Button>
    <Button variant="primary" onClick={onConfirm}>Confirm</Button>
  </Modal.Footer>
</Modal>
```

### 3.3 DataTable Standard

```tsx
<DataTable
  data={items}
  columns={columns}
  
  // Features
  enableSearch
  enablePagination
  enableSorting
  enableRowSelection
  
  // Display
  density="compact" | "normal" | "relaxed"
  stickyHeader
  
  // Actions
  onEdit={handler}
  onDelete={handler}
  onCreate={handler}
/>
```

### 3.4 Form Field Pattern

```tsx
<FormField
  label="Username"
  name="username"
  required
  error={errors.username}
  hint="Must be unique"
>
  <Input placeholder="Enter username" />
</FormField>
```

---

## 4. Token System

### 4.1 Color Tokens (Semantic Only)

```css
/* ❌ FORBIDDEN: Direct colors */
color: #3b82f6;
background: rgb(59, 130, 246);

/* ✅ REQUIRED: Semantic tokens */
color: var(--color-primary);
background: var(--color-surface);
border-color: var(--color-border);
```

### 4.2 Spacing Scale (8px base)

| Token | Value | Use Case |
|-------|-------|----------|
| `--space-1` | 4px | Inline gaps |
| `--space-2` | 8px | Tight spacing |
| `--space-3` | 12px | Default gaps |
| `--space-4` | 16px | Card padding |
| `--space-6` | 24px | Section gaps |
| `--space-8` | 32px | Page margins |

### 4.3 Typography Scale

| Token | Size | Line Height | Use |
|-------|------|-------------|-----|
| `--text-xs` | 11px | 1.4 | Captions, badges |
| `--text-sm` | 13px | 1.5 | Secondary text |
| `--text-base` | 14px | 1.5 | Body text |
| `--text-lg` | 16px | 1.5 | Headings |
| `--text-xl` | 20px | 1.3 | Page titles |
| `--text-2xl` | 24px | 1.2 | Hero text |

---

## 5. Dashboard & Widget Governance

### 5.1 Widget Editing Rules

| User Role | View Dashboard | Edit Layout | Add/Remove Widgets | Create Preset |
|-----------|---------------|-------------|-------------------|---------------|
| Viewer | ✅ | ❌ | ❌ | ❌ |
| Operator | ✅ | ❌ | ❌ | ❌ |
| Admin | ✅ | ✅ | ✅ | ❌ |
| Super Admin | ✅ | ✅ | ✅ | ✅ |

### 5.2 Default Dashboard Presets

| Preset | Target User | Widgets |
|--------|-------------|---------|
| **NOC Overview** | NOC Operator | TopologyMap, Alerts, Traffic, HostStatus |
| **Admin Dashboard** | Admin | Auth Stats, User Activity, Policy Violations |
| **Security View** | Security Team | Anomalies, Failed Auth, MAC Violations |
| **Executive** | Management | KPIs, Trends, SLA Compliance |

### 5.3 Widget Customization Limits

```tsx
// Allowed customizations
customization: {
  icon: "Shield",           // ✅ Change icon
  title: "My Widget",       // ✅ Rename
  visualMode: "compact",    // ✅ Density
  colorTheme: "success",    // ✅ Color accent
}

// NOT allowed (widget-level only)
- Data source change       // ❌ Backend controls this
- Time range override      // ❌ Global time applies
- Custom queries           // ❌ Security risk
```

---

## 6. Motion & Animation Guidelines

### 6.1 Allowed Animations

| Context | Animation | Duration | Easing |
|---------|-----------|----------|--------|
| Page enter | `fade + slideUp` | 200ms | `ease-out` |
| Modal open | `fade + scale(0.95→1)` | 150ms | `ease-out` |
| Dropdown | `fade + slideDown` | 100ms | `ease-out` |
| Button hover | `scale(1.02)` | 100ms | `ease-in-out` |
| Card hover | `translateY(-2px)` | 150ms | `ease-out` |

### 6.2 Forbidden Animations

- ❌ Bounce effects
- ❌ Infinite loops
- ❌ Complex sequences (>3 steps)
- ❌ Animations during data loading
- ❌ Any animation on NOC/Wallboard screens

### 6.3 Reduced Motion Support

```tsx
// Always respect user preference
const prefersReducedMotion = useReducedMotion();

<motion.div
  animate={prefersReducedMotion ? {} : { opacity: 1, y: 0 }}
/>
```

---

## 7. Deprecation & Cleanup Plan

### 7.1 styled-jsx Phase-Out

| Status | File Count | Action |
|--------|-----------|--------|
| 🔴 Deprecated | ~5 files | Migrate to Tailwind |
| Timeline | 2 weeks | Complete removal |

### 7.2 Lodash Audit

| Function | Keep/Replace | Reason |
|----------|--------------|--------|
| `debounce` | ✅ Keep | Complex timing |
| `throttle` | ✅ Keep | Complex timing |
| `cloneDeep` | 🔄 Replace | Use `structuredClone()` |
| `isEqual` | 🔄 Replace | Use custom shallow compare |
| `get/set` | 🔄 Replace | Use optional chaining |

### 7.3 Icon Architecture (ADR-008)

Current: Context-aware "Three Pillar" System.
Action: Use centralized wrappers from `@/components/ui/Icon`:
- **NavIcon** (Phosphor DuoTone): Sidebar & High-level management.
- **HardwareIcon** (IBM Carbon): Technical assets & telemetry.
- **ActionIcon** (Lucide @ 1.5px): User interactions & triggers.

---

## 8. Developer Checklist

### Before Creating Any Component:

- [ ] Check if `@cniap/ui` already has it
- [ ] Follow naming convention: `PascalCase`
- [ ] Use semantic tokens (no hardcoded colors)
- [ ] Support `className` prop for overrides
- [ ] Add TypeScript types
- [ ] Test with keyboard navigation
- [ ] Test with screen reader

### Before Adding a Library:

- [ ] Check if existing library can do it
- [ ] Check bundle size impact
- [ ] Get architecture review approval
- [ ] Document usage in this governance file

---

## 9. @cniap/ui Package Blueprint

### Directory Structure

```
frontend/src/components/
├── @cniap/
│   ├── ui/
│   │   ├── primitives/
│   │   │   ├── Button.tsx
│   │   │   ├── Input.tsx
│   │   │   ├── Select.tsx
│   │   │   ├── Modal.tsx
│   │   │   ├── Tooltip.tsx
│   │   │   └── index.ts
│   │   ├── patterns/
│   │   │   ├── DataTable.tsx
│   │   │   ├── FormField.tsx
│   │   │   ├── SearchFilter.tsx
│   │   │   └── index.ts
│   │   ├── charts/
│   │   │   ├── TimeSeriesChart.tsx
│   │   │   ├── KPICard.tsx
│   │   │   ├── PieChart.tsx
│   │   │   └── index.ts
│   │   ├── layouts/
│   │   │   ├── PageContainer.tsx
│   │   │   ├── DashboardGrid.tsx
│   │   │   └── index.ts
│   │   └── index.ts        ← Main export
│   └── icons/
│       ├── NetworkIcons.tsx
│       ├── SecurityIcons.tsx
│       └── index.ts
```

### Import Pattern

```tsx
// ✅ Correct
import { NavIcon, HardwareIcon, ActionIcon } from '@/components/ui/Icon';
import { House, ListDashes } from '@phosphor-icons/react';
import { Router, Chip } from '@carbon/icons-react';
import { Pencil, Trash2 } from 'lucide-react';

// ❌ Forbidden
import { IconRouter } from '@tabler/icons-react'; // Deprecated
import { Home } from 'lucide-react';              // Use NavIcon + Phosphor for nav
```

---

## 10. Enforcement & Review

### Code Review Checklist

| Area | Check |
|------|-------|
| **Components** | Uses `@cniap/ui` wrappers, not raw Radix |
| **Styling** | Semantic tokens only, no hardcoded colors |
| **Animation** | Within guidelines, respects reduced motion |
| **Charts** | Follows library matrix |
| **Types** | Full TypeScript, no `any` |

### Automated Checks (ESLint Rules)

```js
// .eslintrc (future)
rules: {
  'no-restricted-imports': ['error', {
    patterns: [
      '@radix-ui/*',           // Use @cniap/ui
      'lucide-react',          // Use @cniap/icons
      'styled-jsx',            // Deprecated
    ]
  }],
  'cniap/semantic-colors': 'error',
  'cniap/motion-guidelines': 'warn',
}
```

---

## Changelog

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-01-06 | Initial governance document |

---

> **Dokumen ini adalah "hukum" UI CNIAP.**
> Setiap deviasi harus melalui architecture review.
