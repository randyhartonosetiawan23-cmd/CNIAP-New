/**
 * NAS Audit Timeline — Phase 1
 * 
 * Displays outage incidents for a NAS device in a timeline view.
 * Shows open/closed status, duration, severity, estimated cause, and annotations.
 * 
 * [2026-07-03] OpenCode
 * CHANGE  : Initial Phase 1 NAS Outage Audit timeline component.
 * REASON  : Enable auditable downtime tracking per NAS device.
 * REF     : Phase 1 — NAS Outage Audit & SLA
 */

import React, { useState } from 'react';
import {
    useCurrentNasOutage,
    useNasOutages,
    useNasOutageAnnotations,
    useAcknowledgeOutage,
    useResolveOutage,
    useAnnotateOutage,
} from '@/hooks/useNasOutageData';
import type { NasOutageIncident } from '@/types';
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

function severityColor(severity: string): string {
    switch (severity) {
        case 'critical': return 'text-rose-400';
        case 'major':    return 'text-orange-400';
        case 'minor':    return 'text-amber-400';
        case 'warning':  return 'text-yellow-400';
        default:         return 'text-zinc-400';
    }
}

function statusBadge(status: string): { label: string; className: string } {
    switch (status) {
        case 'open':
            return { label: 'OPEN', className: 'bg-rose-500/20 text-rose-300 border-rose-500/30' };
        case 'acknowledged':
            return { label: 'ACK', className: 'bg-amber-500/20 text-amber-300 border-amber-500/30' };
        case 'closed':
            return { label: 'CLOSED', className: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' };
        case 'maintenance':
            return { label: 'MAINT', className: 'bg-blue-500/20 text-blue-300 border-blue-500/30' };
        default:
            return { label: status.toUpperCase(), className: 'bg-zinc-500/20 text-zinc-300 border-zinc-500/30' };
    }
}

// ─── Props ─────────────────────────────────────────────────────────────────

interface NasAuditTimelineProps {
    nasId: number;
}

// ─── Sub-components ────────────────────────────────────────────────────────

function OutageCard({ incident }: { incident: NasOutageIncident }) {
    const badge = statusBadge(incident.status);
    const { data: annotations } = useNasOutageAnnotations(incident.id);
    const [showAnnotate, setShowAnnotate] = useState(false);
    const [annotationText, setAnnotationText] = useState('');
    const annotateMutation = useAnnotateOutage();

    const handleAnnotate = () => {
        if (!annotationText.trim()) return;
        annotateMutation.mutate(
            { outageId: incident.id, data: { annotation: annotationText.trim() } },
            { onSuccess: () => { setAnnotationText(''); setShowAnnotate(false); } },
        );
    };

    return (
        <div className="border border-zinc-700/50 rounded-lg p-3 bg-zinc-800/30 space-y-2">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <span className={cn('text-xs font-mono px-1.5 py-0.5 rounded border', badge.className)}>
                        {badge.label}
                    </span>
                    <span className={cn('text-xs font-medium', severityColor(incident.severity))}>
                        {incident.severity.toUpperCase()}
                    </span>
                </div>
                <span className="text-xs text-zinc-500">
                    ID: {incident.id}
                </span>
            </div>

            {/* Cause */}
            {incident.estimated_cause && (
                <div className="text-sm text-zinc-300">
                    <span className="text-zinc-500 text-xs">Cause:</span>{' '}
                    {incident.estimated_cause}
                    {incident.cause_confidence != null && (
                        <span className="text-zinc-500 text-xs ml-1">
                            ({Math.round(incident.cause_confidence * 100)}% confidence)
                        </span>
                    )}
                </div>
            )}

            {/* Primary Signal */}
            {incident.primary_signal && (
                <div className="text-xs text-zinc-500">
                    Primary signal: <span className="text-zinc-400">{incident.primary_signal}</span>
                </div>
            )}

            {/* Duration */}
            <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                    <span className="text-zinc-500">Opened:</span>{' '}
                    <span className="text-zinc-300">{formatTimestamp(incident.opened_at)}</span>
                </div>
                <div>
                    <span className="text-zinc-500">Duration:</span>{' '}
                    <span className="text-zinc-300">{formatDuration(incident.duration_seconds)}</span>
                </div>
                {incident.closed_at && (
                    <div className="col-span-2">
                        <span className="text-zinc-500">Closed:</span>{' '}
                        <span className="text-zinc-300">{formatTimestamp(incident.closed_at)}</span>
                    </div>
                )}
                {incident.sla_impact_seconds != null && (
                    <div className="col-span-2">
                        <span className="text-zinc-500">SLA Impact:</span>{' '}
                        <span className="text-amber-400">{formatDuration(incident.sla_impact_seconds)}</span>
                    </div>
                )}
            </div>

            {/* Annotations */}
            {annotations && annotations.length > 0 && (
                <div className="border-t border-zinc-700/30 pt-2 mt-1">
                    <div className="text-xs text-zinc-500 mb-1">Annotations ({annotations.length}):</div>
                    {annotations.slice(0, 3).map((ann) => (
                        <div key={ann.id} className="text-xs text-zinc-400 flex items-start gap-1">
                            <span className="text-zinc-600 shrink-0">[{ann.created_by}]</span>
                            <span>{ann.annotation}</span>
                        </div>
                    ))}
                </div>
            )}

            {/* Annotate button */}
            <div className="flex gap-1 pt-1">
                <button
                    onClick={() => setShowAnnotate(!showAnnotate)}
                    className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
                >
                    {showAnnotate ? 'Cancel' : '+ Annotate'}
                </button>
            </div>
            {showAnnotate && (
                <div className="flex gap-1">
                    <input
                        type="text"
                        value={annotationText}
                        onChange={(e) => setAnnotationText(e.target.value)}
                        placeholder="Add annotation..."
                        className="flex-1 bg-zinc-800 border border-zinc-600 rounded px-2 py-1 text-xs text-zinc-200 placeholder-zinc-500"
                        onKeyDown={(e) => { if (e.key === 'Enter') handleAnnotate(); }}
                    />
                    <button
                        onClick={handleAnnotate}
                        disabled={!annotationText.trim() || annotateMutation.isPending}
                        className="text-xs bg-zinc-700 hover:bg-zinc-600 disabled:opacity-50 px-2 py-1 rounded text-zinc-300"
                    >
                        Send
                    </button>
                </div>
            )}
        </div>
    );
}

// ─── Current Outage Banner ─────────────────────────────────────────────────

function CurrentOutageBanner({ nasId }: { nasId: number }) {
    const { data, isLoading } = useCurrentNasOutage(nasId);
    const _resolveMutation = useResolveOutage();
    const acknowledgeMutation = useAcknowledgeOutage();
    const [ackNote, setAckNote] = useState('');

    if (isLoading) return null;
    if (!data?.has_open_outage || !data.outage) return null;

    const incident = data.outage;

    return (
        <div className="border border-rose-500/30 bg-rose-500/5 rounded-lg p-3 mb-3">
            <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
                    <span className="text-sm font-medium text-rose-300">Active Outage</span>
                </div>
                <span className="text-xs text-rose-400/80">
                    {incident.severity.toUpperCase()} · {formatDuration(incident.duration_seconds)}
                </span>
            </div>
            {incident.estimated_cause && (
                <div className="text-sm text-zinc-300 mb-2">
                    {incident.estimated_cause}
                </div>
            )}
            <div className="flex gap-2">
                <button
                    onClick={() => {
                        acknowledgeMutation.mutate({
                            outageId: incident.id,
                            data: { annotation: ackNote || 'Acknowledged by operator' },
                        });
                    }}
                    disabled={acknowledgeMutation.isPending}
                    className="text-xs bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 px-2 py-1 rounded"
                >
                    Acknowledge
                </button>
                <input
                    type="text"
                    value={ackNote}
                    onChange={(e) => setAckNote(e.target.value)}
                    placeholder="Note (optional)..."
                    className="flex-1 bg-zinc-800 border border-zinc-600 rounded px-2 py-1 text-xs text-zinc-200 placeholder-zinc-500"
                />
            </div>
        </div>
    );
}

// ─── Main Component ────────────────────────────────────────────────────────

export function NasAuditTimeline({ nasId }: NasAuditTimelineProps) {
    const { data, isLoading, error } = useNasOutages(nasId);
    const _resolveMutation = useResolveOutage();

    if (isLoading) {
        return (
            <div className="text-sm text-zinc-500 p-4 text-center">
                Loading outage history...
            </div>
        );
    }

    if (error) {
        return (
            <div className="text-sm text-rose-400 p-4 text-center">
                Failed to load outage history.
            </div>
        );
    }

    const incidents = data?.items ?? [];

    return (
        <div className="space-y-3">
            {/* Current Outage Banner */}
            <CurrentOutageBanner nasId={nasId} />

            {/* Section Header */}
            <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-zinc-200">
                    Outage History
                    <span className="text-zinc-500 ml-1">({incidents.length})</span>
                </h3>
            </div>

            {/* Empty State */}
            {incidents.length === 0 && (
                <div className="text-sm text-zinc-500 p-6 text-center border border-dashed border-zinc-700/50 rounded-lg">
                    No outage incidents recorded for this device.
                </div>
            )}

            {/* Timeline */}
            {incidents.length > 0 && (
                <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
                    {incidents.map((incident) => (
                        <OutageCard key={incident.id} incident={incident} />
                    ))}
                </div>
            )}
        </div>
    );
}
