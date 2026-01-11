"use client";

import { useEffect, useState } from "react";
import type { EnterpriseWidgetProps, OperationalState } from "@/types/widget-enterprise";
import { EnterpriseWidgetWrapper } from "@/components/dashboard/core/EnterpriseWidgetWrapper";
import * as LucideIcons from "lucide-react";
import { Activity, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface KPIData {
    value: number | string;
    trend: number;
    unit?: string;
}

export default function KPIWidget({ definition, context, onInteraction }: EnterpriseWidgetProps) {
    const { title, visual_config } = definition;
    const [state, setState] = useState<OperationalState>('LOADING');
    const [data, setData] = useState<KPIData | null>(null);
    const [lastUpdated, setLastUpdated] = useState<Date | undefined>(undefined);

    const [prevContext, setPrevContext] = useState({ scope: context.scope.type, time: context.timeContext.preset });

    // Reset state when context changes
    if (prevContext.scope !== context.scope.type || prevContext.time !== context.timeContext.preset) {
        setPrevContext({ scope: context.scope.type, time: context.timeContext.preset });
        setState('LOADING');
        setData(null); // Clear data to show skeleton
    }

    // Real Data Fetching via Executive Summary
    useEffect(() => {
        let mounted = true;

        async function fetchKPIData() {
            try {
                const { dashboardApi } = await import("@/services/dashboardApi");
                const summary = await dashboardApi.getExecutiveSummary();

                if (!mounted) return;

                // Map data based on known titles or fallback
                let val: number | string = "--";
                let unit = "";

                // Heuristic mapping incase this generic widget is used
                // In production, definition.metricId would be better.
                if (title.toLowerCase().includes("host")) {
                    val = summary.infrastructure.online_hosts;
                    unit = "Hosts";
                } else if (title.toLowerCase().includes("security") || title.toLowerCase().includes("compliance")) {
                    val = summary.security.compliance_score;
                    unit = "%";
                } else if (title.toLowerCase().includes("traffic")) {
                    val = summary.traffic.avg_throughput;
                    unit = "";
                } else {
                    val = 0;
                    unit = "N/A";
                }

                setData({
                    value: val,
                    trend: 0, // Summary doesn't provide granular trend % yet
                    unit: unit
                });
                setLastUpdated(new Date());
                setState('IDLE');
            } catch (error) {
                console.error("KPI Fetch Error", error);
                if (mounted) setState('ERROR');
            }
        }

        fetchKPIData();
        const interval = setInterval(fetchKPIData, 60000);

        return () => {
            mounted = false;
            clearInterval(interval);
        };
    }, [context, title]);

    // Icon Resolution
    type IconComponent = React.ComponentType<{ className?: string }>;
    const IconMap = LucideIcons as unknown as Record<string, IconComponent>;
    const Icon = (visual_config.icon && IconMap[visual_config.icon])
        ? IconMap[visual_config.icon]
        : Activity;

    return (
        <EnterpriseWidgetWrapper
            state={state}
            title={title}
            lastUpdated={lastUpdated}
            onRetry={() => setState('LOADING')}
            className={`cursor-pointer hover:border-primary/40 ${visual_config.color_scheme === 'accent' ? 'border-accent/20' : ''}`}
        >
            <div
                className="flex flex-col h-full justify-between"
                onClick={() => onInteraction && state === 'IDLE' && onInteraction({
                    type: 'DRILL_DOWN',
                    payload: { targetId: 'detail_view_1' },
                    label: `Explore ${title}`
                })}
            >

                {/* Main Value Area */}
                <div className="flex items-start justify-between mt-2">
                    <div className="space-y-1">
                        {state === 'LOADING' ? (
                            <Skeleton className="h-9 w-24 bg-white/10" />
                        ) : (
                            <div className="text-3xl font-bold tracking-tight text-foreground tabular-nums">
                                {data?.value ?? "--"}
                                {data?.unit && <span className="text-xs text-muted-foreground ml-1 font-normal">{data.unit}</span>}
                            </div>
                        )}

                        <p className="text-xs text-muted-foreground capitalize">
                            {context.scope.label || context.scope.type} Scope
                        </p>
                    </div>

                    <div className={`p-2 rounded-lg bg-${visual_config.color_scheme || 'primary'}/10 text-${visual_config.color_scheme || 'primary'} transition-colors duration-300`}>
                        <Icon className="w-5 h-5" />
                    </div>
                </div>

                {/* Footer / Trend */}
                <div className="mt-4 flex items-center gap-2">
                    {state === 'LOADING' ? (
                        <Skeleton className="h-5 w-32 bg-white/10" />
                    ) : (
                        <>
                            {data?.trend !== undefined && (
                                <div className={`flex items-center text-xs font-medium px-1.5 py-0.5 rounded-md ${data.trend > 0 ? 'text-emerald-500 bg-emerald-500/10' :
                                    data.trend < 0 ? 'text-rose-500 bg-rose-500/10' : 'text-muted-foreground'
                                    }`}>
                                    {data.trend > 0 ? <TrendingUp className="w-3 h-3 mr-1" /> :
                                        data.trend < 0 ? <TrendingDown className="w-3 h-3 mr-1" /> :
                                            <Minus className="w-3 h-3 mr-1" />}
                                    {Math.abs(data.trend)}%
                                </div>
                            )}
                            <span className="text-[10px] text-muted-foreground">vs last {context.timeContext?.preset || '24h'}</span>
                        </>
                    )}
                </div>
            </div>
        </EnterpriseWidgetWrapper>
    );
}
