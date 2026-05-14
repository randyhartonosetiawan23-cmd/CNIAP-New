/**
 * Dashboard Grid Layout Configuration
 * Using react-grid-layout for professional drag-and-drop
 */

export interface DashboardLayoutConfig {
    i: string; // Widget ID
    x: number; // Grid column position (0-based)
    y: number; // Grid row position (0-based)
    w: number; // Width in grid columns
    h: number; // Height in grid rows
    minW?: number; // Minimum width
    minH?: number; // Minimum height
    maxW?: number; // Maximum width
    maxH?: number; // Maximum height
    static?: boolean; // Cannot be moved/resized
}

/**
 * Default dashboard layout (12-column grid)
 */
export const defaultDashboardLayout: DashboardLayoutConfig[] = [
    // Row 1: Summary KPIs
    { i: 'summary', x: 0, y: 0, w: 12, h: 6, minH: 4 },

    // Row 2: Traffic & Bandwidth
    { i: 'traffic', x: 0, y: 6, w: 6, h: 4, minH: 3, minW: 4 },
    { i: 'bandwidth', x: 6, y: 6, w: 6, h: 4, minH: 3, minW: 4 },

    // Row 3: Host Status & Active Alerts
    { i: 'hosts', x: 0, y: 10, w: 6, h: 4, minH: 3, minW: 4 },
    { i: 'alerts', x: 6, y: 10, w: 6, h: 4, minH: 3, minW: 4 },

    // Row 4: System Overview
    { i: 'system', x: 0, y: 14, w: 12, h: 5, minH: 4 },
];

/**
 * Responsive breakpoints
 */
export const gridBreakpoints = {
    lg: 1200,
    md: 996,
    sm: 768,
    xs: 480,
    xxs: 0,
};

/**
 * Columns per breakpoint
 */
export const gridCols = {
    lg: 12,
    md: 10,
    sm: 6,
    xs: 4,
    xxs: 2,
};

/**
 * Widget size constraints
 */
export const widgetConstraints = {
    chart: { minW: 4, minH: 3, maxW: 12, maxH: 8 },
    kpi: { minW: 2, minH: 2, maxW: 4, maxH: 3 },
    table: { minW: 6, minH: 4, maxW: 12, maxH: 10 },
    summary: { minW: 8, minH: 4, maxW: 12, maxH: 8 },
} as const;
