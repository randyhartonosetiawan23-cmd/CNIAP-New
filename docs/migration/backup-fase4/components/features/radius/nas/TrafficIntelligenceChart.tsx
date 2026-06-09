// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized border radius of chart loading and error placeholders to rounded.
// REASON  : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT  : Traffic intelligence chart UI component.
// REF     : NOC-GRADE-OBSERVABILITY, BORDER-RADIUS-HARMONIZATION-2

// [2026-05-08] Antigravity
// CHANGE  : Refactored TrafficIntelligenceChart to use ECharts via EnhancedCharts.
// REASON  : Project standardizes on ECharts for production-grade visualization.
// IMPACT  : NAS Control Center diagnostic stability.
// REF     : NOC-GRADE-OBSERVABILITY

'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { apiFetch } from '@/lib/api-client';
import { LineChart, type LineChartData } from '@/components/charts/EnhancedCharts';
import { format } from 'date-fns';
import { IconActivity, IconInfoCircle, IconAlertCircle } from '@tabler/icons-react';

interface TrafficPoint {
    timestamp: string;
    bps: number;
}

interface DiagnosticsData {
    nas_id: number;
    layer1_infra: TrafficPoint[];
    layer2_user: TrafficPoint[];
    data_source: string;
}

interface Props {
    nasId: number;
    className?: string;
}

export function TrafficIntelligenceChart({ nasId, className }: Props) {
    const [data, setData] = useState<DiagnosticsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchDiagnostics = async () => {
            setLoading(true);
            try {
                const response = await apiFetch<DiagnosticsData>(`/radius/nas/${nasId}/diagnostics?hours=24`);
                setData(response);
                setError(null);
            } catch (err) {
                const errorMessage = err instanceof Error ? err.message : String(err);
                console.error('Failed to fetch NAS diagnostics:', errorMessage);
                setError('Failed to load traffic intelligence data.');
            } finally {
                setLoading(false);
            }
        };

        if (nasId) {
            fetchDiagnostics();
        }
    }, [nasId]);

    const { chartData, xAxisData } = useMemo(() => {
        if (!data) return { chartData: [], xAxisData: [] };

        const timeMap: Record<string, { time: string; infra: number; user: number }> = {};

        data.layer1_infra.forEach(p => {
            const t = format(new Date(p.timestamp), 'HH:mm');
            if (!timeMap[t]) timeMap[t] = { time: t, infra: 0, user: 0 };
            timeMap[t].infra = p.bps;
        });

        data.layer2_user.forEach(p => {
            const t = format(new Date(p.timestamp), 'HH:mm');
            if (!timeMap[t]) timeMap[t] = { time: t, infra: 0, user: 0 };
            timeMap[t].user = p.bps;
        });

        const sorted = Object.values(timeMap).sort((a, b) => a.time.localeCompare(b.time));

        const lineData: LineChartData[] = [
            {
                name: 'Layer 1: Observed Flow',
                data: sorted.map(d => d.infra),
                smooth: true,
                areaStyle: true,
                color: '#0ea5e9',
            },
            {
                name: 'Layer 2: User (RADIUS)',
                data: sorted.map(d => d.user),
                smooth: true,
                areaStyle: true,
                color: '#6366f1',
            }
        ];

        return {
            chartData: lineData,
            xAxisData: sorted.map(d => d.time)
        };
    }, [data]);

    const formatBps = (bps: number) => {
        if (bps >= 1000000000) return `${(bps / 1000000000).toFixed(2)} Gbps`;
        if (bps >= 1000000) return `${(bps / 1000000).toFixed(2)} Mbps`;
        if (bps >= 1000) return `${(bps / 1000).toFixed(2)} Kbps`;
        return `${bps} bps`;
    };

    if (loading) {
        return (
            <div className="h-64 flex flex-col items-center justify-center space-y-3 bg-zinc-900/50 border border-zinc-800 rounded animate-pulse">
                <IconActivity className="w-8 h-8 text-zinc-700" />
                <span className="text-zinc-600 text-[10px] font-bold tracking-[0.1em]">Syncing NOC Intelligence...</span>
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className="h-64 flex flex-col items-center justify-center space-y-3 bg-zinc-900/50 border border-red-900/20 rounded">
                <IconAlertCircle className="w-8 h-8 text-red-900/40" />
                <span className="text-red-900/60 text-[10px] font-bold ">{error || 'Intelligence feed empty'}</span>
            </div>
        );
    }

    return (
        <div className={className}>
            <div className="flex items-center justify-between mb-6 border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-3">
                    <div className="w-1 h-4 bg-sky-500" />
                    <h3 className="text-[11px] font-bold text-zinc-100 tracking-tight">Traffic Intelligence Protocol</h3>
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-sky-500" />
                        <span className="text-[9px] font-bold text-zinc-500 tracking-tighter">Layer 1</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-indigo-500" />
                        <span className="text-[9px] font-bold text-zinc-500 tracking-tighter">Layer 2</span>
                    </div>
                </div>
            </div>

            <div className="h-[280px] w-full">
                <LineChart
                    data={chartData}
                    xAxis={xAxisData}
                    height={280}
                    valueFormatter={(val: number) => formatBps(val)}
                    showLegend={false}
                    showGrid={true}
                />
            </div>

            <div className="mt-6 p-4 bg-zinc-900/30 border-l-2 border-l-sky-500/50 flex items-start gap-4">
                <IconInfoCircle className="w-5 h-5 text-zinc-600 shrink-0" />
                <div className="space-y-1">
                    <p className="text-[10px] text-zinc-300 font-bold tracking-wide">Infrastructure Correlation</p>
                    <p className="text-[9px] text-zinc-500 leading-relaxed font-medium tracking-tight">
                        Discrepancies between <span className="text-sky-500">L1 Physical</span> and <span className="text-indigo-500">L2 Logical</span> indicate non-RADIUS traffic (OSPF, BGP, ICMP, DNS) or unauthenticated client attempts.
                    </p>
                </div>
            </div>
        </div>
    );
}
