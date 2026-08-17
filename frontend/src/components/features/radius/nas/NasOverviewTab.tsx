// [2026-07-30] Antigravity
// CHANGE  : Fixed Radix Tooltip rendering using TooltipPortal, z-[9999], and button trigger in NasOverviewTab.
// REASON  : User reported "tidkak ada tooltip nya". Tooltips inside Radix Dialog require TooltipPortal and z-[9999] elevation to render above dialog backdrop.
// IMPACT  : NAS Detail Overview tab tooltips visibility and hover responsiveness.
// REF     : NAS-DETAIL-TOOLTIP-PORTAL-FIX-2026-07-30

"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { RecentlyViewed, ArrowDownLeft, ArrowUpRight, BareMetalServer, Activity, Network_2 } from "@carbon/icons-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  TooltipPortal,
} from "@/components/ui/Tooltip";
import {
  formatThroughput,
} from "./nas-inventory.utils";
import { formatTime } from "@/lib/formatters";
import type { NasRow } from "../nas-inventory.types";
import type { NasTelemetryChannel } from "@/types";

// ─── Compact Technical Row Component ───────────────────────────────────────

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
    <div className="flex min-h-[30px] items-center justify-between rounded border-b border-zinc-800/40 py-1 px-1.5 last:border-0 hover:bg-zinc-900/40 transition-colors select-none">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="text-[10.5px] font-medium text-zinc-400 tracking-tight truncate">{label}</span>
        {tooltip && (
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center justify-center w-3.5 h-3.5 text-[8.5px] font-bold font-mono text-zinc-400 bg-zinc-800/80 border border-zinc-700/60 rounded-full hover:text-emerald-400 hover:border-emerald-500/50 hover:bg-emerald-500/10 cursor-help transition-all select-none shrink-0"
                aria-label={`Tooltip info for ${label}`}
              >
                ?
              </button>
            </TooltipTrigger>
            <TooltipPortal>
              <TooltipContent side="top" sideOffset={6} className="bg-[#14161d] border border-zinc-700/80 shadow-2xl z-[9999] p-2.5 max-w-[240px] pointer-events-none">
                <p className="text-[10px] leading-snug text-zinc-200">{tooltip}</p>
              </TooltipContent>
            </TooltipPortal>
          </Tooltip>
        )}
      </div>
      <div className="flex items-center justify-end shrink-0 pl-2">
        <span
          className={cn(
            "text-[10.5px] font-bold tabular-nums whitespace-nowrap text-right",
            status === "success" && "text-emerald-400",
            status === "warning" && "text-amber-400",
            status === "danger" && "text-rose-400",
            !status && "text-zinc-100"
          )}
        >
          {value}
        </span>
      </div>
    </div>
  );
}

// ─── Compact Telemetry Channel Badge ───────────────────────────────────────

function TelemetryChannelBadge({
  label,
  subtext,
  tooltip,
  channel,
}: {
  label: string;
  subtext: string;
  tooltip: string;
  channel?: NasTelemetryChannel;
}) {
  const state = channel?.state || "inactive";
  const isHealthy = state === "healthy";
  const isWarning = state === "degraded" || state === "stale";
  const isInactive = state === "inactive" || state === "unknown";

  return (
    <Tooltip delayDuration={0}>
      <TooltipTrigger asChild>
        <div className="flex items-center justify-between px-3 py-2 rounded border border-zinc-800/80 bg-[#0a0b0e] hover:border-zinc-700 hover:bg-[#12141d] transition-all select-none group cursor-help">
          <div className="flex items-center gap-2 min-w-0">
            <div className={cn(
              "w-1.5 h-1.5 rounded-full shrink-0",
              isHealthy && "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.6)]",
              isWarning && "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.6)]",
              isInactive && "bg-zinc-600"
            )} />
            <div className="flex flex-col">
              <span className="text-[10.5px] font-bold text-zinc-200 tracking-tight group-hover:text-zinc-100 transition-colors leading-none">
                {label}
              </span>
              <span className="text-[8.5px] font-medium text-zinc-500 leading-none mt-1 truncate">
                {subtext}
              </span>
            </div>
          </div>

          <span className={cn(
            "px-1.5 py-0.5 rounded text-[8.5px] font-mono font-bold tracking-wider uppercase border transition-colors shrink-0 ml-2",
            isHealthy && "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
            isWarning && "text-amber-400 bg-amber-500/10 border-amber-500/25",
            isInactive && "text-zinc-400 bg-zinc-800/40 border-zinc-700/40"
          )}>
            {state}
          </span>
        </div>
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent side="top" sideOffset={6} className="bg-[#14161d] border border-zinc-700/80 shadow-2xl z-[9999] p-2.5 max-w-[240px] pointer-events-none">
          <p className="text-[10px] leading-snug text-zinc-200">{tooltip}</p>
        </TooltipContent>
      </TooltipPortal>
    </Tooltip>
  );
}

