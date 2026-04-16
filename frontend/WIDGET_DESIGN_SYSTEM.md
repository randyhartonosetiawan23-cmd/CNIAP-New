# CNIAP v2 - Widget Design System

## Overview
Comprehensive design system untuk memastikan semua widgets konsisten, modern, dan professional.

## Design Principles

### 1. **Clarity First**
- Semua metrics harus jelas dan mudah dibaca
- Gunakan unit yang eksplisit (MB/s, Mbps, KB/s, Gbps)
- Label upload/download harus terpisah dan jelas
- No ambiguity - users should understand data at a glance

### 2. **Consistency**
- Semua widgets menggunakan spacing system yang sama
- Typography hierarchy konsisten
- Color schemes terstandarisasi
- Border radius dan shadows uniform

### 3. **Performance**
- No mock data - semua data dari real API
- Loading states yang jelas
- Error handling yang professional
- Smooth transitions (300ms cubic-bezier)

### 4. **Accessibility**
- High contrast ratios
- Readable font sizes (min 0.75rem)
- Clear visual hierarchy
- Keyboard navigation support

---

## Spacing System

```css
/* Padding */
.widget-padding-sm   { padding: 0.75rem; }   /* 12px */
.widget-padding-md   { padding: 1rem; }      /* 16px */
.widget-padding-lg   { padding: 1.5rem; }    /* 24px */

/* Gap */
.widget-gap-sm       { gap: 0.5rem; }        /* 8px */
.widget-gap-md       { gap: 0.75rem; }       /* 12px */
.widget-gap-lg       { gap: 1rem; }          /* 16px */
```

---

## Typography Scale

```css
/* Labels */
font-size: 0.75rem;      /* 12px - Secondary info */
font-weight: 500;
text-transform: uppercase;
letter-spacing: 0.08em;
color: rgba(255, 255, 255, 0.6);

/* Values */
font-size: 1.875rem;     /* 30px - Main metric */
font-weight: 700;
letter-spacing: -0.02em;
color: rgba(255, 255, 255, 0.95);

/* Subtitles */
font-size: 0.8125rem;    /* 13px - Supporting info */
font-weight: 500;
color: rgba(255, 255, 255, 0.5);
```

---

## Color Palette

### Primary Colors
```css
--widget-blue:    #3b82f6;    /* Primary actions */
--widget-green:   #10b981;    /* Success, positive trends */
--widget-red:     #ef4444;    /* Errors, critical alerts */
--widget-amber:   #f59e0b;    /* Warnings */
--widget-purple:  #8b5cf6;    /* Secondary */
--widget-cyan:    #06b6d4;    /* Info */
--widget-indigo:  #6366f1;    /* Accent */
--widget-pink:    #ec4899;    /* Highlight */
```

### Glassmorphism
```css
--glass-bg:           rgba(255, 255, 255, 0.03);
--glass-border:       rgba(255, 255, 255, 0.08);
--glass-hover-bg:     rgba(255, 255, 255, 0.06);
--glass-hover-border: rgba(255, 255, 255, 0.12);
```

---

## Component Patterns

### 1. Widget Container
```tsx
<div className="widget-enhanced widget-theme-blue">
  <div className="widget-header-enhanced">
    <h3 className="widget-title-enhanced">Widget Title</h3>
  </div>
  <div className="widget-padding-lg">
    {/* Content */}
  </div>
</div>
```

### 2. Stat Card
```tsx
<div className="widget-stat-card">
  <p className="widget-label">Label</p>
  <p className="widget-value">123.45</p>
  <p className="widget-subtitle">Unit / Description</p>
</div>
```

### 3. Badge
```tsx
<span className="widget-badge success">Active</span>
<span className="widget-badge warning">Warning</span>
<span className="widget-badge error">Critical</span>
<span className="widget-badge info">Info</span>
```

### 4. Empty State
```tsx
<div className="widget-empty-state">
  <Activity className="w-12 h-12" />
  <p>No data available</p>
  <p className="small">Waiting for network activity...</p>
</div>
```

---

## Data Formatting Standards

### Bandwidth
```typescript
function formatBandwidth(mbps: number): string {
  if (mbps >= 1000) {
    return `${(mbps / 1000).toFixed(2)} Gbps`;
  } else if (mbps >= 1) {
    return `${mbps.toFixed(2)} Mbps`;
  } else {
    return `${(mbps * 1000).toFixed(0)} Kbps`;
  }
}
```

