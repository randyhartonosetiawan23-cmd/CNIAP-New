// [2026-08-20] Antigravity
// CHANGE  : Refactored NasServiceImpactPanel into a high-density NOC service impact table.
// REASON  : Standardize with industrial network management telemetry and remove AI design patterns.
// IMPACT  : NAS Service Impact panel visual density, readability, and consistency.
// REF     : NOC-SERVICE-IMPACT-PURPOSE-BUILT-2026-08-20

"use client";

import React from 'react';
import { useNasServiceImpact } from '@/hooks/useNasOutageData';
import { cn } from '@/lib/utils';
import { formatDuration } from './nas-inventory.utils';
import { Catalog } from '@/lib/icons/carbon';

function formatTimestamp(ts: string | null | undefined): string {
  if (!ts) return '—';
  try {
    const d = new Date(ts);
    return d.toLocaleString();
  } catch {
    return ts;
  }
}

interface NasServiceImpactPanelProps {
  nasId: number;
}

export function NasServiceImpactPanel({ nasId }: NasServiceImpactPanelProps) {
  const { data, isLoading, error, refetch } = useNasServiceImpact(nasId);

  if (isLoading) {
    return (
      <div className="border border-border bg-surface-1 p-6 text-center text-xs text-muted-foreground">
        Loading service dependency impacts...
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-center gap-2 rounded-none border border-rose-500/30 bg-rose-500/10 p-4 text-center text-xs text-foreground">
        <span>Failed to load service impact records.</span>
        <button
          type="button"
          onClick={() => void refetch()}
          aria-label="Retry service impact records"
          className="rounded-none border border-border bg-surface-1 px-3 py-1.5 text-foreground-secondary transition-colors hover:bg-surface-highlight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Retry
        </button>
      </div>
    );
  }

  const impacts = data ?? [];

  if (impacts.length === 0) {
    return (
      <div className="space-y-1 border border-border bg-surface-1 p-5 text-center">
        <Catalog size={18} className="mx-auto text-muted-foreground" />
         <p className="text-[11px] font-semibold text-foreground-secondary">No service impact records</p>
         <p className="text-[10px] text-muted-foreground">
          No service-impact records are associated with this NAS. Downstream health is not inferred.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2 select-none">
      {/* Header */}
       <div className="flex items-center justify-between border-b border-border pb-1.5 text-xs font-mono">
         <span className="text-[11px] font-semibold uppercase tracking-wider text-foreground-secondary">
          Impacted Services ({impacts.length})
        </span>
      </div>

      {/* Impact List */}
      <div className="space-y-1.5 max-h-[280px] overflow-y-auto custom-scrollbar pr-1">
        {impacts.map((impact) => {
          const isCritical = impact.impact_level?.toLowerCase() === 'critical';
          const isHigh = impact.impact_level?.toLowerCase() === 'high';

          return (
            <div
              key={impact.id}
              className="space-y-1.5 border border-border bg-surface-1 p-2.5 text-[11px] transition-colors hover:border-border-strong"
            >
               <div className="flex items-center justify-between border-b border-border pb-1 font-mono">
                <span className="text-[11.5px] font-semibold text-foreground-secondary">
                  {impact.service_name || `Service #${impact.service_id}`}
                </span>
                <span className={cn(
                  "px-1.5 py-0.2 text-[9.5px] font-bold rounded uppercase",
                  isCritical
                    ? "border border-rose-500/30 bg-rose-500/10 text-foreground"
                    : isHigh
                      ? "border border-amber-500/30 bg-amber-500/10 text-foreground"
                      : "border border-border bg-surface-1 text-foreground-secondary"
                )}>
                  {impact.impact_level?.toUpperCase()} IMPACT
                </span>
              </div>
               <div className="grid grid-cols-2 gap-2 rounded-none border border-border bg-surface-0 px-1.5 py-1 text-[10px] font-mono text-muted-foreground sm:grid-cols-3">
                <div>
                  <span className="block text-[10px] text-muted-foreground">Started</span>
                  <span className="tabular-nums text-foreground-secondary">{formatTimestamp(impact.started_at)}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-muted-foreground">Duration</span>
                  <span className="font-semibold tabular-nums text-foreground-secondary">{formatDuration(impact.duration_seconds)}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-muted-foreground">Resolved</span>
                  <span className="tabular-nums text-foreground-secondary">{impact.ended_at ? formatTimestamp(impact.ended_at) : 'Active'}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize service-impact states and cards to the shared detail surface scale.
// REASON  : Hardcoded dark cards and monospace empty text reduced consistency and prose readability.
// IMPACT  : NAS detail downstream-impact presentation only.
// REF     : NAS-UI-POLISH-2026-09-20
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Stop treating an empty service-impact result as proof of downstream health.
// REASON  : No impact records may reflect missing dependency mapping rather than normal services.
// IMPACT  : NAS Audit & SLA service-impact empty-state copy.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
