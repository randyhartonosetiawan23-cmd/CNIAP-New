'use client';

/**
 * [ENTERPRISE] Brand Colors & Theme - CNIAP Enterprise
 *
 * Design system tokens for consistent enterprise branding.
 */

export const BRAND_COLORS = {
    // Primary Palette
    primary: {
        50: '#eef2ff',
        100: '#e0e7ff',
        200: '#c7d2fe',
        300: '#a5b4fc',
        400: '#818cf8',
        500: '#6366f1',
        600: '#4f46e5',
        700: '#4338ca',
        800: '#3730a3',
        900: '#312e81',
        950: '#1e1b4b',
    },

    // Accent Palette (Cyan)
    accent: {
        50: '#ecfeff',
        100: '#cffafe',
        200: '#a5f3fc',
        300: '#67e8f9',
        400: '#22d3ee',
        500: '#06b6d4',
        600: '#0891b2',
        700: '#0e7490',
        800: '#155e75',
        900: '#164e63',
    },

    // Semantic Colors
    success: '#10b981',
    warning: '#f59e0b',
    danger: '#ef4444',
    info: '#3b82f6',

    // Neutral
    background: '#050508',
    surface: '#0a0a10',
    surfaceHover: '#0f0f18',
    border: 'rgba(255, 255, 255, 0.08)',
    text: '#f8fafc',
    textMuted: '#94a3b8',
};

export const BRAND_GRADIENTS = {
    primary: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #06b6d4 100%)',
    primarySubtle: 'linear-gradient(135deg, rgba(99, 102, 241, 0.15) 0%, rgba(6, 182, 212, 0.05) 100%)',
    accent: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)',
    dark: 'linear-gradient(180deg, #0a0a10 0%, #050508 100%)',
    glow: 'radial-gradient(circle at center, rgba(99, 102, 241, 0.25) 0%, transparent 70%)',
};

export const BRAND_SHADOWS = {
    sm: '0 1px 2px rgba(0, 0, 0, 0.3)',
    md: '0 4px 6px rgba(0, 0, 0, 0.4), 0 2px 4px rgba(0, 0, 0, 0.3)',
    lg: '0 10px 15px rgba(0, 0, 0, 0.5), 0 4px 6px rgba(0, 0, 0, 0.4)',
    xl: '0 20px 25px rgba(0, 0, 0, 0.6), 0 10px 10px rgba(0, 0, 0, 0.5)',
    glow: '0 0 20px rgba(99, 102, 241, 0.3)',
    glowLg: '0 0 40px rgba(99, 102, 241, 0.4)',
};

export const BRAND_TYPOGRAPHY = {
    fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
    },
    fontSize: {
        xs: '0.75rem',
        sm: '0.875rem',
        base: '1rem',
        lg: '1.125rem',
        xl: '1.25rem',
        '2xl': '1.5rem',
        '3xl': '1.875rem',
        '4xl': '2.25rem',
        '5xl': '3rem',
    },
    fontWeight: {
        normal: 400,
        medium: 500,
        semibold: 600,
        bold: 700,
        black: 900,
    },
};

export const BRAND_SPACING = {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
    '2xl': '3rem',
    '3xl': '4rem',
};

export const BRAND_RADIUS = {
    sm: '0.5rem',
    md: '0.75rem',
    lg: '1rem',
    xl: '1.25rem',
    full: '9999px',
};

// CSS Custom Properties generator
export function generateCSSVariables(): string {
    return `
:root {
    --brand-primary: ${BRAND_COLORS.primary[500]};
    --brand-primary-light: ${BRAND_COLORS.primary[400]};
    --brand-primary-dark: ${BRAND_COLORS.primary[600]};
    --brand-accent: ${BRAND_COLORS.accent[500]};
    --brand-success: ${BRAND_COLORS.success};
    --brand-warning: ${BRAND_COLORS.warning};
    --brand-danger: ${BRAND_COLORS.danger};
    --brand-background: ${BRAND_COLORS.background};
    --brand-surface: ${BRAND_COLORS.surface};
    --brand-text: ${BRAND_COLORS.text};
    --brand-text-muted: ${BRAND_COLORS.textMuted};
    --brand-border: ${BRAND_COLORS.border};
    --brand-gradient-primary: ${BRAND_GRADIENTS.primary};
    --brand-gradient-accent: ${BRAND_GRADIENTS.accent};
    --brand-shadow-glow: ${BRAND_SHADOWS.glow};
}
`;
}

const BrandTheme = {
    colors: BRAND_COLORS,
    gradients: BRAND_GRADIENTS,
    shadows: BRAND_SHADOWS,
    typography: BRAND_TYPOGRAPHY,
    spacing: BRAND_SPACING,
    radius: BRAND_RADIUS,
};

export default BrandTheme;
