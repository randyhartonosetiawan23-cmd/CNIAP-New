// [2026-08-20] Antigravity
// CHANGE  : Added direct forensic drill-down link to Global Audit Trail for this specific NAS device.
// REASON  : Enable 1-click investigation from NAS telemetry to immutable governance logs.
// IMPACT  : NAS Diagnostic header operator workflow and cross-workspace integration.
// REF     : NOC-AUDIT-DRILLDOWN-2026-08-20

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Restrict active link and fault conclusions to fresh interface samples.
// REASON  : Stale and missing samples were presented as current down ports and active counter faults.
// IMPACT  : NAS Audit & SLA diagnostic severity and root-cause text.
// REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20

import React from 'react';
import { cn } from '@/lib/utils';
import { formatTimestamp } from '@/lib/formatters';
import {
  Activity,
  Time,
  Network_2,
  Plug,
  Launch,
} from '@/lib/icons/carbon';
import type { Nas } from '@/types';
import { getNasAuditHref } from './nas-inventory.utils';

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
    sample_state?: string | null;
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
  const isUnmanaged = liveNas.is_enabled === false;
  const configuredCapabilities = (liveNas.extra_data as Record<string, unknown>)?.capabilities;
  const icmpEnabled = !Array.isArray(configuredCapabilities) || configuredCapabilities.length === 0 || configuredCapabilities.includes('icmp');
  const icmpState = liveNas.telemetry_channels?.icmp?.state;
  const downInterfaces = isUnmanaged ? [] : sortedInterfaces.filter(
    iface => iface.sample_state === 'fresh' && iface.status?.toLowerCase() === 'down'
  );

  const hasIcmpSample = !isUnmanaged && icmpEnabled && (icmpState === 'healthy' || icmpState === 'degraded' || icmpState === 'inactive');
  const isIcmpFailed = hasIcmpSample && (icmpState === 'inactive' || (liveNas.packet_loss ?? 0) >= 100);
  const hasInterfaceSample = !isUnmanaged && interfaceSummary.freshPorts > 0;
  const hasDiagnosticSample = hasIcmpSample || hasInterfaceSample;
  const hostState = isUnmanaged ? 'UNMANAGED' : icmpEnabled && icmpState === 'stale' ? 'STALE' : !hasIcmpSample ? 'NO SAMPLE' : isIcmpFailed ? 'OFFLINE' : 'ONLINE';
  const hostTone = !hasIcmpSample ? 'text-muted-foreground' : isIcmpFailed ? 'text-rose-400' : 'text-emerald-400';

  // Precise Root Cause Diagnostic
  let rootCauseText = hasDiagnosticSample
    ? 'No active faults detected in available samples'
    : 'No diagnostic samples available for this device';
  let statusSeverity: 'operational' | 'degraded' | 'critical' | 'unknown' = hasDiagnosticSample ? 'operational' : 'unknown';

  if (isUnmanaged) {
    rootCauseText = 'Device is disabled. Historical telemetry is not a current health assessment.';
    statusSeverity = 'unknown';
  } else if (isIcmpFailed) {
    rootCauseText = 'ICMP channel reports unreachable; verify power and uplink';
    statusSeverity = 'critical';
  } else if (hasIcmpSample && typeof liveNas.packet_loss === 'number' && liveNas.packet_loss > 0) {
    rootCauseText = `ICMP link loss at ${liveNas.packet_loss.toFixed(1)}%`;
    statusSeverity = 'degraded';
  } else if (hasIcmpSample && typeof liveNas.latency_ms === 'number' && liveNas.latency_ms > 100) {
    rootCauseText = `High RTT latency: ${liveNas.latency_ms.toFixed(1)} ms`;
    statusSeverity = 'degraded';
  } else if (hasIcmpSample && icmpState === 'degraded') {
    rootCauseText = 'ICMP channel reports degraded reachability';
    statusSeverity = 'degraded';
  } else if (downInterfaces.length > 0) {
    rootCauseText = `${downInterfaces.length} port link down (${downInterfaces.map(i => i.name).slice(0, 3).join(', ')}${downInterfaces.length > 3 ? '...' : ''})`;
    statusSeverity = 'degraded';
  } else if (hasInterfaceSample && interfaceSummary.totalFaults > 0) {
    rootCauseText = `${interfaceSummary.totalFaults} interface error/discard counters recorded`;
    statusSeverity = 'degraded';
  }

  return (
    <div className="space-y-3">
      {/* NOC Diagnostic Status Banner */}
      <div className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-none border px-3.5 py-2.5 text-xs",
        statusSeverity === 'critical'
           ? "border-rose-500/30 bg-rose-500/10 text-foreground"
          : statusSeverity === 'degraded'
             ? "border-amber-500/30 bg-amber-500/10 text-foreground"
            : "bg-surface-1 border-border text-foreground-secondary"
      )}>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
          <span className={cn(
            "w-2 h-2 rounded-full shrink-0",
            statusSeverity === 'critical'
              ? "bg-rose-500"
              : statusSeverity === 'degraded'
                ? "bg-amber-400"
                : statusSeverity === 'operational'
                  ? "bg-emerald-400"
                  : "bg-muted-foreground"
          )} />
          <span className="shrink-0 text-[11px] font-mono font-bold uppercase tracking-wider text-foreground">
            {isUnmanaged ? 'UNMANAGED' : statusSeverity === 'critical' ? 'CRITICAL DOWN' : statusSeverity === 'degraded' ? 'DEGRADED' : statusSeverity === 'operational' ? 'OPERATIONAL' : 'NO SAMPLE'}
          </span>
          <span className="shrink-0 text-muted-foreground">|</span>
          <span className="min-w-0 text-[11px] leading-relaxed text-foreground-secondary" title={rootCauseText}>
            {rootCauseText}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-muted-foreground">
            <Time size={12} className="text-muted-foreground" />
            <span>Last Contact:</span>
            <span className="font-semibold tabular-nums text-foreground-secondary">
              {liveNas.last_seen ? formatTimestamp(liveNas.last_seen) : 'Not recorded'}
            </span>
          </div>
          <a
            href={getNasAuditHref(liveNas.nasname || '')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-none border border-border bg-surface-1 px-2 py-0.5 text-[10px] font-mono text-foreground-secondary transition-colors hover:border-border-strong hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            title="Open Security Audit Logs for this NAS in new tab"
          >
            <Launch size={11} className="text-muted-foreground" />
            <span>Security Logs</span>
          </a>
        </div>
      </div>

      {/* 4 NOC Telemetry Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {/* Card 1: Server State */}
        <div className="space-y-1.5 border border-border bg-surface-1 p-2.5 text-[11px]">
          <div className="flex items-center justify-between border-b border-border pb-1 text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium">
              <Plug size={12} className={hostTone} />
              Host Status
            </span>
            <span className={cn(
              "font-mono font-bold text-[10px]",
              hostTone
            )}>
              {hostState}
            </span>
          </div>
          <div className="space-y-1 text-[10px] font-mono text-muted-foreground">
            <div className="flex justify-between">
              <span>RADIUS:</span>
              <span className="tabular-nums text-foreground-secondary">
                {liveNas.last_radius_seen ? formatTimestamp(liveNas.last_radius_seen) : 'No Data'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>SNMP:</span>
              <span className="tabular-nums text-foreground-secondary">
                {snmpLastSample ? formatTimestamp(snmpLastSample) : 'No Data'}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: ICMP Probe */}
        <div className="space-y-1.5 border border-border bg-surface-1 p-2.5 text-[11px]">
          <div className="flex items-center justify-between border-b border-border pb-1 text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium">
              <Activity size={12} className={!hasIcmpSample ? "text-muted-foreground" : !isIcmpFailed ? "text-emerald-400" : "text-rose-400"} />
              ICMP Reachability
            </span>
            <span className={cn(
              "font-mono font-bold text-[10px]",
               !hasIcmpSample ? "text-muted-foreground" : !isIcmpFailed ? "text-emerald-400" : "text-rose-400"
             )}>
               {!hasIcmpSample ? (!isUnmanaged && !icmpEnabled ? 'DISABLED' : !isUnmanaged && icmpState === 'stale' ? 'STALE' : 'NO SAMPLE') : !isIcmpFailed ? "REACHABLE" : "UNREACHABLE"}
            </span>
          </div>
          <div className="space-y-1 text-[10px] font-mono text-muted-foreground">
            <div className="flex justify-between">
              <span>RTT Latency:</span>
              <span className="tabular-nums text-foreground-secondary">
                 {hasIcmpSample && typeof liveNas.latency_ms === 'number' ? `${liveNas.latency_ms.toFixed(1)} ms` : 'No Data'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Packet Loss:</span>
               <span className={cn("tabular-nums", !hasIcmpSample || typeof liveNas.packet_loss !== 'number' ? "text-muted-foreground" : liveNas.packet_loss > 0 ? "text-rose-400" : "text-emerald-400")}>
                {hasIcmpSample && typeof liveNas.packet_loss === 'number' ? `${liveNas.packet_loss.toFixed(1)}%` : 'No Data'}
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Port Links */}
        <div className="space-y-1.5 border border-border bg-surface-1 p-2.5 text-[11px]">
          <div className="flex items-center justify-between border-b border-border pb-1 text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium">
              <Network_2 size={12} className={!hasInterfaceSample ? "text-muted-foreground" : downInterfaces.length === 0 ? "text-emerald-400" : "text-amber-400"} />
              Port State
            </span>
            <span className={cn(
              "font-mono font-bold text-[10px]",
               !hasInterfaceSample ? "text-muted-foreground" : downInterfaces.length === 0 ? "text-emerald-400" : "text-amber-400"
             )}>
               {!hasInterfaceSample ? "NO SAMPLE" : downInterfaces.length > 0 ? `${downInterfaces.length} DOWN` : "NO DOWN LINKS"}
            </span>
          </div>
          <div className="space-y-1 text-[10px] font-mono text-muted-foreground">
            <div className="flex justify-between">
              <span>Monitored:</span>
              <span className="tabular-nums text-foreground-secondary">{interfaceSummary.totalPorts} ports</span>
            </div>
            <div className="flex justify-between">
              <span>Fault Counters:</span>
              <span className={cn("tabular-nums", interfaceSummary.totalFaults > 0 ? "text-amber-400" : "text-foreground-secondary")}>
                {interfaceSummary.totalFaults}
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Down Ports List */}
        <div className="space-y-1.5 border border-border bg-surface-1 p-2.5 text-[11px]">
          <div className="flex items-center justify-between border-b border-border pb-1 text-muted-foreground">
            <span className="font-medium">Down Interfaces</span>
            <span className="text-[10px] font-mono text-muted-foreground">
              {downInterfaces.length} of {interfaceSummary.totalPorts}
            </span>
          </div>
          {downInterfaces.length === 0 ? (
            <div className={cn("py-1 text-[10px] font-mono", hasInterfaceSample ? "text-emerald-400" : "text-muted-foreground")}>
              {hasInterfaceSample ? 'No down links in available samples' : 'No interface state sample'}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1 max-h-[38px] overflow-y-auto custom-scrollbar">
              {downInterfaces.map(iface => (
                 <span key={iface.id} className="rounded-none border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-mono font-medium text-foreground">
                  {iface.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize diagnostic summary cards to semantic NAS detail surfaces.
// REASON  : Four repeated hardcoded cards diverged from the Audit & SLA workspace hierarchy.
// IMPACT  : NAS diagnostic summary presentation only.
// REF     : NAS-UI-POLISH-2026-09-20
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Separate unknown probe/interface states from confirmed healthy and failed diagnostics.
// REASON  : Null telemetry was interpreted as 0% loss, responsive services, and all interfaces up.
// IMPACT  : NAS Audit & SLA diagnostic copy and semantic status colors; source telemetry is unchanged.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
