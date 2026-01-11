"use client";

import React, { Suspense } from "react";
import type { WidgetDefinition, DashboardLayoutItem } from "@/types/widget";
import { Loader2 } from "lucide-react";

// Placeholder components (Real implementations will come next)
const KPIWidget = React.lazy(() => import("@/components/widgets/KPIWidget"));
const ChartWidget = React.lazy(() => import("@/components/widgets/ChartWidget"));
const ListWidget = React.lazy(() => import("@/components/widgets/ListWidget"));

// Fallback for unknown types
const UnknownWidget = ({ type }: { type: string }) => (
    <div className="flex items-center justify-center h-full bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 text-xs">
        Unknown Widget: {type}
    </div>
);

interface WidgetRendererProps {
    definition: WidgetDefinition;
    instance: DashboardLayoutItem;
}

function WidgetRendererContent({ definition, instance }: WidgetRendererProps) {
    const { type } = definition;

    // Default context until propagated from Dashboard
    const defaultContext: {
        timeContext: { mode: string; range: { from: string; to: string }; preset: string; timezone: string };
        aggregation: string;
        scope: { type: string };
        refreshInterval: number;
    } = {
        timeContext: { mode: 'REALTIME', range: { from: 'now-1h', to: 'now' }, preset: '1h', timezone: 'UTC' },
        aggregation: 'avg',
        scope: { type: 'global' },
        refreshInterval: 60
    };

    return (
        <Suspense fallback={
            <div className="flex items-center justify-center h-full bg-white/5 rounded-xl">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
        }>
            {type === 'kpi' && <KPIWidget definition={definition} context={defaultContext as Parameters<typeof KPIWidget>[0]['context']} />}
            {type === 'chart' && <ChartWidget definition={definition} instance={instance} />}
            {type === 'list' && <ListWidget definition={definition} instance={instance} />}
            {!['kpi', 'chart', 'list'].includes(type) && <UnknownWidget type={type} />}
        </Suspense>
    );
}

export default React.memo(WidgetRendererContent);
