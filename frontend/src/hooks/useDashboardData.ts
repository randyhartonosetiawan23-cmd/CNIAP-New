// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Propagate TanStack Query cancellation to the executive-summary service.
// REASON  : Dashboard KPI queries must stop obsolete analytics requests when their widget is unmounted or superseded.
// IMPACT  : Executive-summary widget request lifecycle only; dashboard response mapping is unchanged.
// REF     : UI-AUDIT-ANALYTICS-LIFECYCLE-2026-09-16

import { useState, useEffect, useCallback } from 'react';
import { type ActionItem } from '@/components/features/widgets/ActionCenter';
import { apiFetch } from '@/lib/api-client';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '@/services/analytics-api';

interface InfrastructureItem {
    name: string;
    status: 'operational' | 'degraded' | 'down';
    version: string;
}

interface TrafficData {
    tooltip?: Record<string, unknown>;
    grid?: Record<string, unknown>;
    xAxis: {
        type?: string;
        boundaryGap?: boolean;
        data: string[];
        axisLine?: Record<string, unknown>;
    };
    yAxis?: Record<string, unknown>;
    series: Array<{
        name: string;
        type: string;
        smooth?: boolean;
        data: number[];
        itemStyle?: Record<string, unknown>;
        areaStyle?: Record<string, unknown>;
    }>;
}

interface DashboardData {
    loading: boolean;
    metrics: {
        activeUsers: number;
        bandwidth: string | number;
        threats: number;
        nasHealth: string | number;
    };
    trafficData: TrafficData;
    infrastructure: InfrastructureItem[];
    actions: ActionItem[];
    aiContext?: Record<string, unknown>;
}

export function useDashboardData() {
    const [data, setData] = useState<DashboardData>({
        loading: true,
        metrics: { activeUsers: 0, bandwidth: 0, threats: 0, nasHealth: 0 },
        trafficData: {
            tooltip: { trigger: 'axis' },
            grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
            xAxis: {
                type: 'category',
                boundaryGap: false,
                data: ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00', '24:00'],
                axisLine: { lineStyle: { color: 'rgba(255,255,255,0.1)' } }
            },
            yAxis: {
                type: 'value',
                splitLine: { lineStyle: { color: 'rgba(255,255,255,0.05)' } },
                axisLine: { lineStyle: { color: 'rgba(255,255,255,0.1)' } }
            },
            series: [{ name: 'Inbound', type: 'line', data: [] }]
        },
        infrastructure: [],
        actions: []
    });



    interface DashboardSummaryResponse {
        active_users: number;
        bandwidth_usage: number;
        threats_count: number;
        nas_health: string;
        engines?: { rust_engine: string; go_engine: string };
        ai_context?: Record<string, unknown>;
    }
    interface TrafficResponse { series: { timestamp: string; inbound_mbps: number; outbound_mbps: number }[]; }

    const refresh = useCallback(async () => {
        setData((prev: DashboardData) => ({ ...prev, loading: true }));

        try {
            // [CACHE-HIT] This endpoint uses the new Redis caching layer
            const [summaryRes, trafficRes] = await Promise.all([
                apiFetch<DashboardSummaryResponse>("/dashboard/data/summary"),
                apiFetch<TrafficResponse>("/dashboard/data/traffic")
            ]);

            const summary = summaryRes;
            const trafficSeries = trafficRes.series || [];

            // Transform traffic data for ECharts
            const timestamps = trafficSeries.map((p: { timestamp: string }) => p.timestamp);
            const inbound = trafficSeries.map((p: { inbound_mbps: number }) => p.inbound_mbps);
            const outbound = trafficSeries.map((p: { outbound_mbps: number }) => p.outbound_mbps);

            setData((prev: DashboardData) => ({
                loading: false,
                metrics: {
                    activeUsers: summary.active_users || 0,
                    bandwidth: summary.bandwidth_usage || 0,
                    threats: summary.threats_count || 0,
                    nasHealth: summary.nas_health || 0
                },
                trafficData: {
                    ...prev.trafficData,
                    xAxis: {
                        ...prev.trafficData.xAxis,
                        data: (timestamps.length > 0 ? (timestamps as string[]) : prev.trafficData.xAxis.data)
                    },
                    series: [
                        { name: 'Inbound', type: 'line', smooth: true, data: inbound, itemStyle: { color: '#10b981' }, areaStyle: { opacity: 0.1, color: '#10b981' } },
                        { name: 'Outbound', type: 'line', smooth: true, data: outbound, itemStyle: { color: '#3b82f6' }, areaStyle: { opacity: 0.1, color: '#3b82f6' } }
                    ]
                },
                infrastructure: [
                    { name: "Rust Engine", status: summary.engines?.rust_engine === "ok" ? "operational" : "degraded", version: "Latest" },
                    { name: "Go Engine", status: summary.engines?.go_engine === "ok" ? "operational" : "degraded", version: "Latest" },
                    { name: "Database", status: "operational", version: "Postgres 18" },
                    { name: "Redis", status: "operational", version: "8.4" }
                ] as InfrastructureItem[],
                actions: prev.actions,
                aiContext: summary.ai_context || prev.aiContext
            }));

        } catch (error) {
            console.error("Dashboard refresh failed:", error);
            setData((prev: DashboardData) => ({ ...prev, loading: false }));
        }
    }, []);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void refresh();
        }, 0);
        const interval = setInterval(() => {
            void refresh();
        }, 30000); // Auto-refresh every 30s
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, [refresh]);

    return { ...data, refresh };
}

export function useExecutiveSummary(refreshInterval = 30000) {
    return useQuery({
        queryKey: ['dashboard', 'executive-summary'],
        queryFn: ({ signal }) => analyticsApi.getExecutiveSummary({ signal }),
        refetchInterval: refreshInterval,
    });
}

export function useTrafficWidget(hours = 24, refreshInterval = 30000) {
    return useQuery({
        queryKey: ['dashboard', 'traffic-widget', hours],
        queryFn: () => apiFetch(`/analytics/traffic/widget?hours=${hours}`),
        refetchInterval: refreshInterval,
    });
}

export function useActiveProblemsWidget(refreshInterval = 30000) {
    return useQuery({
        queryKey: ['dashboard', 'active-problems'],
        queryFn: () => apiFetch('/monitoring/problems/active'),
        refetchInterval: refreshInterval,
    });
}
