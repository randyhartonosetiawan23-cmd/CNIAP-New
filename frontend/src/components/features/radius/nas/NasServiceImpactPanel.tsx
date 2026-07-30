// [2026-07-30] Antigravity
// CHANGE  : Redesigned NasServiceImpactPanel.tsx with high-contrast NOC cards, impact badges, and duration formatting.
// REASON  : User requested complete enterprise NOC audit quality across Audit & SLA tab components.
// IMPACT  : NAS Service Impact panel visual contrast, font readability, and service dependency tracking.
// REF     : NAS-SERVICE-IMPACT-POLISH-2026-07-30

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

function impactBadge(level: string): { label: string; className: string } {
  switch (level.toLowerCase()) {
    case 'critical':
      return { label: 'CRITICAL IMPACT', className: 'text-rose-400 border-rose-500/30 bg-rose-500/10' };
    case 'high':
      return { label: 'HIGH IMPACT', className: 'text-orange-400 border-orange-500/30 bg-orange-500/10' };
    case 'medium':
      return { label: 'MEDIUM IMPACT', className: 'text-amber-400 border-amber-500/30 bg-amber-500/10' };
    case 'low':
      return { label: 'LOW IMPACT', className: 'text-yellow-400 border-yellow-500/30 bg-yellow-500/10' };
    default:
      return { label: level.toUpperCase(), className: 'text-zinc-400 border-zinc-700 bg-zinc-800/40' };
  }
}

interface NasServiceImpactPanelProps {
  nasId: number;
}

export function NasServiceImpactPanel({ nasId }: NasServiceImpactPanelProps) {
  const { data, isLoading, error } = useNasServiceImpact(nasId);

  if (isLoading) {
    return (
      <div className="p-6 bg-[#0e1017] border border-zinc-800/80 rounded-md text-center">
        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping mx-auto mb-2" />
        <span className="text-[11px] font-bold text-zinc-400">Loading service dependency impact data...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-rose-950/20 border border-rose-500/40 rounded-md text-center">
        <span className="text-[11px] font-bold text-rose-400">Failed to load service impact records.</span>
      </div>
    );
  }

  const impacts = data ?? [];

  if (impacts.length === 0) {
    return (
      <div className="p-6 bg-[#0e1017] border border-zinc-800/80 rounded-md text-center space-y-1 select-none">
        <Catalog size={22} className="text-zinc-500 mx-auto mb-1" />
        <p className="text-[11.5px] font-bold text-zinc-200">No Business Service Impact Records</p>
        <p className="text-[10.5px] text-zinc-400 font-medium max-w-sm mx-auto">
          Service impacts are automatically evaluated when outage incidents occur on mapped upstream dependency links.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 select-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
        <div className="flex items-center gap-2">
          <Catalog size={14} className="text-purple-400" />
          <h3 className="text-[12px] font-bold text-zinc-100 tracking-tight">
            Impacted Business Services &amp; Dependent Networks
          </h3>
          <span className="text-[9.5px] font-bold font-mono text-purple-400 bg-purple-500/10 border border-purple-500/25 px-2 py-0.5 rounded">
            {impacts.length} services
          </span>
        </div>
      </div>

      {/* Impact List */}
      <div className="space-y-2.5 max-h-[300px] overflow-y-auto custom-scrollbar pr-1">
        {impacts.map((impact) => {
          const badge = impactBadge(impact.impact_level);
          return (
            <div
              key={impact.id}
              className="bg-[#0e1017] border border-zinc-800/80 rounded-md p-3.5 space-y-2 shadow-md hover:border-zinc-700 transition-colors"
            >
              <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
                <span className="text-[11.5px] font-bold text-zinc-100">
                  {impact.service_name || `Service #${impact.service_id}`}
                </span>
                <span className={cn('text-[9px] font-bold font-mono px-2 py-0.5 rounded border uppercase tracking-wider', badge.className)}>
                  {badge.label}
                </span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 p-2 bg-[#14161d] border border-zinc-800/80 rounded font-mono text-[10px]">
                <div>
                  <span className="text-zinc-400 block text-[8.5px] uppercase font-bold">Impact Started</span>
                  <span className="text-zinc-200 font-bold">{formatTimestamp(impact.started_at)}</span>
                </div>
                <div>
                  <span className="text-zinc-400 block text-[8.5px] uppercase font-bold">Impact Duration</span>
                  <span className="text-amber-400 font-bold">{formatDuration(impact.duration_seconds)}</span>
                </div>
                {impact.ended_at && (
                  <div>
                    <span className="text-zinc-400 block text-[8.5px] uppercase font-bold">Impact Resolved</span>
                    <span className="text-emerald-400 font-bold">{formatTimestamp(impact.ended_at)}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
