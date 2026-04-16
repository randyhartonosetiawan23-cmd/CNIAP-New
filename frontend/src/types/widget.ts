import type { LucideIcon } from "lucide-react";
import type React from "react";

// 1. SCOPE DEFINITIONS
export type WidgetScopeType = "global" | "region" | "building" | "floor" | "room" | "device";

export interface WidgetScope {
    type: WidgetScopeType;
    id: string; // e.g., "building-a", "floor-1"
    label?: string; // e.g., "Gedung A"
}

// 2. CONFIGURATION
export interface WidgetConfig {
    title?: string;
    refreshInterval?: number; // in seconds
    scope?: WidgetScope; // Local scope override
    [key: string]: unknown; // Widget-specific config (e.g., limit: 10, metric: "cpu")
}

// 3. REGISTRY DEFINITION (The "Class")
export interface WidgetDefinition {
    id: string; // Unique ID (e.g., "system-cpu-chart")
    name: string; // Display Name (e.g., "CPU Usage")
    description: string;
    icon: LucideIcon;
    defaultConfig: WidgetConfig;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component: React.ComponentType<any>;
    category: "monitoring" | "network" | "security" | "system" | "utility" | "traffic" | "analytics";
    type: "kpi" | "chart" | "list" | "custom" | "embed" | "map";
}

// 4. INSTANCE DEFINITION (The "Object" in the grid)
export interface WidgetInstance {
    id: string; // UUID for this specific placement
    definitionId: string; // Reference to WidgetDefinition.id
    config: WidgetConfig; // Merged config (Default + Custom)
    layout: {
        x: number;
        y: number;
        w: number;
        h: number;
    };
}

// 5. DASHBOARD DEFINITION
export interface Dashboard {
    id: string;
    name: string;
    description?: string;
    layout: WidgetInstance[];
    scope?: WidgetScope;
    isLocked?: boolean;
    createdAt?: string;
    updatedAt?: string;
    color?: string; // Dashboard tab color
    tags?: string[]; // Dashboard tags
}

export interface WidgetAction {
    type?: string; // Legacy
    action_type?: string; // New standard
    target?: string;
    params?: Record<string, unknown>;
    payload?: Record<string, unknown> | string | number | boolean | null;
    label?: string;
}

export type DashboardLayoutItem = WidgetInstance;
