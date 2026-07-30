// [2026-07-30] Antigravity
// CHANGE  : Redesigned NasSlaPanel.tsx with high-contrast NOC period cards, font-mono percentage indicators, MTTR, MTBF, and SLA compliance pills.
// REASON  : User requested enterprise NOC audit quality across SLA & uptime metrics.
// IMPACT  : NAS SLA panel visual contrast, typography, and period comparison readability.
// REF     : NAS-SLA-PANEL-POLISH-2026-07-30

"use client";

import React from 'react';
import { useNasSla } from '@/hooks/useNasOutageData';
import { cn } from '@/lib/utils';
import { ChartLine, CheckmarkFilled, WarningAlt, Information } from '@carbon/icons-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/Tooltip';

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

function slaBorderColor(pct: number, target: number): string {
  if (pct >= target) return 'border-emerald-500/30';
  if (pct >= target - 0.5) return 'border-amber-500/30';
  return 'border-rose-500/30';
}

interface NasSlaPanelProps {
  nasId: number;
}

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
      'bg-[#0e1017] border rounded-md p-3.5 space-y-3 shadow-md select-none',
      slaBorderColor(period.uptime_percentage, target),
    )}>
      <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
        <span className="text-[11.5px] font-bold text-zinc-100">{period.period_label}</span>
        <span className={cn(
          'text-[9px] font-bold font-mono px-2 py-0.5 rounded border uppercase tracking-wider',
          period.sla_met
            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
            : 'bg-rose-500/10 text-rose-400 border-rose-500/30 animate-pulse',
        )}>
          {period.sla_met ? 'SLA MET' : 'SLA BREACHED'}
        </span>
      </div>

      <div className="flex items-baseline justify-between">
        <span className={cn("text-[26px] font-bold font-mono tracking-tight leading-none", slaColor(period.uptime_percentage, target))}>
          {period.uptime_percentage.toFixed(2)}%
        </span>
        <span className="text-[10px] font-mono text-zinc-400">Target: <strong className="text-zinc-200">{target.toFixed(1)}%</strong></span>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800/80 text-[10px] font-mono">
        <div className="flex flex-col">
          <span className="text-[8.5px] uppercase font-bold text-zinc-400 mb-0.5">Total Downtime</span>
          <span className={cn("font-bold", period.total_downtime_hours > 0 ? "text-rose-400" : "text-emerald-400")}>
            {period.total_downtime_hours.toFixed(2)} hrs
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-[8.5px] uppercase font-bold text-zinc-400 mb-0.5">Outage Incidents</span>
          <span className="font-bold text-zinc-200">{period.outage_count} events</span>
        </div>
        <div className="flex flex-col">
          <span className="text-[8.5px] uppercase font-bold text-zinc-400 mb-0.5">MTTR (Avg Repair)</span>
          <span className="font-bold text-zinc-200">{formatDuration(period.mttr_seconds)}</span>
        </div>
        <div className="flex flex-col">
          <span className="text-[8.5px] uppercase font-bold text-zinc-400 mb-0.5">MTBF (Avg Between)</span>
          <span className="font-bold text-zinc-200">{formatDuration(period.mtbf_seconds)}</span>
        </div>
      </div>
    </div>
  );
}

export function NasSlaPanel({ nasId }: NasSlaPanelProps) {
  const { data, isLoading, error } = useNasSla(nasId);

  if (isLoading) {
    return (
      <div className="p-6 bg-[#0e1017] border border-zinc-800/80 rounded-md text-center">
        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping mx-auto mb-2" />
        <span className="text-[11px] font-bold text-zinc-400">Calculating SLA &amp; availability metrics...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-rose-950/20 border border-rose-500/40 rounded-md text-center">
        <span className="text-[11px] font-bold text-rose-400">Failed to load SLA compliance metrics.</span>
      </div>
    );
  }

  if (!data || data.periods.length === 0) {
    return (
      <div className="p-6 bg-[#0e1017] border border-zinc-800/80 rounded-md text-center space-y-1">
        <ChartLine size={22} className="text-zinc-500 mx-auto mb-1" />
        <p className="text-[11.5px] font-bold text-zinc-200">No SLA Compliance History</p>
        <p className="text-[10.5px] text-zinc-400 font-medium max-w-sm mx-auto">
          SLA availability targets are automatically evaluated continuously over 24h, 7d, and 30d observation windows.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
        <div className="flex items-center gap-2">
          <ChartLine size={14} className="text-emerald-400" />
          <h3 className="text-[12px] font-bold text-zinc-100 tracking-tight">
            SLA &amp; Availability Compliance (Target: {data.sla_target_pct.toFixed(1)}%)
          </h3>
        </div>
        <TooltipProvider delayDuration={100}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" className="text-zinc-400 hover:text-zinc-200">
                <Information size={13} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" className="bg-[#14161d] border border-zinc-700 text-[10px] text-zinc-100 p-2 shadow-xl z-50">
              Uptime percentage = (Total Window Time - Outage Time) / Total Window Time * 100
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      {/* Grid of SLA Periods */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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
