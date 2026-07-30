// [2026-07-30] Antigravity
// CHANGE  : Redesigned NasIntelligenceTab.tsx with high-contrast NOC layout, proper number formatting, and sleek action badges.
// REASON  : User requested validation, accuracy, and UI/UX polish for the Analytics tab.
// IMPACT  : NAS Detail Analytics tab visual presentation, metric precision, and flow summary readability.
// REF     : NAS-DETAIL-ANALYTICS-POLISH-2026-07-30

"use client";

import React from "react";
import { formatTime } from "@/lib/formatters";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";
import { Activity, Network_2, ArrowUpRight } from "@carbon/icons-react";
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
  return (
    <div className="space-y-6 pb-6">
      {/* Session & CoA Analytics KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-[#0e1017] border border-zinc-800/80 p-3.5 rounded-md shadow-md">
        <div className="space-y-1">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400 block">Total Auth Sessions</span>
          <span className="text-base font-bold font-mono text-zinc-100 tabular-nums">{formatNumber(analytics?.total_sessions)}</span>
        </div>
        <div className="space-y-1">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400 block">Cumulative Identities</span>
          <span className="text-base font-bold font-mono text-zinc-100 tabular-nums">{formatNumber(analytics?.unique_users)}</span>
        </div>
        <div className="space-y-1">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400 block">Policy Success</span>
          <span className="text-base font-bold font-mono text-emerald-400 tabular-nums">{coaMetrics ? `${coaMetrics.success_rate.toFixed(1)}%` : "100.0%"}</span>
        </div>
        <div className="space-y-1">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-zinc-400 block">Avg CoA Latency</span>
          <span className="text-base font-bold font-mono text-zinc-300 tabular-nums">{coaMetrics ? `${coaMetrics.avg_latency_ms.toFixed(0)}ms` : "0ms"}</span>
        </div>
      </div>

      {/* Rust Flow Summary Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
          <div className="flex items-center gap-2">
            <Activity size={14} className="text-emerald-400" />
            <h4 className="text-[12px] font-bold text-zinc-100 tracking-tight">Rust Telemetry Flow Summary</h4>
          </div>
          <a
            href={`/traffic?nas=${encodeURIComponent(liveNas.nasname)}`}
            className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 rounded hover:bg-emerald-500/20 transition-all select-none"
          >
            <span>Traffic Drilldown</span>
            <ArrowUpRight size={12} />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 border border-zinc-800/80 bg-[#0e1017] rounded-md shadow-md space-y-1">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-zinc-400">Window Bytes</span>
            <span className="text-base font-bold font-mono text-zinc-100 tabular-nums">{flowSummary ? formatBytes(flowSummary.bytes) : "---"}</span>
          </div>
          <div className="p-3.5 border border-zinc-800/80 bg-[#0e1017] rounded-md shadow-md space-y-1">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-zinc-400">Aggregated Flows</span>
            <span className="text-base font-bold font-mono text-zinc-100 tabular-nums">{flowSummary ? formatNumber(flowSummary.flows) : "---"}</span>
          </div>
          <div className="p-3.5 border border-zinc-800/80 bg-[#0e1017] rounded-md shadow-md space-y-1">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-zinc-400">Latest Flow Timestamp</span>
            <span className="text-[11.5px] font-bold font-mono text-zinc-200 block truncate mt-1">{flowSummary?.latest_seen ? formatTime(flowSummary.latest_seen) : flowSummary?.reason || "No sample"}</span>
          </div>
        </div>

        <div className="border border-zinc-800/80 bg-[#0e1017] rounded-md p-3.5 shadow-md space-y-2">
          <div className="flex items-center gap-2 border-b border-zinc-800/80 pb-2">
            <Network_2 size={13} className="text-blue-400" />
            <span className="text-[11px] font-bold text-zinc-200 tracking-tight">Top Destination Flow Aggregates</span>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {(flowSummary?.top_destinations || []).length === 0 ? (
              <span className="text-[10px] font-medium text-zinc-500">No flow aggregates recorded for this NAS window.</span>
            ) : flowSummary?.top_destinations.map(peer => (
              <span key={peer.ip} className="px-2.5 py-1 text-[10px] font-bold font-mono text-zinc-200 bg-[#14161d] border border-zinc-700/60 rounded shadow-sm hover:border-emerald-500/40 transition-colors">
                {peer.ip} <span className="text-zinc-500">/</span> <span className="text-emerald-400">{formatBytes(peer.bytes)}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Throughput & SLA Analytics Chart Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
          <div className="flex items-center gap-2">
            <Activity size={14} className="text-emerald-400" />
            <h4 className="text-[12px] font-bold text-zinc-100 tracking-tight">Throughput &amp; SLA Volume Analytics</h4>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/25 rounded">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[9.5px] font-bold font-mono text-emerald-400 uppercase tracking-wider">Live Telemetry</span>
          </div>
        </div>
        <div className="bg-[#0e1017] border border-zinc-800/80 p-5 rounded-md shadow-lg">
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
