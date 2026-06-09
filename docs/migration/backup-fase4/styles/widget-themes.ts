/**
 * Enterprise Widget Theme System - CNIAP v2
 * 
 * Professional design tokens for consistent widget styling across the dashboard.
 * Supports glass morphism, gradients, shadows, and responsive typography.
 */

export const WidgetTheme = {
  // === GLASS MORPHISM VARIANTS ===
  glass: {
    // Subtle glass for nested components
    subtle: {
      background: 'rgba(255, 255, 255, 0.02)',
      border: '1px solid rgba(255, 255, 255, 0.05)',
      backdropBlur: 'blur(8px)',
      shadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
    },
    
    // Default glass for standard widgets
    default: {
      background: 'rgba(255, 255, 255, 0.03)',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      backdropBlur: 'blur(12px)',
      shadow: '0 4px 16px rgba(0, 0, 0, 0.15)',
    },
    
    // Strong glass for emphasized widgets
    strong: {
      background: 'rgba(255, 255, 255, 0.05)',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      backdropBlur: 'blur(16px)',
      shadow: '0 8px 24px rgba(0, 0, 0, 0.2)',
    },
    
    // Premium glass for hero widgets
    premium: {
      background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.03) 100%)',
      border: '1px solid rgba(255, 255, 255, 0.15)',
      backdropBlur: 'blur(20px)',
      shadow: '0 12px 32px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
    },
  },

  // === COLOR PALETTES ===
  colors: {
    // Status colors with semantic meaning
    status: {
      success: {
        primary: '#10b981',
        light: '#34d399',
        dark: '#059669',
        gradient: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
        glow: 'rgba(16, 185, 129, 0.3)',
      },
      warning: {
        primary: '#f59e0b',
        light: '#fbbf24',
        dark: '#d97706',
        gradient: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
        glow: 'rgba(245, 158, 11, 0.3)',
      },
      error: {
        primary: '#ef4444',
        light: '#f87171',
        dark: '#dc2626',
        gradient: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
        glow: 'rgba(239, 68, 68, 0.3)',
      },
      info: {
        primary: '#3b82f6',
        light: '#60a5fa',
        dark: '#2563eb',
        gradient: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
        glow: 'rgba(59, 130, 246, 0.3)',
      },
      neutral: {
        primary: '#6b7280',
        light: '#9ca3af',
        dark: '#4b5563',
        gradient: 'linear-gradient(135deg, #6b7280 0%, #4b5563 100%)',
        glow: 'rgba(107, 114, 128, 0.3)',
      },
    },

    // Brand colors for KPI metrics
    brand: {
      primary: {
        50: '#eff6ff',
        100: '#dbeafe',
        200: '#bfdbfe',
        300: '#93c5fd',
        400: '#60a5fa',
        500: '#3b82f6',
        600: '#2563eb',
        700: '#1d4ed8',
        800: '#1e40af',
        900: '#1e3a8a',
      },
      secondary: {
        50: '#f0f9ff',
        100: '#e0f2fe',
        200: '#bae6fd',
        300: '#7dd3fc',
        400: '#38bdf8',
        500: '#0ea5e9',
        600: '#0284c7',
        700: '#0369a1',
        800: '#075985',
        900: '#0c4a6e',
      },
      accent: {
        50: '#fdf4ff',
        100: '#fae8ff',
        200: '#f5d0fe',
        300: '#f0abfc',
        400: '#e879f9',
        500: '#d946ef',
        600: '#c026d3',
        700: '#a21caf',
        800: '#86198f',
        900: '#701a75',
      },
    },

    // Chart color schemes
    charts: {
      // Professional color palette for data visualization
      categorical: [
        '#3b82f6', // Blue
        '#10b981', // Green
        '#f59e0b', // Amber
        '#ef4444', // Red
        '#8b5cf6', // Purple
        '#06b6d4', // Cyan
        '#f97316', // Orange
        '#ec4899', // Pink
      ],
      
      // Sequential scale (light to dark)
      sequential: {
        blue: ['#dbeafe', '#93c5fd', '#3b82f6', '#1e40af', '#1e3a8a'],
        green: ['#d1fae5', '#6ee7b7', '#10b981', '#047857', '#065f46'],
        purple: ['#ede9fe', '#c4b5fd', '#8b5cf6', '#6d28d9', '#5b21b6'],
        orange: ['#fed7aa', '#fdba74', '#f97316', '#c2410c', '#9a3412'],
      },
      
      // Diverging scale (negative to positive)
      diverging: {
        redBlue: ['#ef4444', '#f87171', '#9ca3af', '#60a5fa', '#3b82f6'],
        orangeCyan: ['#f97316', '#fdba74', '#d1d5db', '#67e8f9', '#06b6d4'],
      },
      
      // Heatmap intensity
      heatmap: ['#1e3a8a', '#3b82f6', '#60a5fa', '#93c5fd', '#dbeafe'],
    },
  },

  // === SHADOW DEPTHS ===
  shadows: {
    sm: '0 1px 2px rgba(0, 0, 0, 0.05)',
    md: '0 4px 6px rgba(0, 0, 0, 0.07), 0 2px 4px rgba(0, 0, 0, 0.06)',
    lg: '0 10px 15px rgba(0, 0, 0, 0.1), 0 4px 6px rgba(0, 0, 0, 0.05)',
    xl: '0 20px 25px rgba(0, 0, 0, 0.15), 0 8px 10px rgba(0, 0, 0, 0.1)',
    '2xl': '0 25px 50px rgba(0, 0, 0, 0.25)',
    inner: 'inset 0 2px 4px rgba(0, 0, 0, 0.06)',
    
    // Colored glows for emphasis
    glow: {
      blue: '0 0 20px rgba(59, 130, 246, 0.5)',
      green: '0 0 20px rgba(16, 185, 129, 0.5)',
      red: '0 0 20px rgba(239, 68, 68, 0.5)',
      purple: '0 0 20px rgba(139, 92, 246, 0.5)',
    },
  },

  // === ANIMATION PRESETS ===
  animations: {
    // Duration values
    duration: {
      fast: '150ms',
      normal: '250ms',
      slow: '400ms',
      slower: '600ms',
    },
    
    // Easing curves
    easing: {
      easeIn: 'cubic-bezier(0.4, 0, 1, 1)',
      easeOut: 'cubic-bezier(0, 0, 0.2, 1)',
      easeInOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
      spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    },
    
    // Common transitions
    transition: {
      all: 'all 250ms cubic-bezier(0.4, 0, 0.2, 1)',
      colors: 'background-color 250ms cubic-bezier(0.4, 0, 0.2, 1), border-color 250ms cubic-bezier(0.4, 0, 0.2, 1), color 250ms cubic-bezier(0.4, 0, 0.2, 1)',
      transform: 'transform 250ms cubic-bezier(0.4, 0, 0.2, 1)',
      opacity: 'opacity 250ms cubic-bezier(0.4, 0, 0.2, 1)',
    },
    
    // Keyframe animations
    keyframes: {
      fadeIn: {
        from: { opacity: 0 },
        to: { opacity: 1 },
      },
      slideUp: {
        from: { transform: 'translateY(10px)', opacity: 0 },
        to: { transform: 'translateY(0)', opacity: 1 },
      },
      slideDown: {
        from: { transform: 'translateY(-10px)', opacity: 0 },
        to: { transform: 'translateY(0)', opacity: 1 },
      },
      scaleIn: {
        from: { transform: 'scale(0.95)', opacity: 0 },
        to: { transform: 'scale(1)', opacity: 1 },
      },
      pulse: {
        '0%, 100%': { opacity: 1 },
        '50%': { opacity: 0.5 },
      },
      spin: {
        from: { transform: 'rotate(0deg)' },
        to: { transform: 'rotate(360deg)' },
      },
    },
  },

  // === TYPOGRAPHY SCALES ===
  typography: {
    // Widget title sizes
    title: {
      sm: {
        fontSize: '0.875rem',    // 14px
        fontWeight: '600',
        lineHeight: '1.25rem',
        letterSpacing: '-0.01em',
      },
      md: {
        fontSize: '1rem',        // 16px
        fontWeight: '600',
        lineHeight: '1.5rem',
        letterSpacing: '-0.01em',
      },
      lg: {
        fontSize: '1.125rem',    // 18px
        fontWeight: '700',
        lineHeight: '1.75rem',
        letterSpacing: '-0.02em',
      },
      xl: {
        fontSize: '1.25rem',     // 20px
        fontWeight: '700',
        lineHeight: '1.75rem',
        letterSpacing: '-0.02em',
      },
    },
    
    // Metric values
    metric: {
      sm: {
        fontSize: '1.5rem',      // 24px
        fontWeight: '700',
        lineHeight: '2rem',
        letterSpacing: '-0.02em',
      },
      md: {
        fontSize: '2.25rem',     // 36px
        fontWeight: '800',
        lineHeight: '2.5rem',
        letterSpacing: '-0.03em',
      },
      lg: {
        fontSize: '3rem',        // 48px
        fontWeight: '800',
        lineHeight: '1',
        letterSpacing: '-0.03em',
      },
      xl: {
        fontSize: '4rem',        // 64px
        fontWeight: '900',
        lineHeight: '1',
        letterSpacing: '-0.04em',
      },
    },
    
    // Body text
    body: {
      xs: {
        fontSize: '0.75rem',     // 12px
        lineHeight: '1rem',
      },
      sm: {
        fontSize: '0.875rem',    // 14px
        lineHeight: '1.25rem',
      },
      md: {
        fontSize: '1rem',        // 16px
        lineHeight: '1.5rem',
      },
    },
    
    // Labels
    label: {
      fontSize: '0.75rem',       // 12px
      fontWeight: '500',
      lineHeight: '1rem',
      textTransform: 'uppercase',
      letterSpacing: '0.05em',
    },
  },

  // === SPACING SYSTEM ===
  spacing: {
    widget: {
      padding: {
        sm: '0.75rem',      // 12px
        md: '1rem',         // 16px
        lg: '1.5rem',       // 24px
        xl: '2rem',         // 32px
      },
      gap: {
        sm: '0.5rem',       // 8px
        md: '0.75rem',      // 12px
        lg: '1rem',         // 16px
        xl: '1.5rem',       // 24px
      },
    },
    grid: {
      gap: '1rem',          // 16px
      margin: '1.5rem',     // 24px
    },
  },

  // === BORDER RADIUS ===
  radius: {
    sm: '0.375rem',         // 6px
    md: '0.5rem',           // 8px
    lg: '0.75rem',          // 12px
    xl: '1rem',             // 16px
    '2xl': '1.5rem',        // 24px
    full: '9999px',
  },

  // === RESPONSIVE BREAKPOINTS ===
  breakpoints: {
    mobile: '640px',
    tablet: '768px',
    desktop: '1024px',
    wide: '1280px',
    ultrawide: '1536px',
  },
} as const;

