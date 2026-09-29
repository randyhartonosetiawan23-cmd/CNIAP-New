// [2026-08-20] Antigravity
// CHANGE  : Refactored NasAuditTimeline into a high-density industrial NOC incident log with compact ACK workflow and clear audit trails.
// REASON  : Eliminate AI-style decorative glow and overly large badges in favor of professional network management UI.
// IMPACT  : NAS Outage Timeline readability, compact density, and operational speed.
// REF     : NOC-TIMELINE-PURPOSE-BUILT-2026-08-20

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Expose complete incident pagination and distinguish current-outage query failures.
// REASON  : The audit view silently truncated history to 20 rows and treated an unavailable status check as no active outage.
// IMPACT  : NAS incident-history navigation, error semantics, and keyboard accessibility.
// REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20

// [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Restore acknowledged-outage resolution and retryable incident history through current permission semantics.
// REASON  : Acknowledged incidents had no completion action, and transient history failures were dead ends.
// IMPACT  : NAS audit lifecycle controls and incident-history recovery only.
// REF     : NAS-AUDIT-RECOVERY-2026-09-21

"use client";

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
import { formatDuration } from './nas-inventory.utils';
import { Add, Time } from '@/lib/icons/carbon';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';

function formatTimestamp(ts: string | null | undefined): string {
  if (!ts) return '—';
  try {
    const d = new Date(ts);
    return d.toLocaleString();
  } catch {
    return ts;
  }
}

interface NasAuditTimelineProps {
  nasId: number;
}

