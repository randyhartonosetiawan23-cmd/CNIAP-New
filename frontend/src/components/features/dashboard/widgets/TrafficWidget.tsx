"use client";

import React from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { apiFetch } from "@/utils/api";
import type { EnterpriseWidgetProps, OperationalState } from "@/types/widget-enterprise";
import { EnterpriseWidgetWrapper } from "@/components/dashboard/core/EnterpriseWidgetWrapper";

const TrafficWidget = ({ definition, context, onInteraction }: EnterpriseWidgetProps) => {
    const { title } = definition;
    const [state, setState] = React.useState<OperationalState>('LOADING');
    const [data, setData] = React.useState<{ time: string; in: number; out: number }[]>([]);
    const [lastUpdated, setLastUpdated] = React.useState<Date | undefined>(undefined);

    const fetchData = React.useCallback(async () => {
        try {
            // [ENTERPRISE] Respect context.timeRange if provided, default to 24h
            const hoursMap: Record<string, number> = { '1h': 1, '6h': 6, '24h': 24, '7d': 168 };
            const preset = context.timeContext?.preset || '24h';
            const hours = hoursMap[preset] || 24;

            setState(prev => prev === 'ERROR' ? 'LOADING' : prev); // Only reset to loading if previously errored

            // Fetch traffic data
            const res = await apiFetch<{ time: string; in: number; out: number }[]>(`/traffic/chart?hours=${hours}`);

            if (!res || res.length === 0) {
                setState('EMPTY');
            } else {
                setData(res);
                setLastUpdated(new Date());
                setState('IDLE');
            }
        } catch (err) {
            console.error("Traffic chart fetch failed", err);
            setState('ERROR');
        }
    }, [context.timeContext]);

    React.useEffect(() => {
        fetchData();
        const refreshSec = context.refreshInterval || 60;
        if (refreshSec > 0) {
            const interval = setInterval(fetchData, refreshSec * 1000);
            return () => clearInterval(interval);
        }
    }, [fetchData, context.refreshInterval]);

    const handleRetry = () => {
        setState('LOADING');
        fetchData();
    };

    const handleClick = () => {
        if (onInteraction && state === 'IDLE') {
            onInteraction({
                type: 'NAVIGATE',
                payload: { route: '/traffic' },
                label: 'View Traffic Details'
            });
        }
    };

    return (
        <EnterpriseWidgetWrapper
            state={state}
            title={title}
            lastUpdated={lastUpdated}
            onRetry={handleRetry}
            className="cursor-pointer hover:border-primary/40"
        >
            <div className="flex flex-col h-full" onClick={handleClick}>
                {/* Legend Header */}
                <div className="flex items-center justify-end gap-3 mb-2 px-1">
                    <span className="flex items-center text-[10px] text-muted-foreground">
                        <span className="w-2 h-2 rounded-full bg-primary mr-1.5" /> Inbound
                    </span>
                    <span className="flex items-center text-[10px] text-muted-foreground">
                        <span className="w-2 h-2 rounded-full bg-accent mr-1.5" /> Outbound
                    </span>
                </div>

                <div className="flex-1 w-full min-h-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                            <defs>
                                <linearGradient id="colorIn" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                                </linearGradient>
                                <linearGradient id="colorOut" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="var(--color-accent)" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" opacity={0.2} />
                            <XAxis
                                dataKey="time"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: 'var(--color-text-secondary)', fontSize: 9 }}
                                dy={10}
                                minTickGap={30}
                            />
                            <YAxis
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: 'var(--color-text-secondary)', fontSize: 9 }}
                            />
                            <Tooltip
                                contentStyle={{
                                    backgroundColor: 'var(--color-surface)',
                                    borderColor: 'var(--color-border)',
                                    borderRadius: '8px',
                                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                                    color: 'var(--color-text-primary)',
                                    fontSize: '11px'
                                }}
                                itemStyle={{ color: 'var(--color-text-primary)' }}
                                labelStyle={{ color: 'var(--color-text-secondary)' }}
                            />
                            <Area
                                type="monotone"
                                dataKey="in"
                                stroke="var(--color-primary)"
                                strokeWidth={2}
                                fillOpacity={1}
                                fill="url(#colorIn)"
                            />
                            <Area
                                type="monotone"
                                dataKey="out"
                                stroke="var(--color-accent)"
                                strokeWidth={2}
                                fillOpacity={1}
                                fill="url(#colorOut)"
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </div>
        </EnterpriseWidgetWrapper>
    );
};

export default TrafficWidget;
