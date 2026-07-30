// [2026-07-30] Antigravity
// CHANGE  : Redesigned NasAuditTimeline.tsx with high-contrast NOC cards, cause confidence indicators, and duration tracking.
// REASON  : User requested complete audit tracking covering outage causes, open/closed duration, and timestamps.
// IMPACT  : NAS Audit Timeline visual contrast, readability, and audit log interactivity.
// REF     : NAS-AUDIT-TIMELINE-POLISH-2026-07-30

"use client";

import React, { useState } from 'react';
import {
  useCurrentNasOutage,
  useNasOutages,
  useNasOutageAnnotations,
  useAcknowledgeOutage,
  useAnnotateOutage,
} from '@/hooks/useNasOutageData';
import type { NasOutageIncident } from '@/types';
import { cn } from '@/lib/utils';
import { formatDuration } from './nas-inventory.utils';
import { WarningAlt, Time, CheckmarkFilled, Add, ArrowUpRight } from '@carbon/icons-react';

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
  switch (severity.toLowerCase()) {
    case 'critical': return 'text-rose-400 border-rose-500/30 bg-rose-500/10';
    case 'major': return 'text-orange-400 border-orange-500/30 bg-orange-500/10';
    case 'minor': return 'text-amber-400 border-amber-500/30 bg-amber-500/10';
    case 'warning': return 'text-yellow-400 border-yellow-500/30 bg-yellow-500/10';
    default: return 'text-zinc-300 border-zinc-700/60 bg-zinc-800/40';
  }
}