// ─── Overview Tab Props ─────────────────────────────────────────────────────

interface NasOverviewTabProps {
  liveNas: NasRow;
  zabbixIntegration: { value: string; status?: "success" | "warning" | "danger"; tooltip?: string };
  snmpChannel?: NasTelemetryChannel;
  snmpLastSample: string;
  snmpPollDuration: string;
  snmpReason: string;
  refreshMode: '30' | '45' | '60';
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
  refreshMode: _refreshMode,
  trafficIntelligence,
}: NasOverviewTabProps) {
  const telemetryChannels = liveNas.telemetry_channels;

  return (
    <TooltipProvider delayDuration={0}>
      <div className="space-y-3.5 pb-4">
        {/* Top Banner: Telemetry Channels (Compact 5-Column Grid) */}
        <div className="bg-[#0e1017] border border-zinc-800/80 rounded-md p-3 space-y-2 shadow-md">
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
            <div className="flex items-center gap-2">
              <Activity size={13} className="text-emerald-400" />
              <span className="text-[11px] font-bold text-zinc-100 tracking-tight">Active Telemetry Channels</span>
            </div>
            <span className="text-[9px] font-mono text-zinc-500">5 channels monitored</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <TelemetryChannelBadge 
              label="SNMP" 
              subtext={`Port ${liveNas.snmp_port || 161} · ${liveNas.snmp_version?.toUpperCase() || 'V2C'}`}
              tooltip="SNMP channel querying system resources, hardware health, and interface traffic statistics."
              channel={snmpChannel} 
            />
            <TelemetryChannelBadge 
              label="ICMP Ping" 
              subtext={typeof liveNas.latency_ms === 'number' ? `${liveNas.latency_ms.toFixed(2)}ms RTT` : 'ICMP Active'}
              tooltip="ICMP echo probe channel measuring L3 network reachability and packet round-trip time."
              channel={telemetryChannels?.icmp} 
            />
            <TelemetryChannelBadge 
              label="Flow / Traffic" 
              subtext={formatThroughput(trafficIntelligence.ingressBps + trafficIntelligence.egressBps)}
              tooltip="NetFlow/sFlow telemetry stream aggregating active subscriber data throughput."
              channel={telemetryChannels?.flow} 
            />
            <TelemetryChannelBadge 
              label="DNS Resolver" 
              subtext="Local UDP 53"
              tooltip="DNS resolution health probe channel for local domain queries."
              channel={telemetryChannels?.dns} 
            />
            <TelemetryChannelBadge 
              label="RADIUS Engine" 
              subtext={`Port ${liveNas.ports || 1812} · ${liveNas.active_sessions || 0} active`}
              tooltip="RADIUS authentication and accounting service channel handling subscriber sessions."
              channel={telemetryChannels?.radius} 
            />
          </div>
        </div>

        {/* Main Multi-Column Grid: Node Identity, System Hardware & Polling Engine */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {/* Column 1: Node Identity & Operational State */}
          <div className="bg-[#0e1017] border border-zinc-800/80 rounded-md p-3 space-y-2 shadow-md flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 border-b border-zinc-800/80 pb-2 mb-1">
                <BareMetalServer size={13} className="text-emerald-400" />
                <span className="text-[11px] font-bold text-zinc-100 tracking-tight">Node Identity &amp; State</span>
              </div>
              <div className="space-y-0.5">
                <TechnicalRow
                  label="Connection State"
                  value={liveNas.is_online ? "Connected" : liveNas.is_enabled ? "Ping Failed" : "Offline"}
                  status={liveNas.is_online ? "success" : liveNas.is_enabled ? "danger" : "warning"}
                  tooltip="Live connectivity state derived from ICMP ping responses and SNMP probe status."
                />
                <TechnicalRow 
                  label="Operational Mode" 
                  value={liveNas.is_enabled ? "Provisioned" : "Disabled"} 
                  status={liveNas.is_enabled ? "success" : "danger"} 
                  tooltip="Provisioned means RADIUS authentication & accounting is enabled for this NAS."
                />
                <TechnicalRow 
                  label="Identity IP" 
                  value={liveNas.nasname} 
                  tooltip="Primary IP address or FQDN used to identify and communicate with this NAS."
                />
                <TechnicalRow 
                  label="Vendor Profile" 
                  value={liveNas.vendor || "Generic"} 
                  tooltip="Hardware dictionary profile used for parsing vendor-specific RADIUS attributes (VSAs)."
                />
                <TechnicalRow 
                  label="Node Uptime" 
                  value={liveNas.uptime_human || "0s"} 
                  tooltip="Total continuous system uptime reported by kernel sysUpTime."
                />
                <TechnicalRow 
                  label="Last Telemetry" 
                  value={liveNas.last_seen ? formatTime(liveNas.last_seen) : "---"} 
                  tooltip="Timestamp of the most recent telemetry sample received from this NAS."
                />
              </div>
            </div>
          </div>

          {/* Column 2: Hardware & System Resources */}
          <div className="bg-[#0e1017] border border-zinc-800/80 rounded-md p-3 space-y-2 shadow-md flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 border-b border-zinc-800/80 pb-2 mb-1">
                <Activity size={13} className="text-blue-400" />
                <span className="text-[11px] font-bold text-zinc-100 tracking-tight">Hardware &amp; System Health</span>
              </div>
              <div className="space-y-0.5">
                <TechnicalRow
                  label="CPU Commitment"
                  value={typeof liveNas.cpu_percent === "number" ? `${liveNas.cpu_percent.toFixed(1)}%` : "No Data"}
                  status={typeof liveNas.cpu_percent !== "number" ? undefined : liveNas.cpu_percent > 80 ? "danger" : liveNas.cpu_percent > 50 ? "warning" : "success"}
                  tooltip="Current CPU processing load percentage reported by SNMP host resource agent."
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
                  tooltip="Percentage of physical RAM allocated on this router."
                />
                <TechnicalRow
                  label="Storage Commitment"
                  value={typeof liveNas.storage_percent === "number" ? `${liveNas.storage_percent.toFixed(1)}%` : "No Data"}
                  status={typeof liveNas.storage_percent !== "number" ? undefined : liveNas.storage_percent > 90 ? "danger" : liveNas.storage_percent > 75 ? "warning" : "success"}
                  tooltip="Percentage of system storage/flash partition utilized."
                />
                <TechnicalRow 
                  label="Active Sessions" 
                  value={String(liveNas.active_sessions || 0)} 
                  tooltip="Total concurrent active subscriber sessions (PPPoE/Hotspot) on this NAS."
                />
                <TechnicalRow 
                  label="Network Latency" 
                  value={typeof liveNas.latency_ms === "number" ? `${liveNas.latency_ms.toFixed(3)}ms` : "---"} 
                  tooltip="Round-Trip Time (RTT) latency of ICMP probes sent to this NAS."
                />
              </div>
            </div>
          </div>

          {/* Column 3: Telemetry Engine & Integration */}
          <div className="bg-[#0e1017] border border-zinc-800/80 rounded-md p-3 space-y-2 shadow-md flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2 mb-1">
                <div className="flex items-center gap-2">
                  <Network_2 size={13} className="text-emerald-400" />
                  <span className="text-[11px] font-bold text-zinc-100 tracking-tight">Telemetry &amp; Polling Engine</span>
                </div>
                <span className="text-[8.5px] font-mono font-bold px-1.5 py-0.5 rounded border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 uppercase">
                  {liveNas.snmp_version?.toUpperCase() || "V2C"}
                </span>
              </div>
              <div className="space-y-0.5">
                <TechnicalRow 
                  label="Polling Engine" 
                  value="Rust Engine" 
                  status="success" 
                  tooltip="High-performance Rust telemetry engine executing asynchronous background queries."
                />
                <TechnicalRow
                  label="SNMP Freshness"
                  value={snmpChannel?.state || "unknown"}
                  status={snmpChannel?.state === "healthy" ? "success" : snmpChannel?.state === "stale" || snmpChannel?.state === "degraded" ? "warning" : "danger"}
                  tooltip="Rust SNMP channel state derived from latest successful sample."
                />
                <TechnicalRow 
                  label="Last SNMP Sample" 
                  value={snmpLastSample} 
                  status={snmpChannel?.last_seen ? "success" : "warning"} 
                  tooltip="Timestamp of the latest successful SNMP response received."
                />
                <TechnicalRow
                  label="SNMP Poll Duration"
                  value={snmpPollDuration}
                  status={liveNas.snmp_poll_latency_ms ? "success" : "warning"}
                  tooltip="Latency duration required to complete the latest SNMP poll request."
                />
                <TechnicalRow 
                  label="SNMP Reason" 
                  value={snmpReason} 
                  status={snmpReason === "healthy" ? "success" : "warning"} 
                  tooltip="Diagnostic health reason code reported by the SNMP collector."
                />
                <TechnicalRow 
                  label="Zabbix Integration" 
                  value={zabbixIntegration.value} 
                  status={zabbixIntegration.status} 
                  tooltip={zabbixIntegration.tooltip || "Integration link state with the Zabbix monitoring system."} 
                />
              </div>
            </div>
          </div>
        </div>

        {/* Traffic Intelligence Bar (Compact 2-Column Throughput Card) */}
        <div className="bg-[#0e1017] border border-zinc-800/80 rounded-md p-3 space-y-2 shadow-md">
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span className="text-[11px] font-bold text-zinc-100 tracking-tight">Traffic Intelligence &amp; Throughput</span>
              <span className="text-[8.5px] font-bold font-mono tracking-wider text-zinc-400 border border-zinc-800 bg-zinc-900/80 rounded px-1.5 py-0.5 uppercase">{trafficIntelligence.sourceLabel}</span>
            </div>
            {liveNas.last_seen && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 bg-[#14161d] border border-zinc-800/80 rounded">
                <RecentlyViewed size={10} className="text-zinc-400" />
                <span className="text-[9px] font-bold text-zinc-400">Updated {format(new Date(liveNas.last_seen), "HH:mm:ss")}</span>
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-0.5">
            <div className="p-3 bg-[#0a0b0e] border border-zinc-800/80 rounded group hover:border-emerald-500/30 transition-all flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
                  <ArrowDownLeft size={16} />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-zinc-400 tracking-tight">{trafficIntelligence.ingressLabel}</span>
                  <span className="text-[9px] font-medium text-zinc-500 truncate max-w-[180px]">{trafficIntelligence.sourceDetail}</span>
                </div>
              </div>
              <div className="text-xl font-bold font-mono text-emerald-400 tabular-nums tracking-tight pl-2">
                {formatThroughput(trafficIntelligence.ingressBps)}
              </div>
            </div>

            <div className="p-3 bg-[#0a0b0e] border border-zinc-800/80 rounded group hover:border-blue-500/30 transition-all flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded bg-blue-500/10 border border-blue-500/20 text-blue-400 shrink-0">
                  <ArrowUpRight size={16} />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-zinc-400 tracking-tight">{trafficIntelligence.egressLabel}</span>
                  <span className="text-[9px] font-medium text-zinc-500 truncate max-w-[180px]">{trafficIntelligence.sourceDetail}</span>
                </div>
              </div>
              <div className="text-xl font-bold font-mono text-blue-400 tabular-nums tracking-tight pl-2">
                {formatThroughput(trafficIntelligence.egressBps)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
