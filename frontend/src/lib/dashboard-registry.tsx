import type React from 'react';
import { MetricCard } from '@/components/widgets/MetricCard';
import { SmartGraph } from '@/components/widgets/SmartGraph';
import { ActionCenter } from '@/components/widgets/ActionCenter';
import { InfrastructureList } from '@/components/widgets/InfrastructureList';
import { Users, Activity, ShieldCheck, Wifi } from 'lucide-react';

// 1. Registry Types
export type WidgetType = 'metric' | 'graph' | 'action-center' | 'infrastructure-list';

export interface WidgetCommonProps {
    id: string;
    title?: string;
    className?: string;
}

export interface WidgetDefinition {
    type: WidgetType;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component: React.ComponentType<any>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    defaultProps?: Record<string, any>;
}

// 2. Icon Mapper (for JSON serialization compatibility)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const IconRegistry: Record<string, React.ComponentType<any>> = {
    'users': Users,
    'activity': Activity,
    'shield': ShieldCheck,
    'wifi': Wifi,
};

// 3. Widget Registry
export const widgetRegistry: Record<WidgetType, WidgetDefinition> = {
    'metric': {
        type: 'metric',
        component: MetricCard
    },
    'graph': {
        type: 'graph',
        component: SmartGraph
    },
    'action-center': {
        type: 'action-center',
        component: ActionCenter
    },
    'infrastructure-list': {
        type: 'infrastructure-list',
        component: InfrastructureList
    }
};

// 4. Layout Definition Types
export interface DashboardWidgetConfig {
    id: string;
    type: WidgetType;
    gridSpan?: {
        col?: number; // 1 to 12
        row?: number;
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    props?: Record<string, any>;
    // Data binding keys
    dataKey?: string;
}

export interface DashboardLayout {
    id: string;
    name: string;
    sections: {
        id: string;
        title?: string;
        widgets: DashboardWidgetConfig[];
    }[];
}
