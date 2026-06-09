/**
 * Base Widget Interfaces - CNIAP v2
 * 
 * Core type definitions for widget system hierarchy.
 * All widgets should implement or extend these interfaces.
 */

export interface BaseWidgetProps {
    /** Unique widget instance ID */
    id: string;
    /** Widget display title */
    title: string;
    /** Widget configuration */
    config?: WidgetConfig;
    /** Execution context (time range, filters, etc) */
    context?: WidgetContext;
    /** Interaction callback for drill-downs, modals, etc */
    onInteraction?: (interaction: WidgetInteraction) => void;
}

export type WidgetStatus = 'idle' | 'loading' | 'error' | 'empty';

export interface WidgetState {
    /** Current operational status */
    status: WidgetStatus;
    /** Last successful data update */
    lastUpdated?: Date;
    /** Error details if status is 'error' */
    error?: Error;
}

export interface WidgetConfig {
    /** Custom title override */
    title?: string;
    /** Custom description override */
    description?: string;
    /** Subtitle override */
    subtitle?: string;
    /** Custom action element */
    action?: React.ReactNode;
    /** Custom icon override */
    icon?: React.ComponentType<{ className?: string }>;
    /** Auto-refresh interval in seconds (0 = disabled) */
    refreshInterval?: number;
    /** Widget height in pixels */
    height?: number;
    /** Color scheme */
    colorScheme?:
    | 'blue'
    | 'green'
    | 'red'
    | 'amber'
    | 'purple'
    | 'cyan'
    | 'indigo'
    | 'pink'
    | 'neutral'
    | 'primary'
    | 'accent'
    | 'success'
    | 'warning'
    | 'danger';
    /** Show widget header */
    showHeader?: boolean;
    /** Show widget footer */
    showFooter?: boolean;
    /** Allow user configuration */
    configurable?: boolean;
    /** Data source configuration */
    dataSource?: DataSourceConfig;
    /** Widget category for header icon mapping */
    category?: 'monitoring' | 'network' | 'security' | 'traffic' | 'analytics' | 'system' | 'custom';
    /** Optional time range for widget-specific queries */
    timeRange?: {
        label: string;
        value: string;
        duration: number;
    };
    /** Optional scope override */
    scope?: {
        type: 'global' | 'region' | 'building' | 'floor' | 'room' | 'device' | 'site' | 'user';
        id?: string;
        label?: string;
    };
}

export interface DataSourceConfig {
    /** Data provider type */
    provider: 'api' | 'internal' | 'zabbix' | 'prometheus' | 'radius' | 'grafana' | 'rust' | 'postgres';
    /** Provider-specific parameters */
    params?: Record<string, unknown>;
    /** API endpoint (for 'api' provider) */
    endpoint?: string;
}

export interface WidgetContext {
    /** Time range context */
    timeContext?: {
        /** Time range preset */
        preset?: '10s' | '5m' | '15m' | '30m' | '1h' | '3h' | '6h' | '12h' | '24h' | '7d' | '30d';
        /** Custom range */
        range?: { from: string; to: string };
        /** Display mode */
        mode?: 'REALTIME' | 'HISTORICAL' | 'CUSTOM';
        /** Timezone */
        timezone?: string;
    };
    /** Global filters */
    filters?: Record<string, unknown>;
    /** Aggregation method */
    aggregation?: 'sum' | 'avg' | 'min' | 'max' | 'count';
    /** Scope context */
    scope?: {
        type: 'global' | 'region' | 'site' | 'building' | 'floor' | 'room' | 'device' | 'user';
        id?: string;
    };
    /** Refresh interval override */
    refreshInterval?: number;
}

export interface WidgetInteraction {
    /** Interaction type */
    type: 'DRILL_DOWN' | 'OPEN_MODAL' | 'NAVIGATE' | 'FILTER' | 'EXPORT';
    /** Interaction payload */
    payload?: Record<string, unknown>;
    /** Human-readable label */
    label?: string;
}

export interface WidgetDefinition {
    /** Unique widget type ID */
    id: string;
    /** Display name */
    name: string;
    /** Description */
    description: string;
    /** Icon component */
    icon: React.ComponentType<{ className?: string }>;
    /** Category for organization */
    category: 'monitoring' | 'network' | 'security' | 'traffic' | 'analytics' | 'system' | 'custom';
    /** Visual type */
    type: 'kpi' | 'chart' | 'list' | 'table' | 'map' | 'embed';
    /** Default configuration */
    defaultConfig: WidgetConfig;
    /** Widget component */
    component: React.ComponentType<BaseWidgetProps>;
    /** Minimum dimensions (grid units) */
    minSize?: { w: number; h: number };
    /** Maximum dimensions (grid units) */
    maxSize?: { w: number; h: number };
}

export interface User {
    id: number;
    username: string;
    role: string;
    permissions: string[];
}
