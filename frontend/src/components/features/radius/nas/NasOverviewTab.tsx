// [2026-07-27] Extracted from NasDetailModal.tsx for maintainability.
// Overview tab: connection state, telemetry channels, system resources,
// SNMP integration status, and traffic intelligence.

"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { RecentlyViewed, ArrowDownLeft, ArrowUpRight } from "@carbon/icons-react";
import {
 Tooltip,
 TooltipContent,
 TooltipProvider,
 TooltipTrigger,
} from "@/components/ui/Tooltip";
import {
 formatThroughput,
 getTrafficDirectionLabels,
} from "./nas-inventory.utils";
import { formatTime } from "@/lib/formatters";
import type { NasRow } from "../nas-inventory.types";

// ─── Shared sub-components (moved from NasDetailModal) ─────────────────────

function TechnicalRow({
 label,
 value,
 status,
 tooltip,
}: {
 label: string;
 value: string;
 status?: "success" | "warning" | "danger";
 tooltip?: string;
}) {
 return (
  <div className="group/row flex min-h-[48px] items-start justify-between rounded border-b border-zinc-900/50 py-3 last:border-0">
   <span className="text-[11px] font-bold text-zinc-500 tracking-tight pt-0.5">{label}</span>
   <div className="flex items-center gap-2 max-w-[65%] text-right">
    {tooltip && (
     <TooltipProvider>
      <Tooltip>
       <TooltipTrigger asChild>
        <span className="text-[10px] text-zinc-600 cursor-help">?</span>
       </TooltipTrigger>
       <TooltipContent>
        <p className="text-[10px] max-w-[200px]">{tooltip}</p>
       </TooltipContent>
      </Tooltip>
     </TooltipProvider>
    )}
    <span
     className={cn(
      "text-[11px] font-semibold tabular-nums text-right max-w-[65%] leading-relaxed",
      status === "success" && "text-emerald-400",
      status === "warning" && "text-amber-400",
      status === "danger" && "text-red-400",
      !status && "text-zinc-200"
     )}
    >
     {value}
    </span>
   </div>
  </div>
 );
}

function TelemetryChannelPlate({
 label,
 channel,
}: {
 label: string;
 channel?: { state: string; last_seen?: string; reason?: string };
}) {
 const stateColor =
  channel?.state === "healthy"
   ? "text-emerald-400 border-emerald-500/20 bg-emerald-500/5"
   : channel?.state === "degraded" || channel?.state === "stale"
   ? "text-amber-400 border-amber-500/20 bg-amber-500/5"
   : "text-zinc-500 border-zinc-800 bg-zinc-900/50";

 return (
  <div className={cn("p-2 rounded border text-center", stateColor)}>
   <span className="block text-[8px] font-bold tracking-widest uppercase">{label}</span>
   <span className="block text-[9px] font-semibold mt-0.5">{channel?.state || "no data"}</span>
  </div>
 );
}

// ─── Overview Tab Props ─────────────────────────────────────────────────────

interface NasOverviewTabProps {
 liveNas: NasRow & {
  uptime_human?: string;
  last_seen?: string;
  vendor?: string;
  cpu_percent?: number;
  cpu_temperature?: number;
  memory_percent?: number;
  storage_percent?: number;
  active_sessions?: number;
  latency_ms?: number;
  packet_loss?: number;
  availability_pct?: number;
  snmp_version?: string;
  snmp_port?: number;
  snmp_security_name?: string;
  snmp_auth_protocol?: string;
  snmp_priv_protocol?: string;
  snmp_poll_latency_ms?: number;
  community?: string;
  has_secret?: boolean;
  telemetry_channels?: Record<string, { state: string; last_seen?: string; reason?: string }>;
 };
 zabbixIntegration: { value: string; status?: "success" | "warning" | "danger"; tooltip?: string };
 snmpChannel?: { state: string; last_seen?: string; reason?: string };
 snmpLastSample: string;
 snmpPollDuration: string;
 snmpReason: string;
 refreshMode: number;
 trafficIntelligence: {
  ingressBps: number;
  egressBps: number;
  ingressLabel: string;
  egressLabel: string;
  sourceLabel: string;
  sourceDetail: string;
 };
}

// ─── Overview Tab Component ─────────────────────────────────────────────────

