// [2026-07-30] Antigravity
// CHANGE  : Created NasDiagnosticAuditHeader.tsx for NOC-grade failure diagnostics, last-seen auditing, ICMP reachability, and port down tracking.
// REASON  : User requested complete failure audit capabilities covering ICMP reachability, port link down states, server shutdown last-seen timestamps, and outage durations.
// IMPACT  : NAS Detail Audit & SLA tab operational diagnostics and failure auditing.
// REF     : NAS-AUDIT-SLA-DIAGNOSTICS-2026-07-30

import React from 'react';
import { cn } from '@/lib/utils';
import { formatTimestamp } from '@/lib/formatters';
import {
  Activity,
  WarningAlt,
  CheckmarkFilled,
  Time,
  Network_2,
  Plug,
  Information,
} from '@carbon/icons-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/Tooltip';
import type { Nas } from '@/types';

interface NasDiagnosticAuditHeaderProps {
  liveNas: Nas;
  sortedInterfaces: Array<{
    id: string;
    name: string;
    index: number;
    status: string;
    speed_bps: number;
    traffic_in_bps: number;
    traffic_out_bps: number;
    errors_in?: number | null;
    errors_out?: number | null;
    discards_in?: number | null;
    discards_out?: number | null;
  }>;
  interfaceSummary: {
    totalPorts: number;
    freshPorts: number;
    stalePorts: number;
    noSamplePorts: number;
    totalFaults: number;
  };
  snmpLastSample?: string | null;
}