// === HELPER FUNCTIONS ===

/**
 * Get CSS class string for glass effect
 */
export function getGlassClass(variant: keyof typeof WidgetTheme.glass = 'default'): string {
  return `backdrop-blur-${variant} border border-[rgba(255,255,255,0.1)]`;
}

/**
 * Get status color based on value thresholds
 */
export function getStatusColor(
  value: number,
  thresholds: { success: number; warning: number }
): keyof typeof WidgetTheme.colors.status {
  if (value >= thresholds.success) return 'success';
  if (value >= thresholds.warning) return 'warning';
  return 'error';
}

/**
 * Get gradient background for metric cards
 */
export function getMetricGradient(status: keyof typeof WidgetTheme.colors.status): string {
  return WidgetTheme.colors.status[status].gradient;
}

/**
 * Format large numbers with K/M/B suffixes
 */
export function formatMetricValue(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined) return '0';
  
  const numValue = Number(value);
  if (isNaN(numValue)) return '0';

  if (numValue >= 1e9) return `${(numValue / 1e9).toFixed(decimals)}B`;
  if (numValue >= 1e6) return `${(numValue / 1e6).toFixed(decimals)}M`;
  if (numValue >= 1e3) return `${(numValue / 1e3).toFixed(decimals)}K`;
  return numValue.toFixed(decimals);
}

/**
 * Get responsive font size based on viewport
 */
export function getResponsiveFontSize(base: number, scale: number = 0.875): string {
  return `clamp(${base * scale}rem, ${base}vw, ${base}rem)`;
}

export default WidgetTheme;
