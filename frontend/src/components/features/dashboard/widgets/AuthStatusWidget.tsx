"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer
} from "recharts";
import { apiFetch } from "@/utils/api";
import type { EnterpriseWidgetProps, OperationalState } from "@/types/widget-enterprise";
import { EnterpriseWidgetWrapper } from "@/components/dashboard/core/EnterpriseWidgetWrapper";
import { useTheme } from "next-themes";
import { format } from "date-fns";

// [ENTERPRISE] Real Data Integration
// Removed mock logic

interface AuthStatsResponse {
    time: string;
    success: number;
    failed: number;
    total: number;
}

interface AuthDataPoint extends AuthStatsResponse {
    displayTime: string;
}

export default function AuthStatusWidget({ definition, context, onInteraction }: EnterpriseWidgetProps) {
    const { theme } = useTheme();
    const [data, setData] = useState<AuthDataPoint[]>([]);
    const [state, setState] = useState<OperationalState>('LOADING');

    const [prevContext, setPrevContext] = useState({ preset: context.timeContext.preset, scope: context.scope.type });

    if (prevContext.preset !== context.timeContext.preset || prevContext.scope !== context.scope.type) {
        setPrevContext({ preset: context.timeContext.preset, scope: context.scope.type });
        setState('LOADING');
    }

    useEffect(() => {
        let mounted = true;
        const fetchData = async () => {
            try {
                // API may return { data: [...] } or array directly
                const res = await apiFetch<AuthStatsResponse[] | { data: AuthStatsResponse[] }>('/dashboard/data/auth-stats');
                if (mounted) {
                    // Handle both wrapped and unwrapped responses
                    const rawData = Array.isArray(res) ? res : (res?.data ?? []);
                    const formatted = rawData.map(d => ({
                        ...d,
                        displayTime: format(new Date(d.time), "HH:mm")
                    }));
                    setData(formatted);
                    setState(formatted.length > 0 ? 'IDLE' : 'EMPTY');
                }
            } catch (e) {
                console.error(e);
                if (mounted) setState('ERROR');
            }
        };
        fetchData();
        return () => { mounted = false; };
    }, [context.timeContext.preset, context.scope.type]);

    const stats = useMemo(() => {
        if (!data.length) return { successRate: 0, total: 0 };
        const last = data[data.length - 1];
        const rate = (last.success / last.total) * 100;
        return { successRate: rate, total: last.total };
    }, [data]);

    const handleClick = () => {
        if (onInteraction) {
            onInteraction({
                type: 'NAVIGATE',
                payload: { route: '/radius/logs', filter: { scope: context.scope.type, id: context.scope.id } },
                label: 'View Auth Logs'
            });
        }
    };

    const isDark = theme === 'dark';

    return (
        <EnterpriseWidgetWrapper
            state={state}
            title={definition.title || "Auth Status"}
            lastUpdated={new Date()}
            className="h-full w-full"
            headerAction={
                <div className="flex items-center gap-2 text-xs">
                    <span className="text-emerald-500 font-medium">{stats.successRate.toFixed(1)}% Success</span>
                </div>
            }
        >
            <div className="h-full w-full flex flex-col pt-2" onClick={handleClick}>
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>{/* Optimized margins */}
                        <defs>
                            <linearGradient id="colorSuccess" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="var(--color-success)" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="var(--color-success)" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="colorFailed" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="var(--color-danger)" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="var(--color-danger)" stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#333" : "#eee"} vertical={false} />
                        <XAxis
                            dataKey="displayTime"
                            stroke={isDark ? "#666" : "#999"}
                            tick={{ fontSize: 10 }}
                            tickLine={false}
                            axisLine={false}
                        />
                        <YAxis
                            stroke={isDark ? "#666" : "#999"}
                            tick={{ fontSize: 10 }}
                            tickLine={false}
                            axisLine={false}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: isDark ? 'rgba(23, 23, 23, 0.9)' : 'rgba(255, 255, 255, 0.9)',
                                border: '1px solid rgba(128, 128, 128, 0.2)',
                                borderRadius: '8px',
                                fontSize: '12px'
                            }}
                        />
                        <Area
                            type="monotone"
                            dataKey="success"
                            stroke="var(--color-success)"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#colorSuccess)"
                            name="Success"
                        />
                        <Area
                            type="monotone"
                            dataKey="failed"
                            stroke="var(--color-danger)"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#colorFailed)"
                            name="Failed"
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </EnterpriseWidgetWrapper>
    );
}