function OutageCard({ incident, canWrite }: { incident: NasOutageIncident; canWrite: boolean }) {
  const { data: annotations } = useNasOutageAnnotations(incident.id);
  const [showAnnotate, setShowAnnotate] = useState(false);
  const [annotationText, setAnnotationText] = useState('');
  const { showSuccess, showError } = useToast();
  const annotateMutation = useAnnotateOutage();

  const handleAnnotate = () => {
    if (!annotationText.trim()) return;
    annotateMutation.mutate(
      { outageId: incident.id, data: { annotation: annotationText.trim() } },
      { 
        onSuccess: () => { 
          setAnnotationText(''); 
          setShowAnnotate(false);
          showSuccess('Audit Note Recorded', `Annotation saved for Incident #${incident.id}`);
        },
        onError: (err: unknown) => {
          showError('Failed to Save Note', err instanceof Error ? err.message : 'Could not add audit annotation.');
        }
      },
    );
  };

  const isClosed = incident.status.toLowerCase() === 'closed';

  return (
    <article className="space-y-2 border border-border bg-surface-1 p-3 text-[11px] transition-colors hover:border-border-strong">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5 font-mono">
        <div className="flex items-center gap-2">
          <span className={cn(
            "px-1.5 py-0.2 text-[9.5px] font-bold rounded uppercase",
            isClosed
              ? "border border-border bg-surface-1 text-foreground-secondary"
              : "border border-rose-500/30 bg-rose-500/10 text-foreground"
          )}>
            {incident.status.toUpperCase()}
          </span>
          <span className="text-[10.5px] font-semibold text-foreground-secondary">
            INC #{incident.id}
          </span>
          <span className="text-muted-foreground">·</span>
          <span className={cn(
            "text-[10px] uppercase font-semibold",
            incident.severity.toLowerCase() === 'critical' ? 'text-rose-400' : 'text-amber-400'
          )}>
            {incident.severity}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <span>Duration:</span>
          <span className="font-semibold tabular-nums text-foreground-secondary">
            {formatDuration(incident.duration_seconds)}
          </span>
        </div>
      </div>

      {/* Cause & Primary Signal */}
      {incident.estimated_cause && (
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-foreground-secondary">
          <div className="truncate">
            <span className="text-[10px] text-muted-foreground">DIAGNOSTIC:</span>{' '}
            <span className="font-medium text-foreground-secondary">{incident.estimated_cause}</span>
          </div>
          {incident.cause_confidence != null && (
            <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
              {Math.round(incident.cause_confidence * 100)}% conf
            </span>
          )}
        </div>
      )}

      {/* Timestamps Grid */}
      <div className="grid grid-cols-2 gap-2 rounded-none border border-border bg-surface-0 px-2 py-1.5 text-[10px] font-mono text-muted-foreground sm:grid-cols-4">
        <div>
          <span className="block text-[10px] font-medium text-muted-foreground">Start</span>
          <span className="tabular-nums text-foreground-secondary">{formatTimestamp(incident.opened_at)}</span>
        </div>
        <div>
          <span className="block text-[10px] font-medium text-muted-foreground">End</span>
          <span className="tabular-nums text-foreground-secondary">{formatTimestamp(incident.closed_at)}</span>
        </div>
        <div>
          <span className="block text-[10px] font-medium text-muted-foreground">Signal</span>
          <span className="block truncate text-foreground-secondary">{incident.primary_signal || 'ICMP / SNMP'}</span>
        </div>
        <div>
          <span className="block text-[10px] font-medium text-muted-foreground">SLA impact</span>
          <span className={cn("tabular-nums", (incident.sla_impact_seconds ?? 0) > 0 ? "text-rose-400 font-semibold" : "text-foreground-secondary")}>
            {formatDuration(incident.sla_impact_seconds ?? 0)}
          </span>
        </div>
      </div>

      {/* Annotations List */}
      {annotations && annotations.length > 0 && (
        <div className="pt-1 space-y-1">
          {annotations.map((ann) => (
            <div key={ann.id} className="flex items-start gap-1.5 rounded-none border border-border bg-surface-0 px-2 py-1 text-[10px] font-mono text-foreground-secondary">
              <span className="text-sky-400 font-semibold shrink-0">{ann.created_by}:</span>
              <span className="text-foreground-secondary">{ann.annotation}</span>
            </div>
          ))}
        </div>
      )}

      {/* Annotate Button & Compact Form */}
      {canWrite && <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => setShowAnnotate(!showAnnotate)}
          className="flex items-center gap-1 rounded-none text-[10px] font-mono text-foreground-secondary transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Add size={11} />
          <span>{showAnnotate ? 'Cancel Note' : 'Add Note'}</span>
        </button>

        {showAnnotate && (
           <div className="flex w-full max-w-sm items-center gap-1.5">
          <input
            type="text"
            aria-label={`Annotation for incident ${incident.id}`}
              value={annotationText}
              onChange={(e) => setAnnotationText(e.target.value)}
              placeholder="Operator comment..."
              className="min-w-0 flex-1 rounded-none border border-border bg-surface-0 px-2 py-1 text-[10.5px] font-mono text-foreground placeholder:text-muted-foreground focus:border-border-strong focus:outline-none focus:ring-2 focus:ring-ring"
              onKeyDown={(e) => { if (e.key === 'Enter') handleAnnotate(); }}
            />
            <button
              type="button"
              onClick={handleAnnotate}
              disabled={!annotationText.trim() || annotateMutation.isPending}
              className="rounded-none border border-border bg-surface-1 px-2.5 py-1 text-[10px] font-medium font-mono text-foreground-secondary transition-colors hover:bg-surface-highlight disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Save
            </button>
          </div>
        )}
      </div>}
    </article>
  );
}

// ─── Current Outage Banner ─────────────────────────────────────────────────

