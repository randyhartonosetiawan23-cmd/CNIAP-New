// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Establish a neutral zinc action surface for enterprise primary controls.
// REASON  : Blue is reserved for information and telemetry; mutation and submit actions must share the NAS baseline.
// IMPACT  : Frontend design tokens and shared variant definitions; data and interaction contracts remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP ENTERPRISE DESIGN SYSTEM v3.0
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Complete design system for enterprise NOC/NMS applications
 * Inspired by: VS Code, Gemini, UniFi, Grafana, Zabbix, Ruijie Cloud
 * 
 * @version 3.0.0
 * @author CNIAP Team
 */

// ═══════════════════════════════════════════════════════════════════════════
// SPACING SYSTEM - 8px base unit
// ═══════════════════════════════════════════════════════════════════════════

export const spacing = {
  xs: '4px',      // 0.5 unit
  sm: '8px',      // 1 unit
  md: '16px',     // 2 units
  lg: '24px',     // 3 units
  xl: '32px',     // 4 units
  '2xl': '48px',  // 6 units
  '3xl': '64px',  // 8 units
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// TYPOGRAPHY SCALE
// ═══════════════════════════════════════════════════════════════════════════

export const typography = {
  // Font Families
  fontFamily: {
    sans: 'var(--font-sans)',
    mono: 'var(--font-mono)',
  },
  
  // Font Sizes (rem)
  fontSize: {
    xs: '0.75rem',      // 12px - Labels, captions
    sm: '0.875rem',     // 14px - Body text, UI
    base: '1rem',       // 16px - Default
    lg: '1.125rem',     // 18px - Subheadings
    xl: '1.25rem',      // 20px - Card titles
    '2xl': '1.5rem',    // 24px - Section headers
    '3xl': '1.875rem',  // 30px - Page titles
    '4xl': '2.25rem',   // 36px - Hero text
    '5xl': '3rem',      // 48px - Display text
  },
  
  // Font Weights
  fontWeight: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
  
  // Line Heights
  lineHeight: {
    tight: 1.25,
    normal: 1.5,
    relaxed: 1.75,
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// COLOR PALETTE - Semantic tokens
// ═══════════════════════════════════════════════════════════════════════════

export const colors = {
  // Status Colors
  status: {
    success: {
      DEFAULT: '#10B981',  // Emerald-500
      light: '#34D399',    // Emerald-400
      dark: '#059669',     // Emerald-600
      bg: 'rgba(16, 185, 129, 0.1)',
    },
    warning: {
      DEFAULT: '#F59E0B',  // Amber-500
      light: '#FBBF24',    // Amber-400
      dark: '#D97706',     // Amber-600
      bg: 'rgba(245, 158, 11, 0.1)',
    },
    error: {
      DEFAULT: '#EF4444',  // Red-500
      light: '#F87171',    // Red-400
      dark: '#DC2626',     // Red-600
      bg: 'rgba(239, 68, 68, 0.1)',
    },
    info: {
      DEFAULT: '#3B82F6',  // Blue-500
      light: '#60A5FA',    // Blue-400
      dark: '#2563EB',     // Blue-600
      bg: 'rgba(59, 130, 246, 0.1)',
    },
  },
  
  // Semantic Colors
  // Informational accent only. Primary actions use the neutral action token below.
  primary: {
    DEFAULT: '#3B82F6',  // Blue-500
    hover: '#2563EB',    // Blue-600
    active: '#1D4ED8',   // Blue-700
    glow: 'rgba(59, 130, 246, 0.3)',
  },
  action: {
    DEFAULT: '#E4E4E7',  // Zinc-200
    hover: '#FAFAFA',    // Zinc-50
    active: '#D4D4D8',   // Zinc-300
    foreground: '#18181B', // Zinc-900
  },
  
  // Component Colors
  metric: {
    blue: '#3B82F6',
    green: '#10B981',
    cyan: '#06B6D6',
    purple: '#A855F7',
    orange: '#F97316',
    red: '#EF4444',
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// SHADOWS - Depth system
// ═══════════════════════════════════════════════════════════════════════════

export const shadows = {
  sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
  base: '0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px -1px rgba(0, 0, 0, 0.1)',
  md: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)',
  lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)',
  xl: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
  
  // Glow effects
  glow: {
    blue: '0 0 24px rgba(59, 130, 246, 0.15)',
    green: '0 0 24px rgba(16, 185, 129, 0.15)',
    purple: '0 0 24px rgba(168, 85, 247, 0.15)',
    red: '0 0 24px rgba(239, 68, 68, 0.15)',
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// BORDER RADIUS
// ═══════════════════════════════════════════════════════════════════════════

export const borderRadius = {
  none: '0',
  sm: '0.375rem',    // 6px
  base: '0.5rem',    // 8px
  md: '0.75rem',     // 12px
  lg: '1rem',        // 16px
  xl: '1.5rem',      // 24px
  '2xl': '2rem',     // 32px
  full: '9999px',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// ANIMATION SYSTEM
// ═══════════════════════════════════════════════════════════════════════════

export const animations = {
  duration: {
    fast: '150ms',
    base: '200ms',
    medium: '300ms',
    slow: '500ms',
  },
  
  easing: {
    default: 'cubic-bezier(0.4, 0, 0.2, 1)',
    in: 'cubic-bezier(0.4, 0, 1, 1)',
    out: 'cubic-bezier(0, 0, 0.2, 1)',
    inOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
  },
  
  // Presets
  fadeIn: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    transition: { duration: 0.3 },
  },
  
  slideUp: {
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.4, ease: [0.4, 0, 0.2, 1] },
  },
  
  scaleIn: {
    initial: { opacity: 0, scale: 0.95 },
    animate: { opacity: 1, scale: 1 },
    transition: { duration: 0.3 },
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// BREAKPOINTS - Responsive design
// ═══════════════════════════════════════════════════════════════════════════

export const breakpoints = {
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
  '2xl': '1536px',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// Z-INDEX SCALE - Layering system
// ═══════════════════════════════════════════════════════════════════════════

export const zIndex = {
  base: 0,
  dropdown: 1000,
  sticky: 1100,
  fixed: 1200,
  modalBackdrop: 1300,
  modal: 1400,
  popover: 1500,
  tooltip: 1600,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// COMPONENT VARIANTS - Reusable patterns
// ═══════════════════════════════════════════════════════════════════════════

export const variants = {
  card: {
    base: 'bg-surface-1 border border-border rounded-none',
    hover: 'hover:border-border-strong transition-colors duration-200',
    elevated: 'shadow-none',
  },

  button: {
    primary: 'bg-action-primary text-action-primary-foreground hover:bg-action-primary/90',
    secondary: 'bg-surface-highlight hover:bg-border',
    ghost: 'hover:bg-surface-highlight',
    danger: 'bg-red-500 text-white hover:bg-red-600',
  },

  input: {
    base: 'bg-surface-1 border border-border rounded-none px-3 py-2',
    focus: 'focus:border-border-strong focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background',
    error: 'border-red-500 focus:border-red-500 focus:ring-red-500/20',
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// GRID SYSTEM
// ═══════════════════════════════════════════════════════════════════════════

export const grid = {
  columns: {
    1: 'grid-cols-1',
    2: 'grid-cols-1 md:grid-cols-2',
    3: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4',
    6: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-6',
  },
  gap: {
    sm: 'gap-4',
    md: 'gap-6',
    lg: 'gap-8',
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// EXPORT DESIGN SYSTEM
// ═══════════════════════════════════════════════════════════════════════════

export const designSystem = {
  spacing,
  typography,
  colors,
  shadows,
  borderRadius,
  animations,
  breakpoints,
  zIndex,
  variants,
  grid,
} as const;

export default designSystem;