export function NasOverviewTab({
 liveNas,
 zabbixIntegration,
 snmpChannel,
 snmpLastSample,
 snmpPollDuration,
 snmpReason,
 refreshMode,
 trafficIntelligence,
}: NasOverviewTabProps) {
 const snmpChannelData = liveNas.telemetry_channels?.snmp;

 return (
  <div className="space-y-6 pb-6">
   {/* Connection & Operational State */}
   <div className="grid grid-cols-2 gap-x-12 gap-y-2">
    <TechnicalRow
     label="Connection State"
     value={liveNas.is_online ? "Connected" : liveNas.is_enabled ? "Ping Failed" : "Offline"}
     status={liveNas.is_online ? "success" : liveNas.is_enabled ? "danger" : "warning"}
    />
    <TechnicalRow label="Operational Mode" value={liveNas.is_enabled ? "Provisioned" : "Disabled"} status={liveNas.is_enabled ? "success" : "danger"} />
    <TechnicalRow label="Node Uptime" value={liveNas.uptime_human || "0s"} />
    <TechnicalRow label="Telemetry Seen" value={liveNas.last_seen ? formatTime(liveNas.last_seen) : "---"} />
    <TechnicalRow label="Identity IP" value={liveNas.nasname} />
    <TechnicalRow label="Infrastructure Vendor" value={liveNas.vendor || "Generic"} />
   </div>

   {/* Telemetry Channels */}
   <div className="space-y-2 pt-4 border-t border-zinc-900">
    <span className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Telemetry Channels</span>
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
     <TelemetryChannelPlate label="SNMP" channel={snmpChannelData?.snmp} />
     <TelemetryChannelPlate label="ICMP" channel={snmpChannelData?.icmp} />
     <TelemetryChannelPlate label="Flow" channel={snmpChannelData?.flow} />
     <TelemetryChannelPlate label="DNS" channel={snmpChannelData?.dns} />
     <TelemetryChannelPlate label="RADIUS" channel={snmpChannelData?.radius} />
    </div>
   </div>

   {/* System Resources */}
   <div className="grid grid-cols-2 gap-x-12 gap-y-2 pt-4 border-t border-zinc-900">
    <TechnicalRow
     label="CPU Commitment"
     value={typeof liveNas.cpu_percent === "number" ? `${liveNas.cpu_percent.toFixed(1)}%` : "No Data"}
     status={typeof liveNas.cpu_percent !== "number" ? undefined : liveNas.cpu_percent > 80 ? "danger" : liveNas.cpu_percent > 50 ? "warning" : "success"}
    />
    <TechnicalRow
     label="Core Temperature"
     value={(liveNas.cpu_temperature !== undefined && liveNas.cpu_temperature !== null && liveNas.cpu_temperature !== 0)
      ? `${liveNas.cpu_temperature}°C (${(liveNas.cpu_temperature || 0) > 75 ? "Critical" : (liveNas.cpu_temperature || 0) > 60 ? "High" : "Optimal"})`
      : "No Data"}
     status={(liveNas.cpu_temperature || 0) > 75 ? "danger" : (liveNas.cpu_temperature || 0) > 60 ? "warning" : "success"}
     tooltip="CPU hardware thermal state. Optimal: <60°C, High: 60-75°C, Critical: >75°C."
    />
    <TechnicalRow
     label="Memory Commitment"
     value={typeof liveNas.memory_percent === "number" ? `${liveNas.memory_percent.toFixed(1)}%` : "No Data"}
     status={typeof liveNas.memory_percent !== "number" ? undefined : liveNas.memory_percent > 90 ? "danger" : liveNas.memory_percent > 70 ? "warning" : "success"}
    />
    <TechnicalRow
     label="Storage Commitment"
     value={typeof liveNas.storage_percent === "number" ? `${liveNas.storage_percent.toFixed(1)}%` : "No Data"}
     status={typeof liveNas.storage_percent !== "number" ? undefined : liveNas.storage_percent > 90 ? "danger" : liveNas.storage_percent > 75 ? "warning" : "success"}
    />
   </div>

   {/* Session & Latency */}
   <div className="grid grid-cols-2 gap-x-12 pt-4 border-t border-zinc-900">
    <TechnicalRow label="Active Sessions" value={String(liveNas.active_sessions || 0)} />
    <TechnicalRow label="Network Latency" value={typeof liveNas.latency_ms === "number" ? `${liveNas.latency_ms.toFixed(3)}ms` : "---"} />
    {typeof liveNas.packet_loss === "number" && (
     <TechnicalRow
      label="Packet Loss"
      value={`${liveNas.packet_loss.toFixed(1)}%`}
      status={liveNas.packet_loss > 5 ? "danger" : liveNas.packet_loss > 1 ? "warning" : "success"}
     />
    )}
    {typeof liveNas.availability_pct === "number" && (
     <TechnicalRow
      label="SLA Availability"
      value={`${liveNas.availability_pct.toFixed(2)}%`}
      status={liveNas.availability_pct < 99 ? "danger" : liveNas.availability_pct < 99.9 ? "warning" : "success"}
     />
    )}
   </div>

   {/* SNMP Integration */}
   <div className="space-y-2 pt-4 border-t border-zinc-900">
    <div className="flex items-center justify-between mb-1">
     <span className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Telemetry &amp; Integration</span>
     <span className={cn(
      "text-[8px] font-semibold tracking-widest px-2 py-0.5 rounded border",
      liveNas.snmp_version === "v3"
       ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
       : "text-zinc-500 bg-zinc-800/50 border-zinc-700/30"
     )}>
      {liveNas.snmp_version?.toUpperCase() || "v2c"}
     </span>
    </div>
    <div className="grid grid-cols-2 gap-x-12">
     <TechnicalRow label="SNMP Port" value={String(liveNas.snmp_port || 161)} />
     <TechnicalRow label="Polling Engine" value="Rust Engine" status="success" />
     <TechnicalRow
      label="SNMP Freshness"
      value={snmpChannelData?.state || "unknown"}
      status={snmpChannelData?.state === "healthy" ? "success" : snmpChannelData?.state === "stale" || snmpChannelData?.state === "degraded" ? "warning" : "danger"}
      tooltip="Rust SNMP channel state derived from the latest successful sample and poll reason."
     />
     <TechnicalRow label="Last SNMP Sample" value={snmpLastSample} status={snmpChannelData?.last_seen ? "success" : "warning"} />
     <TechnicalRow
      label="SNMP Poll Duration"
      value={snmpPollDuration}
      status={liveNas.snmp_poll_latency_ms ? "success" : "warning"}
      tooltip="Rust SNMP request duration. ICMP latency is shown separately as Network Latency."
     />
     <TechnicalRow label="SNMP Reason" value={snmpReason} status={snmpReason === "healthy" ? "success" : "warning"} />
     <TechnicalRow
      label="Detail Refresh"
      value={`${refreshMode}s`}
      status="success"
      tooltip="Frontend query refresh interval for this modal."
     />
     {liveNas.snmp_version === "v3" && (
      <>
       <TechnicalRow label="Security Name" value={liveNas.snmp_security_name || "Not Set"} status={liveNas.snmp_security_name ? undefined : "danger"} tooltip="SNMPv3 USM Username" />
       <TechnicalRow label="Auth Protocol" value={liveNas.snmp_auth_protocol || "Not Set"} status={liveNas.snmp_auth_protocol ? "success" : "danger"} />
       <TechnicalRow label="Privacy Protocol" value={liveNas.snmp_priv_protocol || "Not Set"} status={liveNas.snmp_priv_protocol ? "success" : "danger"} />
      </>
     )}
     {liveNas.snmp_version !== "v3" && (
      <TechnicalRow
       label="Community String"
       value={liveNas.community ? "------" : "Not Set"}
       status={liveNas.community ? undefined : "warning"}
       tooltip="SNMP v1/v2c community string - masked for security"
      />
     )}
     <TechnicalRow label="Zabbix Integration" value={zabbixIntegration.value} status={zabbixIntegration.status} tooltip={zabbixIntegration.tooltip} />
    </div>
   </div>

   {/* Traffic Intelligence */}
   <div className="space-y-4 pt-4 border-t border-zinc-900">
    <div className="flex items-center justify-between mb-1">
     <div className="flex items-center gap-2">
      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
      <span className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Traffic Intelligence</span>
      <span className="text-[8px] font-bold tracking-widest text-zinc-500 border border-zinc-800 bg-zinc-900/60 rounded px-1.5 py-0.5 uppercase">{trafficIntelligence.sourceLabel}</span>
     </div>
     {liveNas.last_seen && (
      <div className="flex items-center gap-1.5 px-2 py-0.5 bg-zinc-900 border border-zinc-800 rounded">
       <RecentlyViewed size={10} className="text-zinc-500" />
       <span className="text-[9px] font-bold text-zinc-500">Updated {format(new Date(liveNas.last_seen), "HH:mm:ss")}</span>
      </div>
     )}
    </div>
    <div className="text-[9px] font-medium text-zinc-600 mb-3">{trafficIntelligence.sourceDetail}</div>
    <div className="grid grid-cols-2 gap-4">
     <div className="p-4 bg-black/40 border border-zinc-900 rounded group hover:border-emerald-500/20 transition-all relative overflow-hidden">
      <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-20 transition-opacity">
       <ArrowDownLeft size={24} className="text-emerald-500" />
      </div>
      <div className="flex items-center justify-between mb-2">
       <span className="text-[10px] font-bold text-zinc-500 tracking-tight">{trafficIntelligence.ingressLabel}</span>
      </div>
      <div className="text-2xl font-semibold text-zinc-100 tabular-nums tracking-tight">
       {formatThroughput(trafficIntelligence.ingressBps)}
      </div>
     </div>
     <div className="p-4 bg-black/40 border border-zinc-900 rounded group hover:border-blue-500/20 transition-all relative overflow-hidden">
      <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-20 transition-opacity">
       <ArrowUpRight size={24} className="text-blue-500" />
      </div>
      <div className="flex items-center justify-between mb-2">
       <span className="text-[10px] font-bold text-zinc-500 tracking-tight">{trafficIntelligence.egressLabel}</span>
      </div>
      <div className="text-2xl font-semibold text-zinc-100 tabular-nums tracking-tight">
       {formatThroughput(trafficIntelligence.egressBps)}
      </div>
     </div>
    </div>
   </div>
  </div>
 );
}