function CurrentOutageBanner({ nasId, canWrite }: { nasId: number; canWrite: boolean }) {
  const { data, isLoading, error } = useCurrentNasOutage(nasId);
  const acknowledgeMutation = useAcknowledgeOutage();
  const resolveMutation = useResolveOutage();
  const [ackNote, setAckNote] = useState('');
  const [resolveNote, setResolveNote] = useState('');
  const { showSuccess, showError } = useToast();

  if (isLoading) return null;
  if (error) {
    return (
       <div role="alert" className="border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-foreground">
        Current outage status is unavailable. Incident history may still be shown below.
      </div>
    );
  }
  if (!data?.has_open_outage || !data.outage) return null;

  const incident = data.outage;
  const status = incident.status.toLowerCase();
  const canAcknowledge = canWrite && status === 'open';
  const canResolve = canWrite && (status === 'open' || status === 'acknowledged');

  const handleAcknowledge = () => {
    if (!canAcknowledge) return;
    acknowledgeMutation.mutate(
      {
        outageId: incident.id,
        data: { annotation: ackNote.trim() || 'Acknowledged by operator' },
      },
      {
        onSuccess: () => {
          setAckNote('');
          showSuccess('Outage Acknowledged', `Incident #${incident.id} acknowledged.`);
        },
        onError: (err: unknown) => {
          showError('ACK Failed', err instanceof Error ? err.message : 'Could not acknowledge outage.');
        },
      }
    );
  };

  const handleResolve = () => {
    const annotation = resolveNote.trim();
    if (!canResolve || !annotation) return;
    resolveMutation.mutate(
      { outageId: incident.id, data: { annotation } },
      {
        onSuccess: () => {
          setResolveNote('');
          showSuccess('Outage Resolved', `Incident #${incident.id} resolved.`);
        },
        onError: (err: unknown) => {
          showError('Resolve Failed', err instanceof Error ? err.message : 'Could not resolve outage.');
        },
      },
    );
  };

  return (
    <article className="space-y-2 border border-border border-l-2 border-l-rose-500 bg-surface-1 p-3 text-xs">
       <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5 font-mono">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
           <span className="text-[11px] font-semibold text-foreground">
            {status === 'acknowledged' ? 'Acknowledged Outage' : 'Active Outage'} #{incident.id}
          </span>
           <span className="text-muted-foreground">·</span>
          <span className="text-rose-400 font-semibold text-[10.5px]">
            {incident.severity.toUpperCase()}
          </span>
        </div>
         <div className="flex items-center gap-1 text-[10.5px] text-muted-foreground">
           <Time size={12} className="text-muted-foreground" />
          <span>{status === 'acknowledged' ? 'Open for:' : 'Active for:'}</span>
           <span className="font-semibold tabular-nums text-foreground-secondary">
            {formatDuration(incident.duration_seconds)}
          </span>
        </div>
      </div>

      {incident.estimated_cause && (
         <div className="text-[11px] font-mono text-foreground-secondary">
           <span className="text-muted-foreground">Hypothesis:</span> {incident.estimated_cause}
        </div>
      )}

       {canAcknowledge && <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <input
          type="text"
          aria-label={`Acknowledgement note for incident ${incident.id}`}
          value={ackNote}
          onChange={(e) => setAckNote(e.target.value)}
          placeholder="Acknowledge note (e.g. Technician on site)..."
           className="min-w-[160px] flex-1 rounded-none border border-border bg-surface-0 px-2.5 py-1.5 text-[11px] font-mono text-foreground placeholder:text-muted-foreground focus:border-border-strong focus:outline-none focus:ring-2 focus:ring-ring"
          onKeyDown={(e) => { if (e.key === 'Enter') handleAcknowledge(); }}
        />
        <button
          type="button"
          onClick={handleAcknowledge}
          disabled={acknowledgeMutation.isPending}
           className="shrink-0 rounded-none border border-border-strong bg-action-primary px-3 py-1.5 text-[10.5px] font-medium font-mono text-action-primary-foreground transition-colors hover:bg-action-primary/90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {acknowledgeMutation.isPending ? 'Saving...' : 'Acknowledge'}
        </button>
      </div>}

      {canResolve && (
         <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <label className="sr-only" htmlFor={`nas-outage-resolve-${incident.id}`}>Resolution note</label>
          <input
            id={`nas-outage-resolve-${incident.id}`}
            type="text"
            value={resolveNote}
            onChange={(e) => setResolveNote(e.target.value)}
            placeholder="Resolution note..."
            maxLength={2000}
             className="min-w-[160px] flex-1 rounded-none border border-border bg-surface-0 px-2.5 py-1.5 text-[11px] font-mono text-foreground placeholder:text-muted-foreground focus:border-border-strong focus:outline-none focus:ring-2 focus:ring-ring"
            onKeyDown={(e) => { if (e.key === 'Enter') handleResolve(); }}
          />
          <button
            type="button"
            onClick={handleResolve}
            disabled={!resolveNote.trim() || resolveMutation.isPending}
             className="shrink-0 rounded-none border border-border-strong bg-action-primary px-3 py-1.5 text-[10.5px] font-medium font-mono text-action-primary-foreground transition-colors hover:bg-action-primary/90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {resolveMutation.isPending ? 'Resolving...' : 'Resolve'}
          </button>
        </div>
      )}
    </article>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────

export function NasAuditTimeline({ nasId }: NasAuditTimelineProps) {
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useNasOutages(nasId, page, 20);
  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Match outage annotation and acknowledgement controls to backend radius:write enforcement.
  // REASON  : Read-only operators could see and invoke controls that the API correctly rejects.
  // IMPACT  : NAS incident mutation visibility only; backend remains the authorization boundary.
  // REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('radius:write');

  if (isLoading) {
    return (
      <div className="border border-border bg-surface-1 p-6 text-center text-xs text-muted-foreground">
        Loading incident logs...
      </div>
    );
  }

  if (error) {
    return (
       <div role="alert" className="flex items-center justify-center gap-2 rounded-none border border-rose-500/30 bg-rose-500/10 p-4 text-center text-xs text-foreground">
        <span>Failed to load incident history.</span>
        <button
          type="button"
          onClick={() => refetch()}
          aria-label="Retry outage history"
           className="rounded-none border border-border bg-surface-1 px-3 py-1.5 text-foreground-secondary transition-colors hover:bg-surface-highlight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Retry
        </button>
      </div>
    );
  }

  const incidents = data?.items ?? [];
  const pagination = data?.pagination;
  const totalIncidents = pagination?.total ?? incidents.length;
  const totalPages = Math.max(pagination?.total_pages ?? 1, 1);

  return (
    <div className="space-y-2.5">
      {/* Current Outage Banner */}
      <CurrentOutageBanner nasId={nasId} canWrite={canWrite} />

      {/* Section Header */}
       <div className="flex items-center justify-between border-b border-border pb-1.5 text-xs">
         <span className="text-[11px] font-semibold text-foreground-secondary">
          Incident History ({totalIncidents})
        </span>
        {totalPages > 1 && (
          <span className="font-mono text-[10px] text-muted-foreground">Page {page} of {totalPages}</span>
        )}
      </div>

      {/* Empty State */}
      {incidents.length === 0 && (
        <div className="space-y-1 border border-border bg-surface-1 p-5 text-center">
           <Time size={18} className="mx-auto text-muted-foreground" />
           <p className="text-[11px] font-semibold text-foreground-secondary">No outage incidents recorded</p>
           <p className="text-[10px] text-muted-foreground">
            No incident records are available for this device. This does not confirm continuous reachability.
          </p>
        </div>
      )}

      {/* Timeline */}
      {incidents.length > 0 && (
        <div
          tabIndex={0}
          aria-label={`Incident history page ${page} of ${totalPages}`}
          className="space-y-2 max-h-[380px] overflow-y-auto custom-scrollbar pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {incidents.map((incident) => (
            <OutageCard key={incident.id} incident={incident} canWrite={canWrite} />
          ))}
        </div>
      )}
      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 border-t border-border pt-2">
          <button
            type="button"
            aria-label="Previous incident page"
            disabled={page <= 1 || isLoading}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            className="min-h-8 border border-border px-3 text-[10px] font-semibold text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Previous
          </button>
          <button
            type="button"
            aria-label="Next incident page"
            disabled={page >= totalPages || isLoading}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            className="min-h-8 border border-border px-3 text-[10px] font-semibold text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize outage cards and empty states to semantic surfaces and readable prose typography.
// REASON  : Hardcoded panels and broad monospace usage made incident narratives resemble debug output.
// IMPACT  : NAS detail Audit & SLA timeline presentation only.
// REF     : NAS-UI-POLISH-2026-09-20
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Make empty incident history neutral and avoid inferring uninterrupted reachability.
// REASON  : No incident rows can also mean absent observation, retention, or ingestion data.
// IMPACT  : NAS Audit & SLA empty-state truthfulness.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
