// [2026-08-20] Antigravity
// CHANGE  : Refactored NasSlaPanel into clean, high-density industrial NOC SLA metrics cards.
// REASON  : Eliminate oversized AI-style fonts and glowing badges in favor of compact, purposeful network telemetry.
// IMPACT  : NAS SLA panel visual clarity and NOC dashboard consistency.
// REF     : NOC-SLA-PANEL-PURPOSE-BUILT-2026-08-20

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Disclose SLA calculation provenance and monitoring-coverage limits.
// REASON  : Incident-free windows calculate to 100% even though the API does not expose proof of continuous probe coverage.
// IMPACT  : NAS SLA interpretation only; backend calculations and thresholds are unchanged.
// REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20

// [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add an announced retry action to the NAS SLA failure state.
// REASON  : Transient SLA query failures left operators without in-place recovery.
// IMPACT  : NAS detail SLA error behavior only.
// REF     : NAS-SLA-RECOVERY-2026-09-21

"use client";

import React from 'react';
import { useNasSla } from '@/hooks/useNasOutageData';
import { cn } from '@/lib/utils';
import { ChartLine, Time } from '@/lib/icons/carbon';
import type { NasSlaPeriodSummary } from '@/types';
import { formatDuration, formatSlaTarget } from './nas-inventory.utils';


interface NasSlaPanelProps {
  nasId: number;
}

function SlaPeriodCard({
  period,
  target,
}: {
  period: NasSlaPeriodSummary;
  target: number;
}) {
  const isCompliant = period.sla_met;
  const downtimeSecs = period.total_downtime_seconds ?? Math.round(period.total_downtime_hours * 3600);
  const allowedDowntime = period.period_hours * 3600 * (1 - target / 100);
  const budgetRemaining = allowedDowntime - downtimeSecs;

  return (
    <div className="space-y-2 border border-border bg-surface-1 p-3 transition-colors hover:border-border-strong">
      {/* Header */}
       <div className="flex items-center justify-between border-b border-border pb-1.5 font-mono text-[10.5px]">
        <div className="flex items-center gap-1.5 font-semibold text-foreground-secondary">
          <Time size={11} className="text-muted-foreground" />
          <span>{period.period_label} Window</span>
        </div>
        <span className={cn(
          "px-1.5 py-0.2 text-[9.5px] font-bold rounded uppercase",
          isCompliant
             ? "border border-border bg-surface-1 text-emerald-400"
            : "border border-rose-500/30 bg-rose-500/10 text-foreground"
        )}>
          {isCompliant ? 'SLA MET' : 'BREACH'}
        </span>
      </div>

      {/* Metric Main */}
      <div className="flex items-baseline justify-between pt-0.5">
        <span className={cn("text-[20px] font-semibold font-mono tracking-tight tabular-nums", isCompliant ? 'text-emerald-400' : 'text-rose-400')}>
          {period.uptime_percentage.toFixed(3)}%
        </span>
        <span className="text-[10px] font-mono text-muted-foreground">
          Target: <span className="font-semibold text-foreground-secondary">{formatSlaTarget(target)}%</span>
        </span>
      </div>

      {/* Key-Value Breakdown */}
       <div className="grid grid-cols-2 gap-1.5 border-t border-border pt-1.5 text-[10px] font-mono text-muted-foreground">
        <div className="flex justify-between">
          <span>Downtime:</span>
          <span className={cn("tabular-nums font-semibold", downtimeSecs > 0 ? "text-rose-400" : "text-foreground-secondary")}>
            {formatDuration(downtimeSecs)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Critical incidents:</span>
          <span className="font-semibold tabular-nums text-foreground-secondary">{period.outage_count}</span>
        </div>
        <div className="flex justify-between">
          <span title="Mean repair time of closed critical device outages">MTTR:</span>
          <span className="tabular-nums text-foreground-secondary">{formatDuration(period.mttr_seconds)}</span>
        </div>
        <div className="flex justify-between">
          <span title="Mean time between closed critical device outages">MTBF:</span>
          <span className="tabular-nums text-foreground-secondary">{formatDuration(period.mtbf_seconds)}</span>
        </div>
      </div>
      <div className="space-y-1 border-t border-border pt-2 text-[10px]">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="text-muted-foreground">Downtime allowance</span>
          <span className="font-mono tabular-nums text-foreground-secondary">{formatDuration(allowedDowntime)}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-muted-foreground">{budgetRemaining < 0 ? 'Over budget' : 'Budget remaining'}</span>
        <span className={cn('font-mono font-semibold tabular-nums', budgetRemaining < 0 ? 'text-rose-400' : 'text-foreground-secondary')}>
          {formatDuration(Math.abs(budgetRemaining))}
        </span>
        </div>
      </div>
    </div>
  );
}

export function NasSlaPanel({ nasId }: NasSlaPanelProps) {
  const { data, isLoading, error, refetch } = useNasSla(nasId);

  if (isLoading) {
    return (
       <div className="border border-border bg-surface-1 p-6 text-center text-xs text-muted-foreground">
        Calculating SLA metrics...
      </div>
    );
  }

  if (error) {
    return (
       <div role="alert" className="flex flex-wrap items-center justify-center gap-2 rounded-none border border-rose-500/30 bg-rose-500/10 p-4 text-center text-xs text-foreground">
        <span>Failed to load SLA data.</span>
        <button
          type="button"
          onClick={() => refetch()}
          aria-label="Retry SLA data"
          className="rounded-none border border-border bg-surface-1 px-3 py-1.5 text-foreground-secondary transition-colors hover:bg-surface-highlight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data || data.periods.length === 0) {
    return (
       <div className="space-y-1 border border-border bg-surface-1 p-5 text-center">
        <ChartLine size={18} className="mx-auto text-muted-foreground" />
         <p className="text-[11px] font-semibold text-foreground-secondary">No SLA history</p>
         <p className="text-[10px] text-muted-foreground">
          Incident-derived summaries are available for the 24h, 7d, and 30d windows when the service provides them.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Header */}
       <div className="flex items-center justify-between border-b border-border pb-1.5 text-xs font-mono">
         <span className="text-[11px] font-semibold uppercase tracking-wider text-foreground-secondary">
          SLA Compliance (Target: {formatSlaTarget(data.sla_target_pct)}%)
        </span>
      </div>

      <p className="border border-border bg-surface-1 px-3 py-2 text-[10px] leading-relaxed text-muted-foreground">
        Calculated from recorded critical outage incidents, including active intervals within each window. Maintenance time counts toward downtime. A result with no incidents does not confirm continuous probe coverage.
      </p>

      {/* Grid of SLA Periods */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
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
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align SLA cards and states with semantic NAS detail surfaces.
// REASON  : Hardcoded dark cards and debug-style empty text diverged from the shared detail baseline.
// IMPACT  : NAS detail SLA presentation only.
// REF     : NAS-UI-POLISH-2026-09-20
