/**
 * Enhanced Resource Trend Widget - CNIAP v2
 * 
 * Standardized using BaseWidget architecture for resource utilization tracking.
 */

"use client";

import React from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { Charts } from '@/components/charts/EnhancedCharts';
import type { BaseWidgetProps } from '@/types/widget-base';
import { Cpu, HardDrive } from 'lucide-react';

interface DataPoint {
    time: string;
    value: number;
}

interface ResourceResponse {
    cpu: DataPoint[];
    memory: DataPoint[];
}

export function ResourceTrendWidget(props: BaseWidgetProps) {
    const type = (props.config?.dataSource?.params?.type as "cpu" | "memory" | "disk") || "cpu";

    const { data, state, refresh } = useWidgetData<DataPoint[]>({
        fetchFn: async () => {
            if (type === 'disk') {
                // Future: Add dedicated Disk I/O endpoint if needed.
                return [];
            } else {
                const response = await apiFetch<{ data: ResourceResponse }>("/dashboard/data/resource-trends");
                const series = type === 'cpu' ? response.data.cpu : response.data.memory;
                return (series || []).map((s: DataPoint) => ({
                    time: s.time,
                    value: s.value
                }));
            }
        },
        refreshInterval: props.config?.refreshInterval || 60,
    });

    const configMap = {
        cpu: { color: "var(--color-primary)", label: "CPU Usage", unit: "%", icon: Cpu },
        memory: { color: "var(--color-success)", label: "Memory Usage", unit: "%", icon: HardDrive },
        disk: { color: "var(--color-accent)", label: "Disk I/O", unit: "MB/s", icon: HardDrive },
    };

    const currentConfig = configMap[type];
    const lastValue: number = data && data.length > 0 ? Number(data[data.length - 1].value) : 0;
    const Icon = currentConfig.icon;

    const xAxisLabels = (data || []).map(d => d.time);
    const lineSeries = [
        {
            name: currentConfig.label,
            data: (data || []).map(d => d.value),
            color: currentConfig.color,
            areaStyle: true,
            smooth: true,
        }
    ];

    return (
        <BaseWidget
            {...props}
            title={props.config?.title || currentConfig.label}
            state={state}
            onRefresh={refresh}
            contentClassName="p-4 flex flex-col"
        >
            <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-surface-highlight flex items-center justify-center text-slate-400">
                        <Icon className="w-4 h-4" />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-tighter">Current Utilization</p>
                        <div className="flex items-baseline gap-1 leading-none">
                            <span className="text-xl font-black text-white">{lastValue}</span>
                            <span className="text-[10px] font-bold text-slate-500">{currentConfig.unit}</span>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-[rgba(16,185,129,0.05)] border border-[rgba(16,185,129,0.1)]">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-[9px] font-black text-emerald-500 uppercase">Live</span>
                </div>
            </div>

            <div className="flex-1 min-h-[140px] w-full">
                <Charts.Line
                    xAxis={xAxisLabels}
                    data={lineSeries}
                    height={140}
                    showGrid={true}
                    showLegend={false}
                    valueFormatter={(val: number) => `${val}${currentConfig.unit}`}
                />
            </div>
        </BaseWidget>
    );
}

export default ResourceTrendWidget;