function statusBadge(status: string): { label: string; className: string } {
  switch (status.toLowerCase()) {
    case 'open':
      return { label: 'OPEN', className: 'bg-rose-500/10 text-rose-400 border-rose-500/30 font-bold animate-pulse' };
    case 'acknowledged':
      return { label: 'ACKNOWLEDGED', className: 'bg-amber-500/10 text-amber-400 border-amber-500/30 font-bold' };
    case 'closed':
      return { label: 'CLOSED', className: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-bold' };
    case 'maintenance':
      return { label: 'MAINTENANCE', className: 'bg-blue-500/10 text-blue-400 border-blue-500/30 font-bold' };
    default:
      return { label: status.toUpperCase(), className: 'bg-zinc-800 text-zinc-300 border-zinc-700' };
  }
}

interface NasAuditTimelineProps {
  nasId: number;
}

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
    <div className="bg-[#0e1017] border border-zinc-800/80 rounded-md p-3.5 space-y-2.5 shadow-md hover:border-zinc-700 transition-colors select-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
        <div className="flex items-center gap-2">
          <span className={cn('text-[9.5px] font-mono px-2 py-0.5 rounded border uppercase tracking-wider', badge.className)}>
            {badge.label}
          </span>
          <span className={cn('text-[9.5px] font-bold font-mono px-2 py-0.5 rounded border uppercase tracking-wider', severityColor(incident.severity))}>
            {incident.severity.toUpperCase()}
          </span>
        </div>
        <span className="text-[10px] font-mono text-zinc-400 font-bold">
          Incident #{incident.id}
        </span>
      </div>

      {/* Cause */}
      {incident.estimated_cause && (
        <div className="text-[11px] font-medium text-zinc-200">
          <span className="text-zinc-400 text-[10px] font-bold uppercase tracking-wider">Estimated Cause:</span>{' '}
          <span className="text-zinc-100 font-semibold">{incident.estimated_cause}</span>
          {incident.cause_confidence != null && (
            <span className="text-emerald-400 font-mono text-[10px] font-bold ml-1.5 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/25">
              {Math.round(incident.cause_confidence * 100)}% Confidence
            </span>
          )}
        </div>
      )}

      {/* Primary Signal */}
      {incident.primary_signal && (
        <div className="text-[10px] text-zinc-400 font-mono">
          Primary Signal: <span className="text-zinc-200 font-bold">{incident.primary_signal}</span>
        </div>
      )}

      {/* Duration Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 p-2 bg-[#14161d] border border-zinc-800/80 rounded font-mono text-[10px]">
        <div>
          <span className="text-zinc-400 block text-[8.5px] uppercase font-bold">Opened At</span>
          <span className="text-zinc-200 font-bold">{formatTimestamp(incident.opened_at)}</span>
        </div>
        <div>
          <span className="text-zinc-400 block text-[8.5px] uppercase font-bold">Downtime Duration</span>
          <span className="text-amber-400 font-bold">{formatDuration(incident.duration_seconds)}</span>
        </div>
        {incident.closed_at && (
          <div>
            <span className="text-zinc-400 block text-[8.5px] uppercase font-bold">Closed At</span>
            <span className="text-emerald-400 font-bold">{formatTimestamp(incident.closed_at)}</span>
          </div>
        )}
        {incident.sla_impact_seconds != null && (
          <div>
            <span className="text-zinc-400 block text-[8.5px] uppercase font-bold">SLA Impact</span>
            <span className="text-rose-400 font-bold">{formatDuration(incident.sla_impact_seconds)}</span>
          </div>
        )}
      </div>

      {/* Annotations List */}
      {annotations && annotations.length > 0 && (
        <div className="border-t border-zinc-800/80 pt-2 space-y-1">
          <div className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400">Audit Notes &amp; Annotations ({annotations.length}):</div>
          {annotations.slice(0, 5).map((ann) => (
            <div key={ann.id} className="text-[10.5px] text-zinc-300 flex items-start gap-1.5 bg-[#14161d] p-1.5 rounded border border-zinc-800/80 font-mono">
              <span className="text-emerald-400 font-bold shrink-0">[{ann.created_by}]</span>
              <span className="font-medium text-zinc-200">{ann.annotation}</span>
            </div>
          ))}
        </div>
      )}

      {/* Annotate Button & Form */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowAnnotate(!showAnnotate)}
          className="text-[10px] font-bold text-sky-400 hover:text-sky-300 transition-colors flex items-center gap-1"
        >
          <Add size={12} />
          <span>{showAnnotate ? 'Cancel Annotation' : 'Add Audit Annotation'}</span>
        </button>

        {showAnnotate && (
          <div className="flex gap-2 mt-2">
            <input
              type="text"
              value={annotationText}
              onChange={(e) => setAnnotationText(e.target.value)}
              placeholder="Enter operator audit comment..."
              className="flex-1 bg-[#14161d] border border-zinc-700/60 rounded px-3 py-1.5 text-[11px] font-mono text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-sky-500/60"
              onKeyDown={(e) => { if (e.key === 'Enter') handleAnnotate(); }}
            />
            <button
              type="button"
              onClick={handleAnnotate}
              disabled={!annotationText.trim() || annotateMutation.isPending}
              className="px-3 py-1.5 bg-emerald-500 text-zinc-950 hover:bg-emerald-400 font-bold text-[10px] rounded transition-all disabled:opacity-50"
            >
              Submit Note
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Current Outage Banner ─────────────────────────────────────────────────

function CurrentOutageBanner({ nasId }: { nasId: number }) {
  const { data, isLoading } = useCurrentNasOutage(nasId);
  const acknowledgeMutation = useAcknowledgeOutage();
  const [ackNote, setAckNote] = useState('');

  if (isLoading) return null;
  if (!data?.has_open_outage || !data.outage) return null;

  const incident = data.outage;

  return (
    <div className="border border-rose-500/40 bg-rose-950/20 rounded-md p-4 space-y-3 shadow-lg select-none">
      <div className="flex items-center justify-between border-b border-rose-500/30 pb-2">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
          <span className="text-[12px] font-bold text-rose-300">ACTIVE DOWNTIME INCIDENT IN PROGRESS</span>
        </div>
        <span className="text-[10px] font-bold font-mono text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/30">
          {incident.severity.toUpperCase()} · DURATION: {formatDuration(incident.duration_seconds)}
        </span>
      </div>
      {incident.estimated_cause && (
        <p className="text-[11px] font-semibold text-zinc-200">
          Root Cause Hypothesis: <span className="text-rose-300 font-bold">{incident.estimated_cause}</span>
        </p>
      )}
      <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
        <input
          type="text"
          value={ackNote}
          onChange={(e) => setAckNote(e.target.value)}
          placeholder="Operator ACK Note (e.g. Technician dispatched to site)..."
          className="flex-1 bg-[#14161d] border border-zinc-700/60 rounded px-3 py-1.5 text-[11px] font-mono text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-500/60 w-full sm:w-auto"
        />
        <button
          type="button"
          onClick={() => {
            acknowledgeMutation.mutate({
              outageId: incident.id,
              data: { annotation: ackNote || 'Acknowledged by NOC operator' },
            });
          }}
          disabled={acknowledgeMutation.isPending}
          className="px-4 py-1.5 bg-amber-500 text-zinc-950 font-bold hover:bg-amber-400 text-[10px] rounded transition-all disabled:opacity-50 w-full sm:w-auto shrink-0 shadow-sm"
        >
          {acknowledgeMutation.isPending ? 'ACKing...' : 'Acknowledge Incident'}
        </button>
      </div>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────

export function NasAuditTimeline({ nasId }: NasAuditTimelineProps) {
  const { data, isLoading, error } = useNasOutages(nasId);

  if (isLoading) {
    return (
      <div className="p-8 bg-[#0e1017] border border-zinc-800/80 rounded-md text-center">
        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping mx-auto mb-2" />
        <span className="text-[11px] font-bold text-zinc-400">Loading NAS outage audit history...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-rose-950/20 border border-rose-500/40 rounded-md text-center">
        <span className="text-[11px] font-bold text-rose-400">Failed to load outage audit history from database.</span>
      </div>
    );
  }

  const incidents = data?.items ?? [];

  return (
    <div className="space-y-3">
      {/* Current Outage Banner */}
      <CurrentOutageBanner nasId={nasId} />

      {/* Section Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
        <div className="flex items-center gap-2">
          <WarningAlt size={14} className="text-amber-400" />
          <h3 className="text-[12px] font-bold text-zinc-100 tracking-tight">
            Auditable Downtime Incident History
          </h3>
          <span className="text-[9.5px] font-bold font-mono text-amber-400 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded">
            {incidents.length} incidents
          </span>
        </div>
      </div>

      {/* Empty State */}
      {incidents.length === 0 && (
        <div className="p-6 bg-[#0e1017] border border-zinc-800/80 rounded-md text-center space-y-1">
          <CheckmarkFilled size={22} className="text-emerald-400 mx-auto mb-1" />
          <p className="text-[11.5px] font-bold text-zinc-200">Zero Outage Incidents Recorded</p>
          <p className="text-[10.5px] text-zinc-400 font-medium max-w-sm mx-auto">
            This NAS device has maintained 100% telemetry reachability with no recorded downtime events.
          </p>
        </div>
      )}

      {/* Timeline */}
      {incidents.length > 0 && (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto custom-scrollbar pr-1">
          {incidents.map((incident) => (
            <OutageCard key={incident.id} incident={incident} />
          ))}
        </div>
      )}
    </div>
  );
}
