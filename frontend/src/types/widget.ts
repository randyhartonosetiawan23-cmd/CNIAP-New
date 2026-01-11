

export type WidgetType = 'kpi' | 'chart' | 'topology' | 'list' | 'heatmap' | 'action' | 'placeholder';

export type DataSourceType = 'internal_db' | 'zabbix' | 'prometheus' | 'static' | 'derived';

export interface VisualConfig {
    color_scheme?: string;
    icon?: string;
    show_trend?: boolean;
    show_sparkline?: boolean;
    grid_w: number;
    grid_h: number;
}

export interface DataSourceConfig {
    type: DataSourceType;
    target: string;
    params?: Record<string, unknown>;
    refresh_interval_sec?: number;
}

export interface TransformRule {
    output_key: string;
    expression: string;
}

export interface WidgetAction {
    trigger: 'on_click' | 'on_hover' | 'on_context_menu';
    action_type: 'navigate' | 'open_external' | 'api_call' | 'emit_event';
    target: string;
    label?: string;
    params?: Record<string, unknown>;
}

export interface WidgetDefinition {
    id: string;
    title: string;
    description?: string;
    type: WidgetType;
    visual_config: VisualConfig;
    data_source: DataSourceConfig;

    // [ENTERPRISE]
    transform_rules?: TransformRule[];
    actions?: WidgetAction[];
}

export interface DashboardLayoutItem {
    i: string; // react-grid-layout expects 'i'
    x: number;
    y: number;
    w: number;
    h: number;
    widget_id: string; // Reference to definition
    title_override?: string;
    params_override?: Record<string, unknown>;
}
