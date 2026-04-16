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
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/ChartContainer";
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

interface TooltipEntry {
    dataKey: string;
    color: string;
    name: string;
    value: number;
}

const ResourceTooltip = (props: { active?: boolean; payload?: TooltipEntry[]; label?: string }) => {
    const { active, payload, label } = props;
    if (!active || !payload || payload.length === 0) return null;

    return (
        <div className="rounded-lg border border-border/40 bg-background/90 px-3 py-2 text-xs shadow-xl backdrop-blur">
            <div className="mb-1 text-[10px] font-semibold text-foreground">{label}</div>
            <div className="space-y-1">
                {payload.map((entry) => (
                    <div key={String(entry.dataKey)} className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2 text-[11px] text-foreground-muted">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                            {entry.name ?? 'Utilization'}
                        </span>
                        <span className="font-semibold text-foreground">{entry.value}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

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
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-emerald-500/5 border border-emerald-500/10">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-[9px] font-black text-emerald-500 uppercase">Live</span>
                </div>
            </div>

            <div className="flex-1 min-h-[140px]">
                <ChartContainer height={140}>
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data || []}>
                            <defs>
                                <linearGradient id={`trend-gradient-${type}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor={currentConfig.color} stopOpacity={0.2} />
                                    <stop offset="95%" stopColor={currentConfig.color} stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                            <XAxis
                                dataKey="time"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 9 }}
                                minTickGap={40}
                            />
                            <YAxis
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 9 }}
                                width={25}
                            />
                            <Tooltip content={<ResourceTooltip />} />
                            <Area
                                type="monotone"
                                dataKey="value"
                                stroke={currentConfig.color}
                                strokeWidth={2}
                                fill={`url(#trend-gradient-${type})`}
                                isAnimationActive={true}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </ChartContainer>
            </div>
        </BaseWidget>
    );
}

export default ResourceTrendWidget;
