// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize NAS overview mutation controls and copy affordances to the neutral enterprise action scale.
// REASON  : Service settings, quick-save, and utility controls used blue as a generic action treatment.
// IMPACT  : Overview presentation and keyboard focus only; RBAC, telemetry, and mutation handlers remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [2026-08-18] Antigravity
// CHANGE : Enhanced TechnicalRow with one-click copy affordance for MAC and IP address.
// REASON : Allow operators to immediately copy networking identifiers during deep-dive investigation.
// IMPACT : NasOverviewTab technical property rows and clipboard UX.
// REF : NAS-OVERVIEW-QUICK-COPY-2026-08-18

// [2026-07-30] Antigravity
// CHANGE  : Fixed Radix Tooltip rendering using TooltipPortal, z-[9999], and button trigger in NasOverviewTab.
// REASON  : User reported "tidkak ada tooltip nya". Tooltips inside Radix Dialog require TooltipPortal and z-[9999] elevation to render above dialog backdrop.
// IMPACT  : NAS Detail Overview tab tooltips visibility and hover responsiveness.
// REF     : NAS-DETAIL-TOOLTIP-PORTAL-FIX-2026-07-30

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Gate NAS configuration and identity mutation controls by radius:write.
// REASON      : Read-only users must not receive controls that can modify NAS polling, topology, or addressing.
// RISK        : UI gating alone cannot authorize requests; the backend RADIUS_WRITE guard remains authoritative.
// MITIGATION  : Keep telemetry read-only content visible and assert the denied state in component tests.
// TESTING     : NAS Detail mutation-control regression tests.
// APPROVAL    : Pending repository review.
// REF         : NAS-PROBE-RBAC-2026-09-03
// ============================================================

"use client";

import React from "react";
import { cn, formatMacAddress } from "@/lib/utils";
import { format } from "date-fns";
import { RecentlyViewed, ArrowDownLeft, ArrowUpRight, BareMetalServer, Activity, Network_2, Edit, Checkmark, Close, Copy } from "@/lib/icons/carbon";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  TooltipPortal,
} from "@/components/ui/Tooltip";
import {
  formatThroughput,
  getNasCapabilities,
  getNasDeviceRole,
  getNasParentId,
} from "./nas-inventory.utils";
import { formatTime } from "@/lib/formatters";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import type { NasRow } from "../nas-inventory.types";
import type { NasTelemetryChannel } from "@/types";

// [DATE: 2026-08-27] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Keep the overview denominator aligned with the rendered channel badges.
// REASON  : The overview renders SNMP, ICMP, Flow, DNS, and RADIUS, but previously
//           reported a denominator of four.
// IMPACT  : NAS detail Overview telemetry capability summary.
// REF     : NAS-OVERVIEW-CHANNEL-COUNT-2026-08-27
const TELEMETRY_CHANNEL_COUNT = 5;

// ─── Compact Technical Row Component ───────────────────────────────────────