### Numbers
```typescript
// Large numbers with K/M/B suffix
function formatNumber(num: number): string {
  if (num >= 1e9) return `${(num / 1e9).toFixed(2)}B`;
  if (num >= 1e6) return `${(num / 1e6).toFixed(2)}M`;
  if (num >= 1e3) return `${(num / 1e3).toFixed(2)}K`;
  return num.toString();
}
```

### Percentages
```typescript
function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}
```

### Time
```typescript
function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { 
    hour: '2-digit', 
    minute: '2-digit', 
    second: '2-digit' 
  });
}
```

---

## Widget States

### Loading
```tsx
{state.status === 'loading' && (
  <div className="widget-skeleton h-24" />
)}
```

### Error
```tsx
{state.status === 'error' && (
  <div className="widget-empty-state">
    <AlertCircle className="w-12 h-12 text-red-400" />
    <p>Failed to load data</p>
    <p className="small">{state.error?.message}</p>
  </div>
)}
```

### Empty
```tsx
{data && data.length === 0 && (
  <div className="widget-empty-state">
    <Icon className="w-12 h-12" />
    <p>No data available</p>
  </div>
)}
```

---

## Animation Standards

### Transitions
```css
/* Standard transition for most interactions */
transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);

/* Hover states */
transform: translateY(-2px);
box-shadow: var(--shadow-lg);
```

### Loading Animation
```css
@keyframes skeleton {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
```

### Count-up Animation
```css
@keyframes countUp {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
```

---

## Real Data Requirements

### ❌ NEVER DO THIS
```typescript
// NO mock data generators
const generateData = () => Array.from({ length: 30 }, () => Math.random() * 100);

// NO hardcoded values
const data = { value: 123, status: "active" };

// NO placeholder text in production
<p>Lorem ipsum dolor sit amet</p>
```

### ✅ ALWAYS DO THIS
```typescript
// Use real API with proper error handling
const { data, state } = useWidgetData({
  fetchFn: () => apiFetch('/dashboard/data/traffic'),
  refreshInterval: 5,
});

// Clear units and labels
<p className="widget-value">{formatBandwidth(data.download_mbps)}</p>
<p className="widget-label">↓ Download Speed</p>

// Professional empty states
{!data && <EmptyState message="No traffic data available" />}
```

---

## Checklist for New Widgets

Before deploying any widget:

- [ ] No mock data - all data from real API
- [ ] Clear units (MB/s, Mbps, etc.) displayed
- [ ] Upload/Download clearly separated
- [ ] Loading state implemented
- [ ] Error state with clear message
- [ ] Empty state handled gracefully
- [ ] Proper TypeScript types defined
- [ ] Consistent spacing (use design system classes)
- [ ] Smooth transitions (300ms cubic-bezier)
- [ ] Accessible labels and ARIA attributes
- [ ] Mobile responsive
- [ ] Tested with real backend

---

## Examples

### ✅ Good: Network Traffic Widget
```tsx
// Clear labels, real data, proper formatting
<div className="grid grid-cols-2 gap-3">
  <div className="widget-stat-card">
    <ArrowDownCircle className="w-5 h-5 text-green-400" />
    <p className="widget-label">Download</p>
    <p className="widget-value">{formatBandwidth(data.download_mbps)}</p>
    <p className="widget-subtitle">Peak: {formatBandwidth(data.peak_download)}</p>
  </div>
  <div className="widget-stat-card">
    <ArrowUpCircle className="w-5 h-5 text-blue-400" />
    <p className="widget-label">Upload</p>
    <p className="widget-value">{formatBandwidth(data.upload_mbps)}</p>
    <p className="widget-subtitle">Peak: {formatBandwidth(data.peak_upload)}</p>
  </div>
</div>
```

### ❌ Bad: Unclear Widget
```tsx
// Ambiguous, no units, mixed data
<div>
  <p>Traffic</p>
  <p>{data.value}</p>
  <p>Speed: fast</p>
</div>
```

---

## Maintenance

- Review widgets quarterly for consistency
- Update design system when adding new patterns
- Keep WIDGET_DESIGN_SYSTEM.md updated
- Run audit: `grep -r "Math.random\|generateData\|mock" components/widgets/`
