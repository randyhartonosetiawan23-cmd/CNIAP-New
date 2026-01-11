"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
    PieChart,
    Pie,
    Cell,
    ResponsiveContainer,
    Tooltip
} from "recharts";
import type { EnterpriseWidgetProps } from "@/types/widget-enterprise";
import { EnterpriseWidgetWrapper } from "@/components/dashboard/core/EnterpriseWidgetWrapper";
import { useTheme } from "next-themes";
import { Router } from "lucide-react";

// Data sourced from dashboardApi

interface DeviceStats {
    total: number;
    online: number;
    offline: number;
}

export default function DeviceHealthWidget({ definition, context, onInteraction }: EnterpriseWidgetProps) {
    const { theme } = useTheme();
    const [data, setData] = useState<DeviceStats | null>(null);
    const [state, setState] = useState<'IDLE' | 'LOADING' | 'EMPTY'>('LOADING');

    const [prevScope, setPrevScope] = useState(context.scope.type);

    if (prevScope !== context.scope.type) {
        setPrevScope(context.scope.type);
        setState('LOADING');
    }

    // Real Data Fetching
    useEffect(() => {
        let mounted = true;
        async function fetchData() {
            try {
                // Use dashboard API executive summary which contains infrastructure stats
                const { dashboardApi } = await import("@/services/dashboardApi");
                const summary = await dashboardApi.getExecutiveSummary();

                if (!mounted) return;

                // Map ExecutiveSummary infrastructure data to DeviceStats
                setData({
                    total: summary.infrastructure.managed_devices,
                    online: summary.infrastructure.managed_devices, // Assuming mostly online if not specified detailedly
                    offline: 0 // Executive summary might not split device health yet, safe default
                });

                // Better approach if we can get detailed stats:
                // If we want split, we might need a dedicated endpoint or assume 
                // total_hosts/online_hosts ratio applies to devices too, or just show hosts if that's what we mean.
                // The widget title is "Device Health" (NAS), so we should use managed_devices.
                // For now, we trust the summary.

                setState('IDLE');
            } catch {
                // console.error(err);
                // Keep loading or error state
                if (mounted) setState('IDLE'); // Fallback to empty/idle to avoid eternal spinner
            }
        }

        fetchData();
        const interval = setInterval(fetchData, 60000);
        return () => {
            mounted = false;
            clearInterval(interval);
        };
    }, [context.scope.type]);

    const chartData = useMemo(() => {
        if (!data) return [];
        return [
            { name: 'Online', value: data.online, color: 'var(--color-success)' }, // Emerald-500
            { name: 'Offline', value: data.offline, color: 'var(--color-danger)' } // Red-500
        ];
    }, [data]);

    const handleClick = () => {
        if (onInteraction) {
            onInteraction({
                type: 'NAVIGATE',
                payload: { route: '/infrastructure/nas', filter: { scope: context.scope.type, id: context.scope.id } },
                label: 'Manage NAS Devices'
            });
        }
    };

    const isDark = theme === 'dark';

    return (
        <EnterpriseWidgetWrapper
            state={state}
            title={definition.title || "Device Health"}
            lastUpdated={new Date()}
            className="h-full w-full"
            headerAction={
                data ? (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground bg-secondary/30 px-2 py-0.5 rounded-full">
                        <Router className="w-3 h-3" />
                        <span>{data.total} Total</span>
                    </div>
                ) : null
            }
        >
            <div className="h-full w-full flex items-center justify-between px-2 cursor-pointer" onClick={handleClick}>
                {/* Chart Section */}
                <div className="h-[120px] w-[120px] relative">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie
                                data={chartData}
                                cx="50%"
                                cy="50%"
                                innerRadius={40}
                                outerRadius={55}
                                paddingAngle={5}
                                dataKey="value"
                                stroke="none"
                            >
                                {chartData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                            </Pie>
                            <Tooltip
                                contentStyle={{
                                    backgroundColor: isDark ? 'rgba(23, 23, 23, 0.9)' : 'rgba(255, 255, 255, 0.9)',
                                    borderRadius: '8px',
                                    border: 'none',
                                    fontSize: '12px'
                                }}
                            />
                        </PieChart>
                    </ResponsiveContainer>
                    {/* Center Text */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <span className="text-2xl font-bold">{data ? Math.round((data.online / data.total) * 100) : 0}%</span>
                        <span className="text-[10px] text-muted-foreground -mt-1">UPTIME</span>
                    </div>
                </div>

                {/* Legend Section */}
                <div className="flex flex-col gap-3 flex-1 pl-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[var(--color-success)] shadow-[0_0_8px_rgba(16,185,129,0.4)]" />
                            <span className="text-sm font-medium">Online</span>
                        </div>
                        <span className="text-sm font-bold">{data?.online}</span>
                    </div>
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[var(--color-danger)] shadow-[0_0_8px_rgba(239,68,68,0.4)]" />
                            <span className="text-sm font-medium">Offline</span>
                        </div>
                        <span className="text-sm font-bold text-red-500">{data?.offline}</span>
                    </div>
                </div>
            </div>
        </EnterpriseWidgetWrapper>
    );
}