function TechnicalRow({
  label,
  value,
  status,
  tooltip,
  copyable = false,
  copyText,
}: {
  label: string;
  value: string;
  status?: "success" | "warning" | "danger";
  tooltip?: string;
  copyable?: boolean;
  copyText?: string;
}) {
  const [copied, setCopied] = React.useState(false);
  const textToCopy = copyText || value;

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!textToCopy || textToCopy === 'Not registered' || textToCopy === '---' || textToCopy === 'No Data') return;
    void navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="group/tech-row flex min-h-[30px] items-center justify-between rounded-none border-b border-border/60 px-1.5 py-1 transition-colors hover:bg-surface-highlight last:border-0 select-none">
      <div className="flex items-center gap-1.5 min-w-0">
         <span className="truncate text-[10.5px] font-medium tracking-tight text-muted-foreground">{label}</span>
        {tooltip && (
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              <button
                type="button"
                  className="inline-flex h-6 w-6 shrink-0 cursor-help items-center justify-center rounded-none border border-border bg-surface-1 text-[10px] font-bold font-mono text-muted-foreground transition-colors hover:border-border-strong hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                aria-label={`Tooltip info for ${label}`}
              >
                ?
              </button>
            </TooltipTrigger>
            <TooltipPortal>
              <TooltipContent side="top" sideOffset={6} className="z-[9999] max-w-[240px] border border-border-strong bg-surface-1 p-2.5 shadow-panel-soft pointer-events-none">
                <p className="text-[10px] leading-snug text-foreground-secondary">{tooltip}</p>
              </TooltipContent>
            </TooltipPortal>
          </Tooltip>
        )}
      </div>
      <div className="flex items-center justify-end shrink-0 pl-2 gap-1">
        <span
          className={cn(
            "text-[10.5px] font-bold tabular-nums whitespace-nowrap text-right",
            status === "success" && "text-emerald-400",
            status === "warning" && "text-amber-400",
            status === "danger" && "text-rose-400",
             !status && "text-foreground-secondary"
          )}
        >
          {value}
        </span>
        {copyable && (
          <button
            type="button"
            onClick={handleCopy}
            title={copied ? 'Copied!' : `Copy ${label}`}
            aria-label={copied ? 'Copied to clipboard' : `Copy ${label}`}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-none text-muted-foreground transition-[color,background-color,opacity] hover:bg-surface-highlight hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:opacity-0 sm:group-hover/tech-row:opacity-100"
          >
            {copied ? (
              <Checkmark size={11} className="text-emerald-400 shrink-0" />
            ) : (
               <Copy size={11} className="shrink-0 text-muted-foreground" />
            )}
          </button>
        )}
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
  isDisabled = false,
}: {
  label: string;
  subtext: string;
  tooltip: string;
  channel?: NasTelemetryChannel;
  isDisabled?: boolean;
}) {
  const state = isDisabled ? "disabled" : (channel?.state || "inactive");
  const isHealthy = state === "healthy";
  const isWarning = state === "degraded" || state === "stale";
  const isInactive = state === "inactive" || state === "unknown";

  return (
    <Tooltip delayDuration={0}>
      <TooltipTrigger asChild>
        <div className={cn(
          "group flex items-center justify-between rounded-none border px-3 py-2 transition-colors select-none cursor-help",
          isDisabled
            ? "border-border/40 bg-surface-0 opacity-60"
            : "border-border bg-surface-0 hover:border-border-strong hover:bg-surface-1"
        )}>
          <div className="flex items-center gap-2 min-w-0">
            <div className={cn(
              "w-1.5 h-1.5 rounded-full shrink-0",
              isDisabled && "bg-muted-foreground/50",
              !isDisabled && isHealthy && "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.6)]",
              !isDisabled && isWarning && "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.6)]",
              !isDisabled && isInactive && "bg-muted-foreground/50"
            )} />
            <div className="flex flex-col">
              <span className={cn(
                "text-[10.5px] font-bold tracking-tight transition-colors leading-none",
                isDisabled ? "text-muted-foreground" : "text-foreground-secondary group-hover:text-foreground"
              )}>
                {label}
              </span>
              <span className="mt-1 truncate text-[8.5px] font-medium leading-none text-muted-foreground">
                {isDisabled ? "Monitoring Disabled" : subtext}
              </span>
            </div>
          </div>

          <span className={cn(
            "ml-2 shrink-0 rounded-none border px-1.5 py-0.5 text-[8.5px] font-mono font-bold uppercase tracking-wider transition-colors",
            isDisabled && "border-border/60 bg-surface-1 text-muted-foreground",
            !isDisabled && isHealthy && "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
            !isDisabled && isWarning && "text-amber-400 bg-amber-500/10 border-amber-500/25",
            !isDisabled && isInactive && "border-border bg-surface-highlight text-muted-foreground"
          )}>
            {state}
          </span>
        </div>
      </TooltipTrigger>
      <TooltipPortal>
              <TooltipContent side="top" sideOffset={6} className="z-[9999] max-w-[240px] border border-border-strong bg-surface-1 p-2.5 shadow-panel-soft pointer-events-none">
          <p className="text-[10px] leading-snug text-foreground-secondary">
            {isDisabled ? "This telemetry channel is disabled in this device capability profile." : tooltip}
          </p>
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
  nasList?: NasRow[];
  onRefresh?: () => void;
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
  nasList = [],
  onRefresh,
}: NasOverviewTabProps) {
  const telemetryChannels = liveNas.telemetry_channels;
  const { showSuccess, showError } = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('radius:write');

  const [prevNasId, setPrevNasId] = React.useState(liveNas.id);
  const [activeCapabilities, setActiveCapabilities] = React.useState<('icmp' | 'snmp' | 'flow' | 'radius' | 'dns')[]>(() =>
    getNasCapabilities(liveNas)
  );
  const [deviceRole, setDeviceRole] = React.useState<'core_nas' | 'access_point' | 'switch'>(() =>
    getNasDeviceRole(liveNas)
  );
  const [parentNasId, setParentNasId] = React.useState<number | null>(() =>
    getNasParentId(liveNas)
  );
  const [isSavingCapabilities, setIsSavingCapabilities] = React.useState(false);

  // Sync state if liveNas ID changes
  if (liveNas.id !== prevNasId) {
    setPrevNasId(liveNas.id);
    setActiveCapabilities(getNasCapabilities(liveNas));
    setDeviceRole(getNasDeviceRole(liveNas));
    setParentNasId(getNasParentId(liveNas));
  }

  const initialCaps = React.useMemo(() => getNasCapabilities(liveNas), [liveNas]);
  const initialRole = React.useMemo(() => getNasDeviceRole(liveNas), [liveNas]);
  const initialParent = React.useMemo(() => getNasParentId(liveNas), [liveNas]);

  const hasCapabilitiesChanges = React.useMemo(() => {
    const s1 = [...activeCapabilities].sort().join(',');
    const s2 = [...initialCaps].sort().join(',');
    return s1 !== s2 || deviceRole !== initialRole || parentNasId !== initialParent;
  }, [activeCapabilities, initialCaps, deviceRole, initialRole, parentNasId, initialParent]);

  const toggleCap = (cap: 'icmp' | 'snmp' | 'flow' | 'radius' | 'dns') => {
    setActiveCapabilities(prev => {
      if (prev.includes(cap)) {
        if (prev.length === 1 && prev[0] === cap) return prev; // keep at least 1
        return prev.filter(c => c !== cap);
      }
      return [...prev, cap];
    });
  };

  const handleSaveCapabilities = async () => {
    setIsSavingCapabilities(true);
    try {
      const extra = (liveNas.extra_data as Record<string, unknown>) || {};
      const updatedExtra = {
        ...extra,
        capabilities: activeCapabilities,
        device_role: deviceRole,
        parent_nas_id: parentNasId,
      };

      await apiFetch(`/radius/nas/${liveNas.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          extra_data: updatedExtra,
          is_enabled: activeCapabilities.includes('radius'),
        }),
      });

      showSuccess('Capabilities Updated', 'Service capabilities updated successfully.');
      onRefresh?.();
    } catch (err: unknown) {
      const error = err as Error;
      showError('Update Failed', error.message || 'Failed to update capabilities.');
    } finally {
      setIsSavingCapabilities(false);
    }
  };

  const [isEditingIp, setIsEditingIp] = React.useState(false);
  const [prevNasname, setPrevNasname] = React.useState(liveNas.nasname);
  const [quickIpValue, setQuickIpValue] = React.useState(liveNas.nasname);
  const [isUpdatingIp, setIsUpdatingIp] = React.useState(false);

  // Sync quickIpValue if liveNas address changes
  if (liveNas.nasname !== prevNasname) {
    setPrevNasname(liveNas.nasname);
    setQuickIpValue(liveNas.nasname);
    setIsEditingIp(false);
  }

  const handleUpdateIp = async () => {
    if (!quickIpValue.trim()) {
      showError('Validation Error', 'Address cannot be empty.');
      return;
    }
    setIsUpdatingIp(true);
    try {
      await apiFetch(`/radius/nas/${liveNas.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          nasname: quickIpValue.trim(),
        }),
      });
      showSuccess('Address Updated', 'Address updated successfully. Telemetry poller re-targeted.');
      setIsEditingIp(false);
      onRefresh?.();
    } catch (err: unknown) {
      const error = err as Error;
      showError('Update Failed', error.message || 'Failed to update address.');
    } finally {
      setIsUpdatingIp(false);
    }
  };

  const parentNas = React.useMemo(() => {
    if (!parentNasId) return null;
    return nasList.find(n => n.id === parentNasId) || null;
  }, [parentNasId, nasList]);

  return (
    <TooltipProvider delayDuration={0}>
      <div className="space-y-3.5 pb-4">
        {/* Top Banner: Telemetry Channels (Compact 5-Column Grid) */}
         <div className="space-y-2 border border-border bg-surface-1 p-3">
           <div className="flex items-center justify-between border-b border-border pb-2">
            <div className="flex items-center gap-2">
              <Activity size={13} className="text-sky-400" />
               <span className="text-[11px] font-bold tracking-tight text-foreground">Active Telemetry Channels</span>
            </div>
             <span className="text-[9px] font-mono text-muted-foreground">
              {activeCapabilities.length} of {TELEMETRY_CHANNEL_COUNT} channels active · {deviceRole === 'access_point' ? 'Access Point' : deviceRole === 'switch' ? 'Switch' : 'Core Router'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <TelemetryChannelBadge 
              label="SNMP" 
              subtext={`Port ${liveNas.snmp_port || 161} · ${liveNas.snmp_version?.toUpperCase() || 'V2C'}`}
              tooltip="SNMP channel querying system resources, hardware health, and interface traffic statistics."
              channel={snmpChannel} 
              isDisabled={!activeCapabilities.includes('snmp')}
            />
            <TelemetryChannelBadge 
              label="ICMP Ping" 
              subtext={typeof liveNas.latency_ms === 'number' ? `${liveNas.latency_ms.toFixed(2)}ms RTT` : 'ICMP Active'}
              tooltip="ICMP echo probe channel measuring L3 network reachability and packet round-trip time."
              channel={telemetryChannels?.icmp} 
              isDisabled={!activeCapabilities.includes('icmp')}
            />
            <TelemetryChannelBadge 
              label="Flow / Traffic" 
              subtext={formatThroughput(trafficIntelligence.ingressBps + trafficIntelligence.egressBps)}
              tooltip="NetFlow/sFlow telemetry stream aggregating active subscriber data throughput."
              channel={telemetryChannels?.flow} 
              isDisabled={!activeCapabilities.includes('flow')}
            />
            <TelemetryChannelBadge 
              label="DNS Resolver" 
              subtext="Local UDP 53"
              tooltip="DNS resolution health probe channel for local domain queries."
              channel={telemetryChannels?.dns} 
              isDisabled={!activeCapabilities.includes('dns')}
            />
            <TelemetryChannelBadge 
              label="RADIUS Engine" 
              subtext={`Port ${liveNas.ports || 1812} · ${liveNas.active_sessions || 0} active`}
              tooltip="RADIUS authentication and accounting service channel handling subscriber sessions."
              channel={telemetryChannels?.radius} 
              isDisabled={!activeCapabilities.includes('radius')}
            />
          </div>
        </div>

        {/* Service Capabilities & Hierarchy Configuration Card */}
        {canWrite && (
         <div className="space-y-3 border border-border bg-surface-1 p-3.5">
           <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
            <div className="flex items-center gap-2">
              <BareMetalServer size={13} className="text-sky-400" />
               <span className="text-[11px] font-bold tracking-tight text-foreground">Service Capabilities &amp; Hierarchy Controls</span>
            </div>
            <div className="flex items-center gap-2">
              {hasCapabilitiesChanges && (
                <span role="status" className="inline-flex items-center gap-1 rounded-none border border-border-strong bg-surface-highlight px-2 py-0.5 text-[10px] font-medium text-foreground-secondary">
                  <span className="w-1 h-1 rounded-full bg-amber-400" />
                  Unsaved Changes
                </span>
              )}
              <Button
                onClick={handleSaveCapabilities}
                isLoading={isSavingCapabilities}
                disabled={!hasCapabilitiesChanges || isSavingCapabilities}
                 variant={hasCapabilitiesChanges ? "default" : "outline"}
                 size="sm"
                 className={cn(
                   "h-7 px-3 text-[10px] font-semibold rounded-none shadow-none",
                   !hasCapabilitiesChanges && "text-muted-foreground cursor-not-allowed"
                 )}
              >
                Apply Service Settings
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-stretch">
            {/* Column 1: Device Role Selector */}
            <div className="flex flex-col justify-between space-y-2 border border-border bg-surface-0 p-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                   <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Device Operational Role</span>
                   <span className="text-[8.5px] font-mono font-bold px-1.5 py-0.2 rounded-none bg-surface-highlight text-foreground border border-border-strong uppercase">
                    {deviceRole === 'access_point' ? 'Edge AP' : deviceRole === 'switch' ? 'L2/L3 Switch' : 'Core Router'}
                  </span>
                </div>
                <Select
                  value={deviceRole}
                  onValueChange={(val) => {
                    const role = val as 'core_nas' | 'access_point' | 'switch';
                    setDeviceRole(role);
                  }}
                >
                  <SelectTrigger className="h-8 rounded-none border border-border bg-surface-1 text-[11px] font-medium text-foreground-secondary hover:border-border-strong focus:border-border-strong">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border border-border bg-surface-1 shadow-panel-soft">
                    <SelectItem value="core_nas" className="text-[11px] text-foreground-secondary">Core Router / Gateway (Full AAA)</SelectItem>
                    <SelectItem value="access_point" className="text-[11px] text-foreground-secondary">Access Point (AP / Wireless)</SelectItem>
                    <SelectItem value="switch" className="text-[11px] text-foreground-secondary">Distribution / Access Switch</SelectItem>
                  </SelectContent>
                </Select>
              </div>
               <p className="text-[9.5px] leading-tight text-muted-foreground">
                {deviceRole === 'core_nas' && 'Autonomous gateway handling subscriber AAA sessions & network routing.'}
                {deviceRole === 'access_point' && 'Wireless edge device passing client traffic to upstream gateway.'}
                {deviceRole === 'switch' && 'L2/L3 aggregation switch providing port & interface discovery.'}
              </p>
            </div>

            {/* Column 2: Parent Controller Selector */}
            <div className="flex flex-col justify-between space-y-2 border border-border bg-surface-0 p-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                   <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Parent Gateway / Controller</span>
                   <span className="text-[8.5px] font-mono text-muted-foreground">
                    {parentNasId ? 'Subordinate Node' : 'Root Controller'}
                  </span>
                </div>
                <Select
                  value={parentNasId ? String(parentNasId) : 'none'}
                  onValueChange={(val) => setParentNasId(val === 'none' ? null : Number(val))}
                >
                  <SelectTrigger className="h-8 rounded-none border border-border bg-surface-1 text-[11px] font-medium text-foreground-secondary hover:border-border-strong focus:border-border-strong">
                    <SelectValue placeholder="Standalone (No Parent Controller)" />
                  </SelectTrigger>
                  <SelectContent className="max-h-56 border border-border bg-surface-1 shadow-panel-soft">
                    <SelectItem value="none" className="text-[11px] text-muted-foreground">Standalone (No Parent Controller)</SelectItem>
                    {nasList.filter(n => n.id !== liveNas.id).map(nas => (
                      <SelectItem key={nas.id} value={String(nas.id)} className="text-[11px] text-foreground-secondary">
                        {nas.shortname || nas.nasname} ({nas.nasname})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
               <p className="text-[9.5px] leading-tight text-muted-foreground">
                {parentNasId ? 'Aggregates statistics and topology through selected parent gateway.' : 'Operates independently as top-level network root node.'}
              </p>
            </div>

            {/* Column 3: Capabilities Pill Buttons */}
            <div className="flex flex-col justify-between space-y-2 border border-border bg-surface-0 p-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                   <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Active Telemetry Services</span>
                   <span className="text-[8.5px] font-mono text-muted-foreground">{activeCapabilities.length} Enabled</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {[
                    { id: 'icmp', label: 'ICMP Ping', desc: 'Reachability & latency' },
                    { id: 'radius', label: 'RADIUS AAA', desc: 'Auth & accounting' },
                    { id: 'snmp', label: 'SNMP Poller', desc: 'Health & interfaces' },
                    { id: 'flow', label: 'Flow Engine', desc: 'Traffic throughput' },
                    { id: 'dns', label: 'DNS Tracker', desc: 'L7 Query Forensic' },
                  ].map(cap => {
                    const active = activeCapabilities.includes(cap.id as 'icmp' | 'snmp' | 'flow' | 'radius' | 'dns');
                    return (
                      <button
                        key={cap.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleCap(cap.id as 'icmp' | 'snmp' | 'flow' | 'radius' | 'dns')}
                        title={cap.desc}
                        className={cn(
                           "h-8 flex items-center justify-between px-2.5 rounded-none border text-[10.5px] font-bold transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                          active
                             ? "bg-surface-highlight border-border-strong text-foreground font-semibold"
                             : "bg-surface-1 border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
                        )}
                      >
                        <span className="tracking-tight">{cap.label}</span>
                        <div className={cn(
                          "w-1.5 h-1.5 rounded-full transition-colors",
                           active ? "bg-foreground" : "bg-muted-foreground"
                        )} />
                      </button>
                    );
                  })}
                </div>
              </div>
               <p className="text-[9.5px] leading-tight text-muted-foreground">
                Click any service to toggle active polling channels for this device.
              </p>
            </div>
          </div>
        </div>
        )}

        {/* Main Multi-Column Grid: Node Identity, System Hardware & Polling Engine */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {/* Column 1: Node Identity & Operational State */}
          <div className="flex flex-col justify-between space-y-2 border border-border bg-surface-1 p-3">
            <div>
               <div className="mb-1 flex items-center gap-2 border-b border-border pb-2">
                <BareMetalServer size={13} className="text-sky-400" />
                 <span className="text-[11px] font-bold tracking-tight text-foreground">Node Identity &amp; State</span>
              </div>
              <div className="space-y-0.5">
                <TechnicalRow
                  label="Connection State"
                  value={liveNas.is_online ? "Connected" : liveNas.is_enabled ? "Ping Failed" : "Offline"}
                  status={liveNas.is_online ? "success" : liveNas.is_enabled ? "danger" : "warning"}
                  tooltip="Live connectivity state derived from ICMP ping responses and SNMP probe status."
                />
                <TechnicalRow 
                  label="AAA Service Mode" 
                  value={liveNas.is_enabled ? "Active AAA" : "Bypass (Monitor Only)"} 
                  status={liveNas.is_enabled ? "success" : "warning"} 
                  tooltip="Indicates whether RADIUS AAA authentication & accounting is active on this gateway."
                />
                
                {/* Identity IP with Quick Re-bind Action */}
                <div className="flex min-h-[30px] items-center justify-between rounded-none border-b border-border/60 px-1.5 py-1 transition-colors hover:bg-surface-highlight select-none">
                  <span className="text-[10.5px] font-medium tracking-tight text-muted-foreground">Identity IP / FQDN</span>
                  {isEditingIp ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={quickIpValue}
                        onChange={(e) => setQuickIpValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleUpdateIp();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setQuickIpValue(liveNas.nasname);
                            setIsEditingIp(false);
                          }
                        }}
                        disabled={isUpdatingIp}
                        placeholder="IP or FQDN"
                         className="h-6 w-32 bg-surface-0 border border-border-strong px-1.5 text-[10px] font-mono text-foreground rounded-none outline-none focus:ring-1 focus:ring-ring"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={handleUpdateIp}
                        disabled={isUpdatingIp}
                         className="h-6 px-1.5 bg-action-primary hover:bg-action-primary/90 text-action-primary-foreground text-[9px] font-bold rounded-none flex items-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                        title="Save IP"
                      >
                        <Checkmark size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickIpValue(liveNas.nasname);
                          setIsEditingIp(false);
                        }}
                         className="h-6 px-1.5 bg-surface-highlight hover:bg-surface-2 text-foreground-secondary text-[9px] rounded-none flex items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                        title="Cancel"
                      >
                        <Close size={11} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <span className="text-[10.5px] font-bold tabular-nums font-mono text-foreground">
                        {liveNas.nasname}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(liveNas.nasname);
                          showSuccess('Copied', 'IP address copied to clipboard.');
                        }}
                         className="p-1 text-muted-foreground hover:text-foreground transition-colors rounded-none hover:bg-surface-highlight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                        title="Copy IP address"
                        aria-label="Copy IP address"
                      >
                        <Copy size={11} />
                      </button>
                      {canWrite && <button
                        type="button"
                        onClick={() => setIsEditingIp(true)}
                         className="p-1 text-muted-foreground hover:text-foreground transition-colors rounded-none hover:bg-surface-highlight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                        title="Quick re-bind / update device IP"
                        aria-label="Edit IP address"
                      >
                        <Edit size={11} />
                      </button>
                      }
                    </div>
                  )}
                </div>

                <TechnicalRow 
                  label="Management MAC" 
                  value={liveNas.management_mac ? formatMacAddress(liveNas.management_mac) : "Not registered"} 
                  copyable={!!liveNas.management_mac}
                  copyText={liveNas.management_mac ? formatMacAddress(liveNas.management_mac) : undefined}
                  tooltip="Physical hardware MAC address used for DHCP lease matching and ARP discovery."
                />

                {parentNas && (
                  <TechnicalRow 
                    label="Parent Controller" 
                    value={`${parentNas.shortname || parentNas.nasname} (${parentNas.nasname})`} 
                    tooltip="Gateway router or controller managing this access point/switch."
                  />
                )}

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
          <div className="flex flex-col justify-between space-y-2 border border-border bg-surface-1 p-3">
            <div>
               <div className="mb-1 flex items-center gap-2 border-b border-border pb-2">
                 <Activity size={13} className="text-sky-400" />
                 <span className="text-[11px] font-bold tracking-tight text-foreground">Hardware &amp; System Health</span>
              </div>
              <div className="space-y-0.5">
                <TechnicalRow
                  label="CPU Load"
                  value={typeof liveNas.cpu_percent === "number" ? `${liveNas.cpu_percent.toFixed(1)}%` : "No Data"}
                  status={typeof liveNas.cpu_percent !== "number" ? undefined : liveNas.cpu_percent > 80 ? "danger" : liveNas.cpu_percent > 50 ? "warning" : "success"}
                  tooltip="Current CPU processing load percentage reported by SNMP host resource agent."
                />
                <TechnicalRow
                  label="CPU Temperature"
                  value={(liveNas.cpu_temperature !== undefined && liveNas.cpu_temperature !== null && liveNas.cpu_temperature !== 0)
                    ? `${liveNas.cpu_temperature}°C (${(liveNas.cpu_temperature || 0) > 75 ? "Critical" : (liveNas.cpu_temperature || 0) > 60 ? "High" : "Optimal"})`
                    : "No Data"}
                  status={(liveNas.cpu_temperature || 0) > 75 ? "danger" : (liveNas.cpu_temperature || 0) > 60 ? "warning" : "success"}
                  tooltip="CPU hardware thermal state. Optimal: <60°C, High: 60-75°C, Critical: >75°C."
                />
                <TechnicalRow
                  label="Memory Usage"
                  value={typeof liveNas.memory_percent === "number" ? `${liveNas.memory_percent.toFixed(1)}%` : "No Data"}
                  status={typeof liveNas.memory_percent !== "number" ? undefined : liveNas.memory_percent > 90 ? "danger" : liveNas.memory_percent > 70 ? "warning" : "success"}
                  tooltip="Percentage of physical RAM allocated on this router."
                />
                <TechnicalRow
                  label="Storage / Flash"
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
          <div className="flex flex-col justify-between space-y-2 border border-border bg-surface-1 p-3">
            <div>
               <div className="mb-1 flex items-center justify-between border-b border-border pb-2">
                <div className="flex items-center gap-2">
                  <Network_2 size={13} className="text-emerald-400" />
                   <span className="text-[11px] font-bold tracking-tight text-foreground">Telemetry &amp; Polling Engine</span>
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
        <div className="space-y-2 border border-border bg-surface-1 p-3">
           <div className="flex items-center justify-between border-b border-border pb-2">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span className="text-[11px] font-bold tracking-tight text-foreground">Live Traffic &amp; Interface Throughput</span>
               <span className="rounded-none border border-border bg-surface-1 px-1.5 py-0.5 text-[8.5px] font-bold font-mono uppercase tracking-wider text-muted-foreground">{trafficIntelligence.sourceLabel}</span>
            </div>
            {liveNas.last_seen && (
               <div className="flex items-center gap-1.5 rounded-none border border-border bg-surface-1 px-2 py-0.5">
                <RecentlyViewed size={10} className="text-muted-foreground" />
                <span className="text-[10px] font-medium text-muted-foreground">Updated {format(new Date(liveNas.last_seen), "HH:mm:ss")}</span>
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-0.5">
             <div className="group flex items-center justify-between rounded-none border border-border bg-surface-0 p-3 transition-colors hover:border-emerald-500/30">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
                  <ArrowDownLeft size={16} />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-semibold tracking-tight text-foreground-secondary">{trafficIntelligence.ingressLabel}</span>
                  <span className="max-w-[180px] truncate text-[10px] font-medium text-muted-foreground">{trafficIntelligence.sourceDetail}</span>
                </div>
              </div>
              <div className="text-xl font-bold font-mono text-emerald-400 tabular-nums tracking-tight pl-2">
                {formatThroughput(trafficIntelligence.ingressBps)}
              </div>
            </div>

             <div className="group flex items-center justify-between rounded-none border border-border bg-surface-0 p-3 transition-colors hover:border-sky-500/30">
              <div className="flex items-center gap-2.5">
                 <div className="shrink-0 rounded-none border border-sky-500/20 bg-sky-500/10 p-2 text-sky-400">
                  <ArrowUpRight size={16} />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-semibold tracking-tight text-foreground-secondary">{trafficIntelligence.egressLabel}</span>
                  <span className="max-w-[180px] truncate text-[10px] font-medium text-muted-foreground">{trafficIntelligence.sourceDetail}</span>
                </div>
              </div>
               <div className="pl-2 text-xl font-bold font-mono tracking-tight text-sky-400 tabular-nums">
                {formatThroughput(trafficIntelligence.egressBps)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Flatten Overview cards and nested controls onto the shared semantic surface ladder.
// REASON  : Mixed hardcoded backgrounds, card shadows, and colored hover decoration obscured operational hierarchy.
// IMPACT  : NAS detail Overview tab presentation only.
// REF     : NAS-UI-POLISH-2026-09-20