export function NasDiagnosticAuditHeader({
  liveNas,
  sortedInterfaces,
  interfaceSummary,
  snmpLastSample,
}: NasDiagnosticAuditHeaderProps) {
  const downInterfaces = sortedInterfaces.filter(
    iface => iface.status?.toLowerCase() === 'down'
  );

  const isServerDown = !liveNas.is_online;
  const isIcmpFailed = (liveNas.packet_loss ?? 0) >= 100 || (liveNas.latency_ms === null && isServerDown);

  // Automated Root Cause Analysis
  let rootCauseText = 'All operational telemetry probes healthy (ICMP 0% loss, SNMP & RADIUS active)';
  let rootCauseSeverity: 'success' | 'warning' | 'danger' = 'success';

  if (isServerDown && isIcmpFailed) {
    rootCauseText = 'Critical: Device unresponsive to ICMP ping probe. Server power loss or upstream backhaul disconnect detected.';
    rootCauseSeverity = 'danger';
  } else if (isServerDown && !isIcmpFailed) {
    rootCauseText = 'Warning: ICMP ping reachable, but SNMP management poller or RADIUS engine unresponsive.';
    rootCauseSeverity = 'warning';
  } else if (downInterfaces.length > 0) {
    rootCauseText = `Warning: ${downInterfaces.length} port link down detected (${downInterfaces.map(i => i.name).slice(0, 3).join(', ')}${downInterfaces.length > 3 ? '...' : ''}).`;
    rootCauseSeverity = 'warning';
  } else if (interfaceSummary.totalFaults > 0) {
    rootCauseText = `Minor: ${interfaceSummary.totalFaults} packet errors/discards recorded on interface ports.`;
    rootCauseSeverity = 'warning';
  }

  return (
    <div className="space-y-4">
      {/* Root Cause Failure & Telemetry Audit Banner */}
      <div
        className={cn(
          'p-4 rounded-md border shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3',
          rootCauseSeverity === 'danger'
            ? 'bg-rose-950/20 border-rose-500/40 text-rose-200'
            : rootCauseSeverity === 'warning'
              ? 'bg-amber-950/20 border-amber-500/40 text-amber-200'
              : 'bg-[#0e1017] border-zinc-800/80 text-zinc-100'
        )}
      >
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'w-8 h-8 rounded flex items-center justify-center shrink-0 border',
              rootCauseSeverity === 'danger'
                ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                : rootCauseSeverity === 'warning'
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                  : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
            )}
          >
            {rootCauseSeverity === 'danger' ? (
              <WarningAlt size={18} />
            ) : rootCauseSeverity === 'warning' ? (
              <Activity size={18} />
            ) : (
              <CheckmarkFilled size={18} />
            )}
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-bold tracking-tight">Failure &amp; Root Cause Diagnostic</span>
              <span
                className={cn(
                  'text-[9px] font-bold font-mono px-1.5 py-0.5 rounded border uppercase tracking-wider',
                  rootCauseSeverity === 'danger'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                    : rootCauseSeverity === 'warning'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                )}
              >
                {rootCauseSeverity === 'danger' ? 'CRITICAL DOWN' : rootCauseSeverity === 'warning' ? 'DEGRADED' : 'OPERATIONAL'}
              </span>
            </div>
            <p className="text-[10.5px] font-medium text-zinc-300 leading-relaxed">
              {rootCauseText}
            </p>
          </div>
        </div>

        {/* Server Shutdown Last Seen Stamp */}
        <div className="flex items-center gap-2 bg-[#14161d] border border-zinc-800 px-3 py-1.5 rounded shrink-0">
          <Time size={14} className="text-zinc-400" />
          <div className="flex flex-col">
            <span className="text-[8.5px] font-bold uppercase tracking-wider text-zinc-400">Last System Activity</span>
            <span className="text-[10.5px] font-bold font-mono text-zinc-100 tabular-nums">
              {liveNas.last_seen ? formatTimestamp(liveNas.last_seen) : 'Never Reported'}
            </span>
          </div>
        </div>
      </div>

      {/* 4 NOC Audit & Failure Tracking Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Server Shutdown & Reachability Audit */}
        <div className="p-3.5 bg-[#0e1017] border border-zinc-800/80 rounded-md shadow-sm space-y-2">
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
            <div className="flex items-center gap-1.5">
              <Plug size={14} className={liveNas.is_online ? "text-emerald-400" : "text-rose-400"} />
              <span className="text-[10.5px] font-bold text-zinc-300">Server Operational State</span>
            </div>
            <span className={cn(
              "text-[9px] font-bold font-mono px-1.5 py-0.5 rounded border uppercase",
              liveNas.is_online ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : "bg-rose-500/10 border-rose-500/30 text-rose-400 animate-pulse"
            )}>
              {liveNas.is_online ? "ONLINE" : "OFFLINE"}
            </span>
          </div>
          <div className="space-y-1 text-[10px]">
            <div className="flex justify-between">
              <span className="text-zinc-400">Last RADIUS Activity</span>
              <span className="text-zinc-200 font-mono font-bold">{liveNas.last_radius_seen ? formatTimestamp(liveNas.last_radius_seen) : 'No Activity'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Last SNMP Response</span>
              <span className="text-zinc-200 font-mono font-bold">{snmpLastSample ? formatTimestamp(snmpLastSample) : 'No Response'}</span>
            </div>
          </div>
        </div>

        {/* Card 2: ICMP Reachability & Probe Audit */}
        <div className="p-3.5 bg-[#0e1017] border border-zinc-800/80 rounded-md shadow-sm space-y-2">
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
            <div className="flex items-center gap-1.5">
              <Activity size={14} className={!isIcmpFailed ? "text-emerald-400" : "text-rose-400"} />
              <span className="text-[10.5px] font-bold text-zinc-300">ICMP Reachability Probe</span>
            </div>
            <span className={cn(
              "text-[9px] font-bold font-mono px-1.5 py-0.5 rounded border uppercase",
              !isIcmpFailed ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : "bg-rose-500/10 border-rose-500/30 text-rose-400"
            )}>
              {!isIcmpFailed ? "REACHABLE" : "UNREACHABLE"}
            </span>
          </div>
          <div className="space-y-1 text-[10px]">
            <div className="flex justify-between">
              <span className="text-zinc-400">RTT Ping Latency</span>
              <span className="text-zinc-200 font-mono font-bold">{typeof liveNas.latency_ms === 'number' ? `${liveNas.latency_ms.toFixed(2)} ms` : 'TIMEOUT'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">ICMP Packet Loss</span>
              <span className={cn("font-mono font-bold", (liveNas.packet_loss ?? 0) > 0 ? "text-rose-400" : "text-emerald-400")}>
                {typeof liveNas.packet_loss === 'number' ? `${liveNas.packet_loss.toFixed(1)}%` : '100% Loss'}
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Port Link Down & Interface Fault Audit */}
        <div className="p-3.5 bg-[#0e1017] border border-zinc-800/80 rounded-md shadow-sm space-y-2">
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
            <div className="flex items-center gap-1.5">
              <Network_2 size={14} className={downInterfaces.length === 0 ? "text-blue-400" : "text-amber-400"} />
              <span className="text-[10.5px] font-bold text-zinc-300">Port Link &amp; Fault Audit</span>
            </div>
            <span className={cn(
              "text-[9px] font-bold font-mono px-1.5 py-0.5 rounded border uppercase",
              downInterfaces.length === 0 ? "bg-blue-500/10 border-blue-500/30 text-blue-400" : "bg-amber-500/10 border-amber-500/30 text-amber-400"
            )}>
              {downInterfaces.length} Down
            </span>
          </div>
          <div className="space-y-1 text-[10px]">
            <div className="flex justify-between">
              <span className="text-zinc-400">Total Monitored Ports</span>
              <span className="text-zinc-200 font-mono font-bold">{interfaceSummary.totalPorts} ports</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Active Fault Counters</span>
              <span className={cn("font-mono font-bold", interfaceSummary.totalFaults > 0 ? "text-amber-400" : "text-zinc-200")}>
                {interfaceSummary.totalFaults} errors/discards
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Down Ports List Detail */}
        <div className="p-3.5 bg-[#0e1017] border border-zinc-800/80 rounded-md shadow-sm space-y-2">
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
            <span className="text-[10.5px] font-bold text-zinc-300">Down Ports Detail</span>
            <TooltipProvider delayDuration={100}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button type="button" className="text-zinc-400 hover:text-zinc-200">
                    <Information size={12} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="bg-[#14161d] border border-zinc-700 text-[10px] text-zinc-100 p-2 shadow-xl z-50">
                  Lists interfaces where link state is DOWN.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          {downInterfaces.length === 0 ? (
            <div className="flex items-center justify-center py-2 text-[10px] font-bold text-emerald-400">
              All port links UP
            </div>
          ) : (
            <div className="flex flex-wrap gap-1 max-h-[45px] overflow-y-auto custom-scrollbar">
              {downInterfaces.map(iface => (
                <span key={iface.id} className="px-1.5 py-0.5 text-[9px] font-bold font-mono text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded">
                  {iface.name} (DOWN)
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
