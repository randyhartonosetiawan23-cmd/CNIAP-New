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
import { Catalog } from '@carbon/icons-react';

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
  const { data, isLoading, error } = useNasServiceImpact(nasId);

  if (isLoading) {
    return (
      <div className="p-6 bg-[#0b0c10] border border-zinc-800/80 rounded text-center text-xs font-mono text-zinc-400">
        Loading service dependency impacts...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-rose-950/20 border border-rose-800/40 rounded text-center text-xs font-mono text-rose-400">
        Failed to load service impact records.
      </div>
    );
  }

  const impacts = data ?? [];

  if (impacts.length === 0) {
    return (
      <div className="p-5 bg-[#0b0c10] border border-zinc-800/80 rounded text-center space-y-1 select-none">
        <Catalog size={18} className="text-zinc-500 mx-auto" />
        <p className="text-[11px] font-mono font-semibold text-zinc-300">No Service Dependencies Impacted</p>
        <p className="text-[10px] font-mono text-zinc-500">
          Downstream subscriber services and network links are operating normally.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2 select-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1.5 text-xs font-mono">
        <span className="font-semibold text-zinc-200 uppercase tracking-wider text-[11px]">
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
              className="bg-[#0b0c10] border border-zinc-800/80 rounded p-2.5 space-y-1.5 text-[11px] hover:border-zinc-700 transition-colors"
            >
              <div className="flex items-center justify-between border-b border-zinc-800/60 pb-1 font-mono">
                <span className="font-semibold text-zinc-200 text-[11.5px]">
                  {impact.service_name || `Service #${impact.service_id}`}
                </span>
                <span className={cn(
                  "px-1.5 py-0.2 text-[9.5px] font-bold rounded uppercase",
                  isCritical
                    ? "bg-rose-950/60 text-rose-300 border border-rose-800/60"
                    : isHigh
                      ? "bg-amber-950/60 text-amber-300 border border-amber-800/60"
                      : "bg-zinc-800 text-zinc-300 border border-zinc-700"
                )}>
                  {impact.impact_level?.toUpperCase()} IMPACT
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 py-1 px-1.5 bg-zinc-950/60 border border-zinc-800/60 rounded font-mono text-[10px] text-zinc-400">
                <div>
                  <span className="block text-[9px] text-zinc-500 uppercase">Started</span>
                  <span className="text-zinc-200 tabular-nums">{formatTimestamp(impact.started_at)}</span>
                </div>
                <div>
                  <span className="block text-[9px] text-zinc-500 uppercase">Duration</span>
                  <span className="text-zinc-200 font-semibold tabular-nums">{formatDuration(impact.duration_seconds)}</span>
                </div>
                <div>
                  <span className="block text-[9px] text-zinc-500 uppercase">Resolved</span>
                  <span className="text-zinc-200 tabular-nums">{impact.ended_at ? formatTimestamp(impact.ended_at) : 'Active'}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
