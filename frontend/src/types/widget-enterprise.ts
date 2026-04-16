import type { WidgetDefinition, WidgetConfig } from './widget';

/**
 * [ENTERPRISE] Standardized Data Semantics
 * Ensures every widget clearly defines WHAT it is showing.
 */
export interface DataSemanticProps {
    // Time Window (Enterprise Contract)
    timeContext: {
        mode: 'REALTIME' | 'HISTORICAL';
        range: {
            from: string; // ISO 8601
            to: string;   // ISO 8601
        };
        preset?: '5m' | '15m' | '1h' | '6h' | '24h' | '7d' | '30d' | 'this_month';
        timezone: string;
    };

    // Aggregation Logic
    aggregation: 'avg' | 'max' | 'min' | 'p95' | 'count' | 'sum';

    // Scope Context
    scope: {
        type: 'global' | 'site' | 'building' | 'floor' | 'device' | 'user';
        id?: string;
        label?: string; // e.g., "Building A"
    };

    // Quality of Service
    refreshInterval?: number; // 0 = realtime, >0 = poll seconds
}

/**
 * [ENTERPRISE] Operational State Machine
 * Defines exactly how a widget is behaving right now.
 */
export type OperationalState =
    | 'IDLE'        // Normal operation, data is fresh
    | 'LOADING'     // Initial fetch or hard refresh
    | 'STALE'       // Data is old (network lag), but visible
    | 'DEGRADED'    // API partial success (e.g., 1 of 3 endpoints failed)
    | 'ERROR'       // Hard failure
    | 'EMPTY';      // Success 200 OK, but no data points

/**
 * [ENTERPRISE] Interaction Model
 * Defines what happens when a user clicks something.
 */
export type InteractionType =
    | 'NAVIGATE'    // Go to another route
    | 'DRILL_DOWN'  // Update filtering context (depth +1)
    | 'OPEN_MODAL'  // Show details pop-over
    | 'EXECUTE';    // Run a command (write action)

export interface WidgetInteraction {
    type: InteractionType;
    payload: Record<string, unknown>;
    label?: string;
}

/**
 * [ENTERPRISE] Customization Config
 * User overrides for widget appearance and behavior.
 */
export interface CustomizationConfig {
    icon?: string; // Icon name override (e.g., "Shield", "Wifi")
    title?: string; // Title override
    visualMode?: 'compact' | 'normal' | 'detailed';
    metricOverride?: string; // e.g., show 'upload' instead of 'total'
    colorTheme?: 'default' | 'success' | 'warning' | 'danger';
}

/**
 * Base Props for ALL Enterprise Widgets
 */
export interface EnterpriseWidgetProps {
    config: WidgetConfig;
    definition?: WidgetDefinition;
    context?: DataSemanticProps;
    customization?: CustomizationConfig;
    onInteraction?: (action: WidgetInteraction) => void;
    className?: string;
    chromeless?: boolean;
}

// Re-export for convenience
export type { WidgetDefinition };
export type WidgetContext = DataSemanticProps;
export type WidgetInteractionHandler = (action: WidgetInteraction) => void;

