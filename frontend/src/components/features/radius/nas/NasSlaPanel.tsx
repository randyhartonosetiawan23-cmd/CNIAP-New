/**
 * NAS SLA Panel — Phase 1
 * 
 * Displays SLA metrics for a NAS device across multiple time periods (24h, 7d, 30d).
 * Shows uptime percentage, downtime, MTTR, MTBF, and SLA compliance status.
 * 
 * [2026-07-03] OpenCode
 * CHANGE  : Initial Phase 1 NAS SLA panel component.
 * REASON  : Enable SLA tracking per NAS device.
 * REF     : Phase 1 — NAS Outage Audit & SLA
 */

import React from 'react';
import { useNasSla } from '@/hooks/useNasOutageData';
import { cn } from '@/lib/utils';

// ─── Helpers ───────────────────────────────────────────────────────────────

function formatDuration(seconds: number | null | undefined): string {
    if (!seconds && seconds !== 0) return '—';
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return `${h}h ${m}m`;
}

function slaColor(pct: number, target: number): string {
    if (pct >= target) return 'text-emerald-400';
    if (pct >= target - 0.5) return 'text-amber-400';
    return 'text-rose-400';
}

function slaBgColor(pct: number, target: number): string {
    if (pct >= target) return 'bg-emerald-500/10 border-emerald-500/20';
    if (pct >= target - 0.5) return 'bg-amber-500/10 border-amber-500/20';
    return 'bg-rose-500/10 border-rose-500/20';
}

// ─── Props ─────────────────────────────────────────────────────────────────

interface NasSlaPanelProps {
    nasId: number;
}

// ─── Period Card ───────────────────────────────────────────────────────────

function SlaPeriodCard({
    period,
    target,
}: {
    period: {
        period_label: string;
        uptime_percentage: number;
        total_downtime_hours: number;
        sla_met: boolean;
        outage_count: number;
        mttr_seconds: number | null;
        mtbf_seconds: number | null;
    };
    target: number;
}) {
    return (
        <div className={cn(
            'border rounded-lg p-3',
            slaBgColor(period.uptime_percentage, target),
        )}>
            <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-zinc-200">{period.period_label}</span>
                <span className={cn(
                    'text-xs px-1.5 py-0.5 rounded font-mono',
                    period.sla_met
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300',
                )}>
                    {period.sla_met ? 'MET' : 'BREACHED'}
                </span>
            </div>

            <div className="text-2xl font-bold font-mono mb-1">
                <span className={slaColor(period.uptime_percentage, target)}>
                    {period.uptime_percentage.toFixed(2)}%
                </span>
            </div>

            <div className="space-y-1 text-xs text-zinc-400">
                <div className="flex justify-between">
                    <span>Target</span>
                    <span className="text-zinc-300">{target.toFixed(1)}%</span>
                </div>
                <div className="flex justify-between">
                    <span>Downtime</span>
                    <span className="text-zinc-300">{period.total_downtime_hours.toFixed(2)}h</span>
                </div>
                <div className="flex justify-between">
                    <span>Outages</span>
                    <span className="text-zinc-300">{period.outage_count}</span>
                </div>
                {period.mttr_seconds != null && (
                    <div className="flex justify-between">
                        <span>MTTR</span>
                        <span className="text-zinc-300">{formatDuration(period.mttr_seconds)}</span>
                    </div>
                )}
                {period.mtbf_seconds != null && (
                    <div className="flex justify-between">
                        <span>MTBF</span>
                        <span className="text-zinc-300">{formatDuration(period.mtbf_seconds)}</span>
                    </div>
                )}
            </div>
        </div>
    );
}

// ─── Main Component ────────────────────────────────────────────────────────

export function NasSlaPanel({ nasId }: NasSlaPanelProps) {
    const { data, isLoading, error } = useNasSla(nasId);

    if (isLoading) {
        return (
            <div className="text-sm text-zinc-500 p-4 text-center">
                Loading SLA data...
            </div>
        );
    }

    if (error) {
        return (
            <div className="text-sm text-rose-400 p-4 text-center">
                Failed to load SLA data.
            </div>
        );
    }

    if (!data || data.periods.length === 0) {
        return (
            <div className="text-sm text-zinc-500 p-6 text-center border border-dashed border-zinc-700/50 rounded-lg">
                No SLA data available yet. Data will be calculated after outage incidents are recorded.
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {/* Header */}
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-zinc-200">
                    SLA Performance
                </h3>
                <span className="text-xs text-zinc-500">
                    Target: {data.sla_target_pct.toFixed(1)}%
                </span>
            </div>

            {/* Period Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {data.periods.map((period) => (
                    <SlaPeriodCard
                        key={period.period_label}
                        period={period}
                        target={data.sla_target_pct}
                    />
                ))}
            </div>
        </div>
    );
}
