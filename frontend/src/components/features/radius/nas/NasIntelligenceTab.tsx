// [2026-07-27] Extracted from NasDetailModal.tsx for maintainability.
// Intelligence tab: session analytics, flow summary, traffic trend chart.

"use client";

import React from "react";
import { apiFetch } from "@/lib/api-client";
import { formatTime } from "@/lib/formatters";
import { TrafficTrendChart } from "@/components/widgets/analytics/TrafficTrendChart";
import type { NasRow } from "../nas-inventory.types";

function formatBytes(bytes: number): string {
 if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
 if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
 if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
 return `${bytes} B`;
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
  latest_seen?: string;
  reason?: string;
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
  <div className="space-y-8 pb-6">
   {/* Session Analytics Cards */}
   <div className="grid grid-cols-4 gap-4 p-4 bg-black/40 border border-zinc-900 rounded">
    <div className="space-y-1">
     <span className="text-[9px] font-semibold text-zinc-500 tracking-tight block">Total Auth Sessions</span>
     <span className="text-sm font-semibold text-zinc-200 tabular-nums">{analytics?.total_sessions?.toLocaleString() || "---"}</span>
    </div>
    <div className="space-y-1">
     <span className="text-[9px] font-semibold text-zinc-500 tracking-tight block">Cumulative Identities</span>
     <span className="text-sm font-semibold text-zinc-200 tabular-nums">{analytics?.unique_users?.toLocaleString() || "---"}</span>
    </div>
    <div className="space-y-1">
     <span className="text-[9px] font-semibold text-zinc-500 tracking-tight block">Policy Success</span>
     <span className="text-sm font-semibold text-emerald-500 tabular-nums">{coaMetrics ? `${coaMetrics.success_rate.toFixed(1)}%` : "---"}</span>
    </div>
    <div className="space-y-1">
     <span className="text-[9px] font-semibold text-zinc-500 tracking-tight block">Avg CoA Latency</span>
     <span className="text-sm font-semibold text-zinc-300 tabular-nums">{coaMetrics ? `${coaMetrics.avg_latency_ms.toFixed(0)}ms` : "---"}</span>
    </div>
   </div>

   {/* Rust Flow Summary */}
   <div className="space-y-4">
    <div className="flex items-center justify-between px-1">
     <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Rust Flow Summary</h4>
     <a
      href={`/traffic?nas=${encodeURIComponent(liveNas.nasname)}`}
      className="text-[9px] font-semibold text-sky-400 hover:text-sky-300"
     >
      Traffic drilldown
     </a>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
     <div className="p-3 border border-zinc-900 bg-black/30 rounded">
      <span className="block text-[8px] font-semibold text-zinc-600">Window bytes</span>
      <span className="text-sm font-semibold text-zinc-100 tabular-nums">{flowSummary ? formatBytes(flowSummary.bytes) : "---"}</span>
     </div>
     <div className="p-3 border border-zinc-900 bg-black/30 rounded">
      <span className="block text-[8px] font-semibold text-zinc-600">Aggregated flows</span>
      <span className="text-sm font-semibold text-zinc-100 tabular-nums">{flowSummary?.flows.toLocaleString() || "---"}</span>
     </div>
     <div className="p-3 border border-zinc-900 bg-black/30 rounded">
      <span className="block text-[8px] font-semibold text-zinc-600">Latest flow</span>
      <span className="text-[10px] font-semibold text-zinc-300">{flowSummary?.latest_seen ? formatTime(flowSummary.latest_seen) : flowSummary?.reason || "No sample"}</span>
     </div>
    </div>
    <div className="border border-zinc-900 bg-black/30 rounded p-3">
     <span className="block text-[8px] font-semibold text-zinc-600 mb-2">Top destinations</span>
     <div className="flex flex-wrap gap-1.5">
      {(flowSummary?.top_destinations || []).length === 0 ? (
       <span className="text-[9px] font-bold text-zinc-500">No flow aggregate for this NAS window.</span>
      ) : flowSummary?.top_destinations.map(peer => (
       <span key={peer.ip} className="px-2 py-1 text-[9px] font-bold text-zinc-300 bg-zinc-900/60 border border-zinc-800 rounded">
        {peer.ip} / {formatBytes(peer.bytes)}
       </span>
      ))}
     </div>
    </div>
   </div>

   {/* Traffic Trend Chart */}
   <div className="space-y-4">
    <div className="flex items-center justify-between px-1">
     <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Throughput & SLA Analytics</h4>
     <div className="flex items-center gap-2 px-2 py-0.5 bg-emerald-500/5 border border-emerald-500/10 rounded">
      <div className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse" />
      <span className="text-[9px] font-semibold text-emerald-500/80 tracking-tight">Live Telemetry</span>
     </div>
    </div>
    <div className="bg-black/40 border border-zinc-900 p-6 rounded">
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
