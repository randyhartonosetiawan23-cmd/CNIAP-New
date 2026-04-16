/**
 * Bandwidth Gauge Widget - CNIAP v2 (Enhanced)
 *
 * Beautiful bandwidth utilization with EnhancedKPICard
 * featuring gauge visualization and traffic breakdown.
 */

"use client";

import React, { useMemo } from "react";
import { Gauge } from "lucide-react"; // Changed from Activity to Gauge for better visual representation
import { useWidgetData } from "@/hooks/useWidgetData";
import { apiFetch } from "@/lib/api-client";
import type { BaseWidgetProps } from "@/types/widget-base";
import { EnhancedKPICard } from "@/components/widgets/enhanced/EnhancedKPICard";
import type { KPIMetric } from "@/components/widgets/enhanced/EnhancedKPICard";
import { ConfigurableWidget } from "@/components/widgets/config/ConfigurableWidget";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";

interface BandwidthData {
    current_mbps: number;
    max_capacity_mbps: number;
    inbound_mbps: number;
    outbound_mbps: number;
    utilization_percent: number;
    peak_today_mbps: number;
    history?: number[]; // Sparkline data
}

export function BandwidthGaugeWidget(props: BaseWidgetProps) {
    const { data, state, refresh } = useWidgetData<BandwidthData>({
        fetchFn: () => apiFetch<BandwidthData>("/dashboard/data/bandwidth"),
        refreshInterval: props.config?.refreshInterval || 5,
        queryKey: ["bandwidth-gauge", props.id],
    });

    // Transform to KPIMetric format with null safety
    const metric: KPIMetric | undefined = useMemo(() => {
        if (!data) return undefined;
        
        // Safe handling of potentially undefined values
        const inbound = data.inbound_mbps ?? 0;
        const outbound = data.outbound_mbps ?? 0;
        const currentMbps = data.current_mbps ?? 0;
        const utilizationPercent = data.utilization_percent ?? 0;
        const peakToday = data.peak_today_mbps ?? 0;
        const maxCapacity = data.max_capacity_mbps ?? 1000;
        
        return {
            label: 'Bandwidth Usage',
            value: currentMbps,
            previousValue: peakToday * 0.8, // Rough estimate
            unit: 'Mbps',
            icon: Gauge, // More specific icon for bandwidth measurement
            color: utilizationPercent > 75 ? 'red' : utilizationPercent > 50 ? 'amber' : 'green',
            sparklineData: data.history || [],
            target: maxCapacity,
            format: 'number',
            subtitle: `↓ ${inbound.toFixed(1)} Mbps  ↑ ${outbound.toFixed(1)} Mbps`,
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
            title={props.config?.title || "Bandwidth Utilization"}
            state={state}
            onRefresh={refresh}
            defaultConfig={{
                timeRange: { label: 'Last 5 minutes', value: '5m', duration: 300 },
                refreshInterval: 5,
                colorScheme: 'green',
            }}
        >
            {(config) => (
                metric ? (
                    <EnhancedKPICard
                        metric={{
                            ...metric,
                            color: resolveColorScheme(config.colorScheme) || metric.color,
                        }}
                        variant="detailed"
                        showSparkline
                        showTrend
                    />
                ) : (
                    <WidgetStates.Empty
                        title="No bandwidth data"
                        message="Bandwidth metrics are not available for this scope."
                        help="Verify the data collector and selected time range."
                        tips={["Check upstream interface status.", "Confirm API connectivity."]}
                    />
                )
            )}
        </ConfigurableWidget>
    );
}

export default BandwidthGaugeWidget;
