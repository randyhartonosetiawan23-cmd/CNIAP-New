// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Represent absent CoA telemetry as no sample instead of fabricated healthy values.
// REASON  : A missing response was displayed as 100% success and 0 ms latency.
// IMPACT  : NAS Analytics tab truthfulness and neutral empty-state presentation.
// REF     : NAS-UI-POLISH-2026-09-20

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Label global CoA metrics as fleet-wide and reserve live/healthy color for confirmed states.
// REASON  : A global 24-hour aggregate and an independently refreshed chart were presented as selected-NAS live health.
// IMPACT  : NAS Analytics scope disclosure and semantic color usage; API requests are unchanged.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize the analytics drilldown action and card surfaces to the shared enterprise baseline.
// REASON  : Navigation action styling used blue as a generic CTA inside a telemetry-heavy view.
// IMPACT  : Analytics presentation and keyboard focus only; chart data and navigation target remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [2026-07-30] Antigravity
// CHANGE  : Redesigned NasIntelligenceTab.tsx with high-contrast NOC layout, proper number formatting, and sleek action badges.
// REASON  : User requested validation, accuracy, and UI/UX polish for the Analytics tab.
// IMPACT  : NAS Detail Analytics tab visual presentation, metric precision, and flow summary readability.
// REF     : NAS-DETAIL-ANALYTICS-POLISH-2026-07-30

"use client";

import React from "react";
import { formatTime } from "@/lib/formatters";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";
import { Activity, Network_2, ArrowUpRight } from "@/lib/icons/carbon";
import { cn } from "@/lib/utils";
import type { NasRow } from "../nas-inventory.types";

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatNumber(num?: number): string {
  if (num === undefined || num === null) return "---";
  return new Intl.NumberFormat("en-US").format(num);
}

interface NasIntelligenceTabProps {
  liveNas: NasRow;
  analytics?: {
    total_sessions?: number;
    unique_users?: number;
  };
  coaMetrics?: {
    success_rate: number;
    avg_latency_ms: number;
  };
  flowSummary?: {
    bytes: number;
    flows: number;
    latest_seen?: string | null;
    reason?: string | null;
    top_destinations: Array<{ ip: string; bytes: number }>;
  };
}

export function NasIntelligenceTab({
  liveNas,
  analytics,
  coaMetrics,
  flowSummary,
}: NasIntelligenceTabProps) {
  const coaColor = !coaMetrics
    ? 'text-muted-foreground'
    : coaMetrics.success_rate >= 95
      ? 'text-emerald-400'
      : coaMetrics.success_rate >= 80
        ? 'text-amber-400'
        : 'text-rose-400';

  return (
    <div className="space-y-4 pb-6">
      {/* Session & CoA Analytics KPI Cards */}
       <div className="grid grid-cols-1 gap-3 border border-border bg-surface-1 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400 block">Total Auth Sessions</span>
          <span className="text-base font-bold font-mono text-zinc-100 tabular-nums">{formatNumber(analytics?.total_sessions)}</span>
        </div>
        <div className="space-y-1">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400 block">Unique Users</span>
          <span className="text-base font-bold font-mono text-zinc-100 tabular-nums">{formatNumber(analytics?.unique_users)}</span>
        </div>
        <div className="space-y-1">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400 block">Fleet-wide CoA success (24h)</span>
          <span className={cn('font-mono text-base font-bold tabular-nums', coaColor)}>{coaMetrics ? `${coaMetrics.success_rate.toFixed(1)}%` : 'No sample'}</span>
        </div>
        <div className="space-y-1">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400 block">Fleet-wide avg CoA latency (24h)</span>
          <span className="font-mono text-base font-bold tabular-nums text-foreground-secondary">{coaMetrics ? `${coaMetrics.avg_latency_ms.toFixed(0)}ms` : 'No sample'}</span>
        </div>
      </div>

      {/* Rust Flow Summary Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-border pb-2">
          <div className="flex items-center gap-2">
             <Activity size={14} className="text-sky-400" />
             <h4 className="text-[12px] font-bold tracking-tight text-foreground">NetFlow &amp; IPFIX Telemetry Summary</h4>
          </div>
          <a
            href={`/traffic?nas=${encodeURIComponent(liveNas.nasname)}`}
             className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold text-foreground-secondary bg-surface-highlight border border-border-strong rounded-none hover:bg-surface-2 transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <span>Traffic Drilldown</span>
            <ArrowUpRight size={12} />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
           <div className="space-y-1 border border-border bg-surface-1 p-3.5">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-zinc-400">Total Monitored Volume</span>
            <span className="text-base font-bold font-mono text-zinc-100 tabular-nums">{flowSummary ? formatBytes(flowSummary.bytes) : "---"}</span>
          </div>
           <div className="space-y-1 border border-border bg-surface-1 p-3.5">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-zinc-400">Flow Records</span>
            <span className="text-base font-bold font-mono text-zinc-100 tabular-nums">{flowSummary ? formatNumber(flowSummary.flows) : "---"}</span>
          </div>
           <div className="space-y-1 border border-border bg-surface-1 p-3.5">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-zinc-400">Last Telemetry Flow</span>
            <span className="text-[11.5px] font-bold font-mono text-zinc-200 block truncate mt-1">{flowSummary?.latest_seen ? formatTime(flowSummary.latest_seen) : flowSummary?.reason || "No sample"}</span>
          </div>
        </div>

         <div className="space-y-2 border border-border bg-surface-1 p-3.5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
             <Network_2 size={13} className="text-sky-400" />
             <span className="text-[11px] font-bold tracking-tight text-foreground-secondary">Top Destination IP Endpoints</span>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {(flowSummary?.top_destinations || []).length === 0 ? (
              <span className="text-[10px] font-medium text-zinc-500">No flow records recorded for this NAS window.</span>
            ) : flowSummary?.top_destinations.map(peer => (
               <span key={peer.ip} className="rounded-none border border-border bg-surface-1 px-2.5 py-1 text-[10px] font-bold font-mono text-foreground-secondary shadow-none transition-colors hover:border-border-strong">
                 {peer.ip} <span className="text-muted-foreground">/</span> <span className="text-foreground-secondary">{formatBytes(peer.bytes)}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Throughput & SLA Analytics Chart Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-border pb-2">
          <div className="flex items-center gap-2">
             <Activity size={14} className="text-sky-400" />
             <h4 className="text-[12px] font-bold tracking-tight text-foreground">Traffic &amp; Throughput Telemetry</h4>
          </div>
          <div className="flex items-center gap-1.5 rounded border border-border bg-surface-highlight px-2 py-0.5">
            <span className="text-[9.5px] font-bold font-mono text-zinc-400 uppercase tracking-wider">Historical samples</span>
          </div>
        </div>
         <div className="border border-border bg-surface-1 p-5">
          <TrafficTrendChart
            nasIp={liveNas.nasname}
            showControls={true}
            height={280}
          />
        </div>
      </div>
    </div>
  );
}
