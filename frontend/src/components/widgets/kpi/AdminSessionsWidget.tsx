/**
 * Admin Sessions Widget - CNIAP v2 (Enterprise)
 * 
 * Real-time monitoring of active infrastructure management sessions.
 * Specifically filters for 'admin' realm RADIUS sessions.
 */

"use client";

import React, { useMemo } from "react";
import { ShieldCheck } from "lucide-react";
import { useWidgetData } from "@/hooks/useWidgetData";
import { apiFetch } from "@/lib/api-client";
import { EnhancedKPICard } from "@/components/widgets/enhanced/EnhancedKPICard";
import type { KPIMetric } from "@/components/widgets/enhanced/EnhancedKPICard";
import type { BaseWidgetProps } from "@/types/widget-base";
import { ConfigurableWidget } from "@/components/widgets/config/ConfigurableWidget";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";

interface AdminSessionStats {
    total_active: number;
    peak_today: number;
    trend_percentage: number;
    history: number[];
}

export function AdminSessionsWidget(props: BaseWidgetProps) {
    const { data, state, refresh } = useWidgetData<AdminSessionStats>({
        fetchFn: () => apiFetch<AdminSessionStats>("/radius/admin/sessions/summary"),
        refreshInterval: props.config?.refreshInterval || 15,
        queryKey: ["admin-sessions-summary", props.id],
    });

    const metric: KPIMetric | undefined = useMemo(() => {
        if (!data) return undefined;
        
        return {
            label: 'Admin Sessions',
            value: data.total_active,
            previousValue: Math.round(data.total_active * (1 - data.trend_percentage / 100)),
            unit: 'active',
            icon: ShieldCheck,
            color: 'cyan',
            sparklineData: data.history || [],
            target: data.peak_today,
            subtitle: "Infrastructure Management Plane",
        };
    }, [data]);

    return (
        <ConfigurableWidget
            id={props.id}
            widgetId={props.id}
            widgetType="kpi"
            title={props.config?.title || "Active Admins"}
            state={state}
            onRefresh={refresh}
            defaultConfig={{
                refreshInterval: 15,
                colorScheme: 'cyan',
            }}
        >
            {(config) => (
                metric ? (
                    <EnhancedKPICard
                        metric={{
                            ...metric,
                            color: (config.colorScheme as KPIMetric["color"]) || "cyan",
                        }}
                        variant="detailed"
                        showSparkline
                        showTrend
                    />
                ) : (
                    <WidgetStates.Empty
                        title="No Admin sessions"
                        message="No active administrative sessions detected."
                        help="Admins must authenticate via the management virtual server (port 11812)."
                    />
                )
            )}
        </ConfigurableWidget>
    );
}

export default AdminSessionsWidget;
