"use client";

import React, { useMemo } from "react";
import { Cpu, Server } from "lucide-react";
import { useWidgetData } from "@/hooks/useWidgetData";
import { apiFetch } from "@/lib/api-client";
import { EnhancedKPICard } from "@/components/widgets/enhanced/EnhancedKPICard";
import type { KPIMetric } from "@/components/widgets/enhanced/EnhancedKPICard";
import { ConfigurableWidget } from "@/components/widgets/config/ConfigurableWidget";
import type { BaseWidgetProps } from "@/types/widget-base";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";

interface ResourcePoint {
    time: string;
    value: number;
}

interface ResourceResponse {
    cpu: ResourcePoint[];
    memory: ResourcePoint[];
}

export function SystemResourcesWidget(props: BaseWidgetProps) {
    const { data, state, refresh } = useWidgetData<ResourceResponse>({
        fetchFn: () => apiFetch<ResourceResponse>("/dashboard/data/resource-trends"),
        refreshInterval: props.config?.refreshInterval || 10,
        queryKey: ["system-resources", props.id],
    });

    // Transform to dual KPI metrics
    const cpuMetric: KPIMetric | undefined = useMemo(() => {
        if (!data?.cpu || data.cpu.length === 0) return undefined;
        
        const latest = data.cpu[data.cpu.length - 1].value;
        const previous = data.cpu.length > 1 ? data.cpu[data.cpu.length - 2].value : latest;
        
        return {
            label: 'CPU Load',
            value: latest,
            previousValue: previous,
            unit: '%',
            icon: Cpu,
            color: latest > 90 ? 'red' : latest > 75 ? 'amber' : 'green',
            sparklineData: data.cpu.map(p => p.value),
            format: 'number',
        };
    }, [data]);

    const memoryMetric: KPIMetric | undefined = useMemo(() => {
        if (!data?.memory || data.memory.length === 0) return undefined;
        
        const latest = data.memory[data.memory.length - 1].value;
        const previous = data.memory.length > 1 ? data.memory[data.memory.length - 2].value : latest;
        
        return {
            label: 'Memory Usage',
            value: latest,
            previousValue: previous,
            unit: '%',
            icon: Server,
            color: latest > 90 ? 'red' : latest > 75 ? 'amber' : 'green',
            sparklineData: data.memory.map(p => p.value),
            format: 'number',
        };
    }, [data]);

    const resolveColorScheme = (scheme?: string): KPIMetric['color'] | undefined => {
        const allowed: KPIMetric['color'][] = ['blue', 'green', 'red', 'amber', 'purple', 'cyan'];
        return allowed.includes(scheme as KPIMetric['color']) ? (scheme as KPIMetric['color']) : undefined;
    };

    return (
        <ConfigurableWidget
            id={props.id}
            widgetId={props.id}
            widgetType="kpi"
            title={props.config?.title || "System Resources"}
            state={state}
            onRefresh={refresh}
            defaultConfig={{
                timeRange: { label: 'Last 10 seconds', value: '10s', duration: 10 },
                refreshInterval: 10,
                colorScheme: 'green',
            }}
        >
            {(config) => (
                <div className="grid grid-cols-1 gap-3 h-full">
                    {cpuMetric && (
                        <EnhancedKPICard
                            metric={{
                                ...cpuMetric,
                                color: resolveColorScheme(config.colorScheme) || cpuMetric.color,
                            }}
                            variant="compact"
                            showSparkline
                            showTrend
                        />
                    )}
                    {memoryMetric && (
                        <EnhancedKPICard
                            metric={{
                                ...memoryMetric,
                                color: resolveColorScheme(config.colorScheme) || memoryMetric.color,
                            }}
                            variant="compact"
                            showSparkline
                            showTrend
                        />
                    )}
                    {!cpuMetric && !memoryMetric && (
                        <WidgetStates.Empty
                            title="No resource data"
                            message="CPU and memory metrics are not available for this scope."
                            help="Verify agents are reporting and the time range is valid."
                            tips={["Check node exporter status.", "Confirm data source connectivity."]}
                        />
                    )}
                </div>
            )}
        </ConfigurableWidget>
    );
}

export default SystemResourcesWidget;
