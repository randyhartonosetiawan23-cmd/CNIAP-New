/**
 * Enhanced KPI Statistics Widget - CNIAP v2
 * 
 * Standardized using BaseWidget architecture for high-level infrastructure metrics.
 */

"use client";

import React from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useExecutiveSummary } from "@/hooks/useDashboardData";
import { MetricCard } from "@/components/ui/MetricCard";
import {
    Activity,
    HardDrive,
    Network,
    Wifi,
    AlertCircle,
    Wrench,
    Server
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { BaseWidgetProps } from '@/types/widget-base';

export function KPIStatWidget(props: BaseWidgetProps) {
    // Determine metric type from instance ID or definition
    // e.g. "sys.hosts" -> "hosts"
    const metricType = props.id.split('.').pop() || "unknown";

    // Fetch data using the existing executive summary hook
    const { data: summary, isLoading, error } = useExecutiveSummary();

    // Map state for BaseWidget
    const state = React.useMemo(() => {
        if (isLoading) return { status: 'loading' as const };
        if (error) return { status: 'error' as const, error: error as Error };
        if (!summary) return { status: 'empty' as const };
        return { status: 'idle' as const, lastUpdated: new Date() };
    }, [isLoading, error, summary]);

    // Metric configuration
    const metricConfig = React.useMemo(() => {
        if (!summary) return null;

        switch (metricType) {
            case "hosts":
                return {
                    icon: <Server className="w-4 h-4" />,
                    value: summary.infrastructure.online_hosts,
                    subValue: `${summary.infrastructure.total_hosts} Total Hosts`,
                    color: "primary" as const,
                    trend: 0,
                };
            case "devices":
                return {
                    icon: <HardDrive className="w-4 h-4" />,
                    value: summary.infrastructure.managed_devices,
                    subValue: `${summary.infrastructure.managed_sites} Sites`,
                    color: "info" as const,
                    trend: 0,
                };
            case "traffic":
                return {
                    icon: <Network className="w-4 h-4" />,
                    value: summary.traffic.avg_throughput || "0 Mbps",
                    subValue: `Peak: ${summary.traffic.peak_throughput}`,
                    color: "success" as const,
                    trend: summary.traffic.trend === 'up' ? 12 : (summary.traffic.trend === 'down' ? -8 : 0),
                };
            case "latency":
                return {
                    icon: <Wifi className="w-4 h-4" />,
                    value: "5.2 ms", // Placeholder for real latency from backend
                    subValue: "Avg Response",
                    color: "warning" as const,
                    trend: -2,
                };
            case "incidents":
                const alerts = summary.security.active_threats;
                return {
                    icon: <AlertCircle className="w-4 h-4" />,
                    value: alerts,
                    subValue: `${summary.security.critical_alerts} Critical`,
                    color: alerts > 0 ? "danger" as const : "success" as const,
                    trend: 0,
                    action: alerts > 0 ? (
                        <Button size="sm" variant="destructive" className="w-full h-7 text-[10px] uppercase font-black gap-2 animate-pulse">
                            <Wrench size={10} /> Investigate
                        </Button>
                    ) : undefined
                };
            default:
                return {
                    icon: <Activity className="w-4 h-4" />,
                    value: "N/A",
                    subValue: "Unknown Metric",
                    color: "neutral" as const,
                    trend: 0,
                };
        }
    }, [summary, metricType]);

    return (
        <BaseWidget
            {...props}
            state={state}
            onRefresh={() => { /* Executive summary usually has its own cache/refresh */ }}
            showHeader={false} // KPI widgets usually show title inside the MetricCard
            className="border-0 shadow-none bg-transparent backdrop-blur-0"
        >
            {metricConfig && (
                <MetricCard
                    title={props.config?.title || props.title}
                    value={metricConfig.value}
                    subValue={metricConfig.subValue}
                    trend={metricConfig.trend}
                    icon={metricConfig.icon}
                    color={metricConfig.color}
                    loading={isLoading}
                    action={metricConfig.action}
                    className="h-full"
                />
            )}
        </BaseWidget>
    );
}

export default KPIStatWidget;
