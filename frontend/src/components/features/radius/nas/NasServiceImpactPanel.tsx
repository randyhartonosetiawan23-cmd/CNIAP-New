/**
 * NAS Service Impact Panel — Phase 1
 * 
 * Displays which business services are impacted by outages on a NAS device.
 * Shows impact level, duration, and service details for each affected service.
 * 
 * [2026-07-03] OpenCode
 * CHANGE  : Initial Phase 1 NAS Service Impact panel component.
 * REASON  : Enable service impact tracking per NAS outage.
 * REF     : Phase 1 — NAS Outage Audit & SLA
 */

import React from 'react';
import { useNasServiceImpact } from '@/hooks/useNasOutageData';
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

function formatTimestamp(ts: string | null | undefined): string {
    if (!ts) return '—';
    try {
        const d = new Date(ts);
        return d.toLocaleString();
    } catch {
        return ts;
    }
}

function impactColor(level: string): string {
    switch (level) {
        case 'critical': return 'text-rose-400 bg-rose-500/10 border-rose-500/20';
        case 'high':     return 'text-orange-400 bg-orange-500/10 border-orange-500/20';
        case 'medium':   return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
        case 'low':      return 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20';
        case 'none':     return 'text-zinc-500 bg-zinc-500/10 border-zinc-500/20';
        default:         return 'text-zinc-400 bg-zinc-500/10 border-zinc-500/20';
    }
}

// ─── Props ─────────────────────────────────────────────────────────────────

interface NasServiceImpactPanelProps {
    nasId: number;
}

// ─── Main Component ────────────────────────────────────────────────────────

export function NasServiceImpactPanel({ nasId }: NasServiceImpactPanelProps) {
    const { data, isLoading, error } = useNasServiceImpact(nasId);

    if (isLoading) {
        return (
            <div className="text-sm text-zinc-500 p-4 text-center">
                Loading service impact data...
            </div>
        );
    }

    if (error) {
        return (
            <div className="text-sm text-rose-400 p-4 text-center">
                Failed to load service impact data.
            </div>
        );
    }

    const impacts = data ?? [];

    if (impacts.length === 0) {
        return (
            <div className="text-sm text-zinc-500 p-6 text-center border border-dashed border-zinc-700/50 rounded-lg">
                No service impact records for this device. Service impacts are created automatically when
                an outage is detected and service dependencies are configured.
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {/* Header */}
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-zinc-200">
                    Service Impact
                    <span className="text-zinc-500 ml-1">({impacts.length})</span>
                </h3>
            </div>

            {/* Impact List */}
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {impacts.map((impact) => (
                    <div
                        key={impact.id}
                        className={cn(
                            'border rounded-lg p-3',
                            impactColor(impact.impact_level),
                        )}
                    >
                        <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-medium text-zinc-200">
                                {impact.service_name || `Service #${impact.service_id}`}
                            </span>
                            <span className="text-xs font-mono uppercase">
                                {impact.impact_level}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1 text-xs text-zinc-400">
                            <div>
                                Started: <span className="text-zinc-300">
                                    {formatTimestamp(impact.started_at)}
                                </span>
                            </div>
                            <div>
                                Duration: <span className="text-zinc-300">
                                    {formatDuration(impact.duration_seconds)}
                                </span>
                            </div>
                            {impact.ended_at && (
                                <div className="col-span-2">
                                    Ended: <span className="text-zinc-300">
                                        {formatTimestamp(impact.ended_at)}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
