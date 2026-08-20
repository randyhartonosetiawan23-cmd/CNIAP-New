// [2026-08-18] Antigravity
// CHANGE : Added QuickCopy helper for one-click IP/MAC copying and tightened cell affordances.
// REASON : Enable fast terminal/SSH/WinBox copy-paste workflows directly from the NAS table rows.
// IMPACT : NasTable Identity and Device Info columns interactivity and operator ergonomics.
// REF : NAS-TABLE-QUICK-COPY-2026-08-18

// [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Scope NAS traffic by effective WAN tags and label SNMP directions as Rx/Tx or WAN download/upload.
// REASON  : Ingress/egress was interpreted as subscriber direction even when the observation point was LAN-facing.
// IMPACT  : NAS inventory traffic column semantics.
// REF     : NAS-TRAFFIC-DIRECTION-AUDIT-2026-07-16

// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE : Replaced loose NAS SLA table types with explicit response/period contracts.
// REASON : Preserve per-row SLA rendering while satisfying zero-warning TypeScript/ESLint standards.
// IMPACT : NasTable SLA column typing and unused aggregate SLA prop removal.
// REF : NAS-SLA-TYPE-SAFETY-2026-07-05

// [2026-05-24] Antigravity
// CHANGE : Merged Telemetry and Status columns into a single "Status & Telemetry" column, separated tooltips per badge, and fixed layout wrapping.
// REASON : User wanted individual tooltips on each sub-badge, and preventing telemetry badges wrapping to ensure a neat NOC table grid.
// IMPACT : NAS table column width, layout wrap prevention, and badge-specific tooltips.
// REF : none

// [2026-05-17] engineer@sistem.id
// CHANGE : Configured accessorKey and enabled sortable: true across all main workspace columns.
// REASON : Satisfy user request ("pada tabel tbmaah asc/desc") to restore ASC/DESC network sorting capability.
// IMPACT : NAS Inventory table interactivity.
// REF : INVENTORY-SORTING-OVERHAUL

// [2026-05-17] engineer@sistem.id
// CHANGE : Replaced Traffic (In/Out) with Traffic (Ingress / Egress) and Rx/Tx with Ingress/Egress labels.
// REASON : Satisfy user request ("in out atu rx/tx ganti jadi ingres. egress") to align with industry standard network terminology.
// IMPACT : NAS Inventory table traffic column naming.
// REF : METRICS-INGRESS-EGRESS

// [2026-05-17] engineer@sistem.id
// CHANGE : Enabled 10-row constant grid layout under empty states by raising minRows to 10.
// REASON : Satisfy user request ("pastikan ada row 10 gitu, kalau emang gak ada data jadi berasa harus ngisi gitu") to incentivize data synchronization.
// IMPACT : NAS Inventory table layout.
// REF : NOC-GRID-MINROWS-10

// [2026-05-17] engineer@sistem.id
// CHANGE : Standardized border radius of empty action buttons and pagination select wrapper from rounded-sm to rounded.
// REASON : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT : NAS Inventory table empty states, footer controls.
// REF : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-09] Antigravity
// CHANGE : Overhauled NasTable for maximum operational density (WinBox 4.0 style)
// REASON : Implement infrastructure-grade table density and semantic status visualization
// IMPACT : NAS Inventory table
// REF : NOC-OPERATIONAL-REDSIGN

// [2026-05-25] Codex
// CHANGE : Reduced repeated site lookups, tightened table action affordances, and shortened verbose telemetry copy.
// REASON : Improve scan speed and remove incidental render work in the highest-density NAS table.
// IMPACT : NasTable rendering, row actions, and empty-state focus behavior.
// REF : NAS-TABLE-ENTERPRISE-PASS-2026-05-25

"use client";

import React, { useMemo, useEffect, useRef, useState } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import {
  Edit,
  TrashCan as Trash,
  Launch as ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Filter,
  BareMetalServer,
  Activity,
  Network_2,
  Copy,
  Checkmark,
  Tree,
  List,
} from '@carbon/icons-react';
import { cn, formatMacAddress } from '@/lib/utils';
import { apiPost } from '@/lib/api-client';
import { useToast } from '@/context/ToastContext';
import type { NasSlaPeriodSummary, NasSlaResponse } from '@/types';
import type { NasRow } from '../nas-inventory.types';
import {
  formatUptime,
  deriveSlaBadge,
  getTrafficDirectionLabels,
  getWanInterfaceNames,
  getNasCapabilities,
  getNasDeviceRole,
  getNasParentId,
  extractExtraData,
  buildNasHierarchy,
  type NasTreeNode,
} from './nas-inventory.utils';

function QuickCopy({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!text || text === 'N/A' || text === '--') return;
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? 'Copied to clipboard!' : `Copy ${label || text}`}
      aria-label={copied ? 'Copied to clipboard' : `Copy ${label || text}`}
      className="inline-flex items-center justify-center p-1 rounded text-zinc-500 hover:text-sky-300 hover:bg-zinc-800/60 transition-colors focus:outline-none shrink-0"
    >
      {copied ? (
        <Checkmark size={11} className="text-emerald-400 shrink-0" />
      ) : (
        <Copy size={11} className="opacity-40 hover:opacity-100 transition-opacity shrink-0 text-zinc-400" />
      )}
    </button>
  );
}

type NasTelemetryBadgeState = 'healthy' | 'degraded' | 'stale' | 'inactive' | 'unknown' | 'disabled';

function NasTelemetryBadge({ label, state, title }: { label: string; state: NasTelemetryBadgeState; title: string }) {
  return (
    <span
      title={title}
      className={cn(
        'px-1.5 py-0.5 text-[8px] font-mono font-bold tracking-tight rounded-[3px] whitespace-nowrap cursor-help transition-colors',
        state === 'healthy' && 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20',
        state === 'degraded' && 'text-amber-400 bg-amber-500/10 border border-amber-500/20',
        state === 'stale' && 'text-sky-400 bg-sky-500/10 border border-sky-500/20',
        state === 'inactive' && 'text-zinc-500 bg-zinc-900/60 border border-zinc-800/40',
        state === 'unknown' && 'text-rose-400 bg-rose-500/10 border border-rose-500/20',
        state === 'disabled' && 'text-zinc-600 bg-zinc-950/40 border border-zinc-800/30 opacity-40',
      )}
    >
      {label}
    </span>
  );
}

type NasSlaTone = 'success' | 'warning' | 'danger' | 'neutral';

function getNasSlaToneClasses(color: NasSlaTone): { status: string; dot: string; value: string; badgeBg: string } {
 switch (color) {
 case 'success':
 return {
 status: 'text-emerald-400',
 dot: 'bg-emerald-400',
 value: 'text-zinc-100',
 badgeBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
 };
 case 'warning':
 return {
 status: 'text-amber-400',
 dot: 'bg-amber-400',
 value: 'text-zinc-100',
 badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
 };
 case 'danger':
 return {
 status: 'text-rose-400',
 dot: 'bg-rose-400',
 value: 'text-zinc-100',
 badgeBg: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
 };
 default:
 return {
 status: 'text-zinc-500',
 dot: 'bg-zinc-500',
 value: 'text-zinc-400',
 badgeBg: 'bg-zinc-800/50 text-zinc-400 border-zinc-700/40',
 };
 }
}

export function formatNasSlaCell(uptime24h: number | null | undefined, slaTarget: number = 99.9) {
 const badge = deriveSlaBadge(uptime24h, slaTarget);

 return {
 badge,
 valueLabel: uptime24h !== null && uptime24h !== undefined ? `${uptime24h.toFixed(2)}%` : '---',
 periodLabel: '24h',
 targetLabel: `target ${slaTarget.toFixed(1)}%`,
 contextLabel: `24h window · target ${slaTarget.toFixed(1)}%`,
 ariaLabel: uptime24h !== null && uptime24h !== undefined
 ? `${badge.label} SLA. ${uptime24h.toFixed(2)} percent uptime in the last 24 hours. Target ${slaTarget.toFixed(1)} percent.`
 : `SLA unavailable. Target ${slaTarget.toFixed(1)} percent.`,
 };
}

interface NasTableProps {
 data: NasRow[];
 sites: { id: number; name: string; code: string }[];
 onEdit: (nas: NasRow) => void;
 onDelete: (nas: NasRow) => void;
 onAnalytics: (nas: NasRow) => void;
 loading: boolean;
 selectedNas?: NasRow[];
 onSelectionChange?: (selected: NasRow[]) => void;
 hidePagination?: boolean;
 footer?: React.ReactNode;
 onAddNas?: () => void;
 hasActiveFilters?: boolean;
 onClearFilters?: () => void;
 onRefresh?: () => void;
 nasSlaMap?: Map<number, NasSlaResponse>;
}

export function NasTable({
 data,
 sites,
 onEdit,
 onDelete,
 onAnalytics,
 loading,
 selectedNas = [],
 onSelectionChange = () => { },
 hidePagination = false,
 footer: _footer,
 onAddNas,
 hasActiveFilters,
 onClearFilters,
 onRefresh,
 nasSlaMap = new Map()
}: NasTableProps): React.ReactElement {


  const { showSuccess, showError } = useToast();
  const [probingNasId, setProbingNasId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'hierarchy' | 'flat'>('hierarchy');
  const [collapsedParentIds, setCollapsedParentIds] = useState<Set<number>>(new Set());

  const toggleParentCollapse = (id: number) => {
    setCollapsedParentIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => setCollapsedParentIds(new Set());
  const collapseAll = () => {
    const parentIds = new Set<number>();
    data.forEach(d => {
      const children = data.filter(c => getNasParentId(c) === d.id);
      if (children.length > 0) parentIds.add(d.id);
    });
    setCollapsedParentIds(parentIds);
  };

  const processedData = useMemo(() => {
    if (viewMode === 'hierarchy') {
      return buildNasHierarchy(data, collapsedParentIds);
    }
    return data;
  }, [data, viewMode, collapsedParentIds]);

  const siteNameById = useMemo(() => {
    return new Map(sites.map((site) => [site.id, site.name] as const));
  }, [sites]);

  // [2026-05-26] Codex
  // CHANGE : Precompute WAN-aware traffic values outside table cell renderers.
  // REASON : High-density NAS tables should avoid repeated interface reductions per render/cell.
  // IMPACT : NasTable render cost and traffic column consistency.
  // REF : NAS-RUST-SNMP-STABILITY
  const rowTrafficById = useMemo(() => {
    const values = new Map<number, { ingress: number; egress: number; wanAggregated: boolean }>();
    data.forEach((n) => {
      const wanList = getWanInterfaceNames(n.interface_info);
      let ingress = n.traffic_in_bps || 0;
      let egress = n.traffic_out_bps || 0;
      let wanAggregated = false;

      if (wanList.length > 0 && Array.isArray(n.interfaces)) {
        const filteredIfaces = n.interfaces.filter((iface) => iface && wanList.includes(iface.name));
        if (filteredIfaces.length > 0) {
          ingress = filteredIfaces.reduce((acc, iface) => acc + (iface.traffic_in_bps || 0), 0);
          egress = filteredIfaces.reduce((acc, iface) => acc + (iface.traffic_out_bps || 0), 0);
          wanAggregated = true;
        }
      }

      values.set(n.id, { ingress, egress, wanAggregated });
    });
    return values;
  }, [data]);

  const handleProbeRadius = async (n: NasRow) => {
    if (probingNasId !== null) return;
    setProbingNasId(n.id);
    try {
      const res = await apiPost<{ is_active: boolean; message: string }>(`/radius/nas/${n.id}/probe-radius`, {});
      if (res.is_active) {
        showSuccess(res.message);
        if (onRefresh) {
          onRefresh();
        }
      } else {
        showError(res.message);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to trigger active RADIUS probe.';
      showError(message);
    } finally {
      setProbingNasId(null);
    }
  };

  const clearBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (data.length === 0 && hasActiveFilters) {
      // Focus the Clear Filters CTA for keyboard users
      clearBtnRef.current?.focus();
    }
  }, [data.length, hasActiveFilters]);

  const columns: Column<NasRow>[] = useMemo(() => [
    {
      header: 'Identity',
      accessorKey: 'shortname',
      sortable: true,
      size: 330,
      className: 'w-full',
      cell: (n) => {
        const role = getNasDeviceRole(n);
        const treeNode = n as NasTreeNode;
        const isChild = Boolean(treeNode._isChild);
        const hasChildren = Boolean(treeNode._hasChildren);
        const isCollapsed = hasChildren && collapsedParentIds.has(n.id);
        const childCount = treeNode._childCount ?? 0;
        const isLastChild = Boolean(treeNode._isLastChild);

        return (
          <div className={cn(
            "group/id flex w-full min-w-0 items-center justify-between gap-1.5 py-1",
            isChild && "pl-6 relative"
          )}>
            {/* Tree Branch Connector Line */}
            {isChild && (
              <div
                className={cn(
                  "absolute left-2.5 top-0 w-3.5 border-l-2 border-zinc-700/80 pointer-events-none",
                  isLastChild
                    ? "h-1/2 border-b-2 rounded-bl-sm"
                    : "h-full border-b-2 rounded-bl-sm"
                )}
              />
            )}

            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              {/* Collapse/Expand Toggle for Parent Nodes */}
              {hasChildren && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleParentCollapse(n.id);
                  }}
                  title={isCollapsed ? `Expand ${childCount} sub-devices` : `Collapse ${childCount} sub-devices`}
                  aria-label={isCollapsed ? `Expand ${childCount} sub-devices` : `Collapse ${childCount} sub-devices`}
                  className="p-1 -ml-1 text-zinc-400 hover:text-sky-300 hover:bg-zinc-800/60 rounded transition-colors"
                >
                  {isCollapsed ? <ChevronRight size={13} className="text-sky-400" /> : <ChevronDown size={13} className="text-zinc-400" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => onAnalytics(n)}
                title={`Open analytics for ${n.shortname || n.nasname}`}
                className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none transition-colors hover:bg-white/[0.02] focus-visible:ring-2 focus-visible:ring-sky-500/40 rounded py-0.5"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[12.5px] font-semibold tracking-tight text-zinc-50 transition-colors group-hover/id:text-sky-300" title={n.shortname || n.nasname}>
                      {n.shortname || n.nasname}
                    </span>

                    {/* Role Badges with Distinct Semantic Colors */}
                    {role === 'core_nas' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[8px] font-mono font-bold rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 uppercase shrink-0">
                        <BareMetalServer size={10} className="shrink-0" />
                        CORE
                      </span>
                    )}
                    {role === 'access_point' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[8px] font-mono font-bold rounded bg-sky-500/10 text-sky-400 border border-sky-500/25 uppercase shrink-0">
                        <Activity size={10} className="shrink-0" />
                        AP
                      </span>
                    )}
                    {role === 'switch' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[8px] font-mono font-bold rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/25 uppercase shrink-0">
                        <Network_2 size={10} className="shrink-0" />
                        SW
                      </span>
                    )}

                    {/* Child Count Tag on Parent */}
                    {hasChildren && (
                      <span className="inline-flex items-center px-1.5 py-0.5 text-[8.5px] font-mono font-bold rounded bg-sky-950/70 text-sky-300 border border-sky-700/50 tracking-tight shrink-0">
                        {childCount} {childCount === 1 ? 'sub-device' : 'sub-devices'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[10px] font-medium tabular-nums leading-none text-zinc-500">
                      {n.nasname}
                    </span>
                    {isChild && treeNode._parentNas && (
                      <span className="text-[9.5px] text-zinc-400 font-sans truncate hover:text-sky-300 transition-colors" title={`Managed under ${treeNode._parentNas.shortname || treeNode._parentNas.nasname}`}>
                        ↳ Uplink: <strong className="text-zinc-300 font-medium">{treeNode._parentNas.shortname || treeNode._parentNas.nasname}</strong>
                      </span>
                    )}
                  </div>
                </div>
                <ExternalLink size={10} className="mt-0.5 shrink-0 opacity-0 transition-opacity text-sky-400 group-hover/id:opacity-70" />
              </button>
            </div>
            <QuickCopy text={n.nasname} label="IP address" />
          </div>
        );
      }
    },
    {
      header: 'Device Info',
      accessorKey: 'vendor',
      sortable: true,
      size: 220,
      cell: (n) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-zinc-400 font-medium tabular-nums text-[11px] whitespace-nowrap">
            {n.vendor || n.type || 'Generic'} {n.model ? `/ ${n.model}` : ''}
          </span>
          <div className="flex items-center gap-1 text-[10px] text-zinc-400 font-medium tabular-nums whitespace-nowrap">
            <span>MAC:</span>
            {n.management_mac ? (
              <QuickCopy text={formatMacAddress(n.management_mac)} label="MAC address" />
            ) : (
              <span className="text-zinc-500">--</span>
            )}
          </div>
        </div>
      )
    },
    {
      header: 'Connectivity',
      accessorKey: 'nasname',
      sortable: true,
      size: 220,
      cell: (n) => {
        const treeNode = n as NasTreeNode;
        const extra = extractExtraData(n);
        const isDhcp = extra.ip_discovery_mode === 'dhcp_mac';

        return (
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="text-zinc-300 font-medium tabular-nums text-[11px]">
                Port: {n.ports || 1812} / SNMP: {n.snmp_version?.startsWith('v') ? n.snmp_version : `v${n.snmp_version || '2c'}`}
              </span>
              {isDhcp && (
                <span className="px-1 py-0.2 rounded text-[8px] font-mono font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30">
                  DHCP
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-zinc-400 font-medium whitespace-nowrap">
              <span>{n.site_id ? siteNameById.get(n.site_id) || 'Default Site' : 'Default Site'}</span>
              {treeNode._isChild && treeNode._parentNas && (
                <span className="text-[9px] text-sky-400/80 font-mono">
                  · {treeNode._parentNas.nasname}
                </span>
              )}
            </div>
          </div>
        );
      }
    },
    {
      header: 'Uptime',
      accessorKey: 'uptime_seconds',
      sortable: true,
      size: 130,
      cell: (n) => (
        <div className="flex flex-col justify-center min-h-[32px]">
          <span className="text-zinc-100 font-semibold tabular-nums text-[11px] whitespace-nowrap">
            {n.uptime_seconds ? formatUptime(n.uptime_seconds) : 'no telemetry'}
          </span>
        </div>
      )
    },
    {
      header: 'Status & Telemetry',
      accessorKey: 'is_online',
      sortable: true,
      size: 220,
      cell: (n) => {
        let label = 'Online';
        let bg = 'bg-emerald-500/10';
        let color = 'text-emerald-400';
        let dotColor = 'bg-emerald-400';
        let tooltip = 'Operational: active services are healthy.';
        let animateDot = false;

        const caps = getNasCapabilities(n);
        const channels = n.telemetry_channels;
        const snmpChannel = channels?.snmp;
        const rawSnmpState = snmpChannel?.state || (n.is_snmp_active ? 'healthy' : 'inactive');
        const snmpState: NasTelemetryBadgeState = !caps.includes('snmp') ? 'disabled' : rawSnmpState;

        if (!n.is_enabled && caps.includes('radius')) {
          label = 'Disabled';
          bg = 'bg-zinc-900';
          color = 'text-zinc-500';
          dotColor = 'bg-zinc-600';
          tooltip = 'Administratively disabled.';
        } else if (!n.is_online && caps.includes('icmp')) {
          label = 'Offline';
          bg = 'bg-rose-500/10';
          color = 'text-rose-400';
          dotColor = 'bg-rose-400';
          animateDot = true;
          const secretNote = caps.includes('radius') && !n.has_secret ? ' Shared RADIUS secret is also missing.' : '';
          tooltip = `No ICMP response.${secretNote}`;
        } else if (caps.includes('snmp') && snmpState !== 'healthy') {
          label = snmpState === 'stale' ? 'SNMP Stale' : snmpState === 'degraded' ? 'SNMP Degraded' : 'SNMP Timeout';
          bg = 'bg-amber-500/10';
          color = 'text-amber-400';
          dotColor = 'bg-amber-400';
          animateDot = true;
          const snmpVer = n.snmp_version?.toUpperCase() || 'v2c';
          const snmpPort = n.snmp_port || 161;
          const reason = snmpChannel?.reason || 'snmp_poll_inactive';
          const lastSeen = snmpChannel?.last_seen ? ` Last sample: ${snmpChannel.last_seen}.` : '';
          if (n.snmp_version === 'v3') {
            const secName = n.snmp_security_name || '(none)';
            tooltip = `SNMP ${snmpVer} ${snmpState}. Reason: ${reason}. Security name ${secName}. Port ${snmpPort}.${lastSeen}`;
          } else {
            const community = n.community ? 'configured' : 'empty';
            tooltip = `SNMP ${snmpVer} ${snmpState}. Reason: ${reason}. Community ${community}. Port ${snmpPort}.${lastSeen}`;
          }
        } else if (caps.includes('radius') && !n.is_radius_active) {
          const sessions = n.active_sessions ?? 0;
          const hasSeen = !!n.last_radius_seen;
          const hasSecret = n.has_secret;
          const lastSeenStr = hasSeen
            ? new Date(n.last_radius_seen!).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' })
            : null;

          if (sessions > 0) {
            label = 'RADIUS Silent';
            bg = 'bg-orange-500/10';
            color = 'text-orange-400';
            dotColor = 'bg-orange-400';
            animateDot = true;
            if (!hasSecret) {
              tooltip = `RADIUS traffic missing. ${sessions} active session(s). Shared secret not set.`;
            } else {
              tooltip = `RADIUS traffic missing. ${sessions} active session(s). Check secret and ports.`;
            }
          } else {
            label = 'Online';
            bg = 'bg-emerald-500/10';
            color = 'text-emerald-400';
            dotColor = 'bg-emerald-400';
            animateDot = false;
            tooltip = hasSeen
              ? `Operational (Ping & SNMP healthy). RADIUS idle. Last activity: ${lastSeenStr}.`
              : !hasSecret
              ? 'Operational (Ping & SNMP healthy). RADIUS idle. Shared secret not set.'
              : 'Operational (Ping & SNMP healthy). RADIUS idle.';
          }
        }

        // ── LAYERED BORDER STATUS (Ping/SNMP Infrastructure Health) ───
        let borderColor = 'border-emerald-500/30';
        if (!n.is_enabled && caps.includes('radius')) {
          borderColor = 'border-zinc-800';
        } else {
          const isPingHigh = typeof n.latency_ms === 'number' && n.latency_ms > 100;
          const isLossHigh = typeof n.packet_loss === 'number' && n.packet_loss > 10;
          const isPingFailed = !n.is_online;

          if (caps.includes('icmp') && (isPingFailed || isPingHigh || isLossHigh)) {
            borderColor = 'border-rose-500/80 border-2';
            tooltip = `Infrastructure Issue: ${tooltip}`;
          } else if (caps.includes('snmp') && !n.is_snmp_active) {
            borderColor = 'border-amber-500/80 border-2';
            tooltip = `Telemetry Issue: ${tooltip}`;
          } else {
            tooltip = `Healthy Infrastructure: ${tooltip}`;
          }
        }

        // Determine ICMP Reachability state from the canonical channel first.
        const isPingFailed = !n.is_online;
        const isPingHigh = typeof n.latency_ms === 'number' && n.latency_ms > 100;
        const icmpChannelState = channels?.icmp?.state;
        let icmpState: NasTelemetryBadgeState = 'healthy';
        if (!caps.includes('icmp')) icmpState = 'disabled';
        else if (!n.is_enabled && caps.includes('radius')) icmpState = 'inactive';
        else if (icmpChannelState === 'healthy' || icmpChannelState === 'degraded' || icmpChannelState === 'stale' || icmpChannelState === 'inactive' || icmpChannelState === 'unknown') icmpState = icmpChannelState;
        else if (isPingFailed) icmpState = 'unknown';
        else if (isPingHigh) icmpState = 'degraded';

        const pingLatencyStr = typeof n.latency_ms === 'number' ? `${n.latency_ms.toFixed(3)} ms` : 'N/A';
        const packetLossStr = typeof n.packet_loss === 'number' ? `${n.packet_loss}%` : 'No Data';

        const flowState: NasTelemetryBadgeState = !caps.includes('flow') ? 'disabled' : (channels?.flow?.state || 'inactive');
        const radState: NasTelemetryBadgeState = !caps.includes('radius') ? 'disabled' : (channels?.radius?.state || (n.is_radius_active ? 'healthy' : 'inactive'));

        const rows = [
          [
            'ICMP',
            icmpState,
            icmpState === 'disabled'
              ? 'ICMP Monitoring: DISABLED'
              : `ICMP Reachability Check: ${icmpState === 'healthy' ? 'ONLINE' : icmpState === 'degraded' ? 'LATENCY ALERT' : icmpState === 'stale' ? 'STALE (no recent ping)' : icmpState === 'unknown' ? 'HOST UNREACHABLE' : 'DISABLED'} | Latency: ${pingLatencyStr} | Packet Loss: ${packetLossStr}${channels?.icmp?.last_seen ? ` | Last Seen: ${channels.icmp.last_seen}` : ''}${channels?.icmp?.reason ? ` | Reason: ${channels.icmp.reason}` : ''}`
          ],
          [
            'SNMP',
            snmpState,
            snmpState === 'disabled'
              ? 'SNMP Poller: DISABLED for this device'
              : `SNMP Query Poller: ${channels?.snmp?.state ? channels.snmp.state.toUpperCase() : (n.is_snmp_active ? 'HEALTHY' : 'TIMEOUT')} | Fetching system metrics and interface states.${channels?.snmp?.last_seen ? ` | Last Seen: ${channels.snmp.last_seen}` : ''}`
          ],
          [
            'FLOW',
            flowState,
            flowState === 'disabled'
              ? 'Flow Telemetry: DISABLED'
              : `NetFlow Traffic Engine: ${channels?.flow?.state ? channels.flow.state.toUpperCase() : 'INACTIVE'} | Capturing aggregate flow telemetry and traffic attribution.${channels?.flow?.last_seen ? ` | Last Seen: ${channels.flow.last_seen}` : ''}`
          ],
          [
            'DNS',
            channels?.dns?.state || 'inactive',
            `DNS Traffic Telemetry: ${channels?.dns?.state ? channels.dns.state.toUpperCase() : 'INACTIVE'} | Processing client DNS queries.${channels?.dns?.last_seen ? ` | Last Seen: ${channels.dns.last_seen}` : ''}`
          ],
          [
            'RAD',
            radState,
            radState === 'disabled'
              ? 'RADIUS AAA: DISABLED (Standalone AP/Switch)'
              : `RADIUS AAA Engine: ${channels?.radius?.state ? channels.radius.state.toUpperCase() : (n.is_radius_active ? 'HEALTHY' : 'IDLE')} | Handling user authentication and accounting sessions.${n.last_radius_seen ? ` | Last Active: ${new Date(n.last_radius_seen).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' })}` : ''}`
          ],
        ] as const;

        return (
          <div className="flex flex-col gap-1.5 py-1 select-none">
            <div className="flex justify-start">
              <div className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[10px] font-semibold border cursor-help whitespace-nowrap",
                bg, color, borderColor
              )} title={tooltip}>
                <div className={cn(
                  "w-1.5 h-1.5 rounded-full shrink-0",
                  dotColor,
                  animateDot && "animate-pulse"
                )} />
                <span>{label}</span>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {rows.map(([lbl, st, title]) => (
                <NasTelemetryBadge key={lbl} label={lbl} state={st} title={title} />
              ))}
            </div>
          </div>
        );
      }
    },
    {
      header: 'Sessions',
      accessorKey: 'active_sessions',
      sortable: true,
      align: 'center',
      size: 100,
      cell: (n) => {
 const sessions = n.active_sessions ?? 0;
 const isHigh = sessions > 800;
 return (
 <div className="flex flex-col items-center gap-1">
 <span className={cn(
 "font-bold tabular-nums text-[12px] leading-none",
 !n.is_enabled ? "text-zinc-600 font-medium" : isHigh ? "text-amber-400" : "text-blue-400"
 )}>
 {!n.is_enabled ? '--' : sessions.toLocaleString('en-US')}
 </span>
 <div className="h-1 w-12 bg-zinc-800 rounded-full overflow-hidden">
 <div
 className={cn("h-full transition-all duration-500", !n.is_enabled ? "bg-zinc-800" : isHigh ? "bg-amber-500/60" : "bg-blue-500/60")}
 style={{ width: `${!n.is_enabled ? 0 : Math.min(100, (sessions / 1000) * 100)}%` }}
 />
 </div>
 </div>
 );
 }
 },
 {
    header: 'Traffic (Rx / Tx)',
    accessorKey: 'traffic_in_bps',
    sortable: true,
    align: 'center',
    size: 175,
    cell: (n) => {
      // [DATE: 2026-07-30] [randyhartonosetiawan23@mhs.politala.ac.id]
      // CHANGE  : Standardized Traffic (Rx/Tx) column label formatting with whitespace-nowrap and NOC arrows.
      // REASON  : Fix inconsistent line breaks ('Transmitted' / '(Tx)' wrapping on some rows while 'Received (Rx)' stayed 1 line) and eliminate redundant text clutter.
      // IMPACT  : NAS table Traffic column visual consistency and row alignment across all devices.
      // REF     : NAS-TABLE-TRAFFIC-FORMAT-2026-07-30
      const formatBandwidth = (bps: number) => {
        if (!n.is_enabled) return '--';
        const mbps = bps / 1000000;
        return mbps >= 1000
          ? `${(mbps / 1000).toFixed(2)} Gbps`
          : `${mbps.toFixed(1)} Mbps`;
      };

      const traffic = rowTrafficById.get(n.id) || { ingress: n.traffic_in_bps || 0, egress: n.traffic_out_bps || 0, wanAggregated: false };
      const rxBps = traffic.ingress;
      const txBps = traffic.egress;
      const isWanAggregated = traffic.wanAggregated;
      const directionLabels = getTrafficDirectionLabels(isWanAggregated);

      return (
        <div className="flex items-center gap-2 tabular-nums text-[11px] font-semibold justify-center">
          {isWanAggregated && (
            <span className="text-[8px] font-bold text-cyan-400 px-1 py-0.5 bg-cyan-950/60 border border-cyan-800/40 rounded tracking-tighter shrink-0" title="Sum of tagged WAN uplink interfaces">
              WAN
            </span>
          )}
          <div className="flex items-center gap-3">
            <div className="flex flex-col items-end">
              <span className="text-zinc-500 text-[9px] font-medium tracking-tight whitespace-nowrap" title={directionLabels.received}>
                ↓ {isWanAggregated ? 'Down' : 'Rx'}
              </span>
              <span className={cn("leading-none whitespace-nowrap font-bold tabular-nums text-[11px]", !n.is_enabled ? "text-zinc-600 font-medium" : "text-emerald-400")}>
                {formatBandwidth(rxBps)}
              </span>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-zinc-500 text-[9px] font-medium tracking-tight whitespace-nowrap" title={directionLabels.transmitted}>
                ↑ {isWanAggregated ? 'Up' : 'Tx'}
              </span>
              <span className={cn("leading-none whitespace-nowrap font-bold tabular-nums text-[11px]", !n.is_enabled ? "text-zinc-600 font-medium" : "text-blue-400")}>
                {formatBandwidth(txBps)}
              </span>
            </div>
          </div>
        </div>
      );
    }
  },
 {
 header: 'Latency',
 accessorKey: 'latency_ms',
 sortable: true,
 align: 'center',
 size: 130,
 cell: (n) => {
 const lat = typeof n.latency_ms === 'number' ? n.latency_ms : 0;
 const hasLat = typeof n.latency_ms === 'number' && n.is_enabled;
 return (
 <span className={cn(
 "font-semibold tabular-nums text-[12px] whitespace-nowrap",
 !n.is_enabled ? 'text-zinc-500' : lat > 100 ? 'text-rose-400' : lat > 50 ? 'text-amber-400' : 'text-emerald-400'
 )}>
 {hasLat ? `${lat.toFixed(3)} ms` : '--'}
 </span>
 );
 }
 },
 {
 header: 'CPU / Temp',
 accessorKey: 'cpu_percent',
 sortable: true,
 align: 'center',
 size: 110,
 cell: (n) => {
 const cpu = typeof n.cpu_percent === 'number' ? n.cpu_percent : null;
 const temp = typeof n.cpu_temperature === 'number' ? n.cpu_temperature : null;
 
 return (
 <div className="flex flex-col items-center gap-0.5 whitespace-nowrap">
 <span className={cn(
 "font-bold tabular-nums text-[12px] leading-none",
 cpu === null ? "text-zinc-600 font-medium" : cpu > 80 ? "text-rose-400 animate-pulse" : cpu > 50 ? "text-amber-400" : "text-zinc-100"
 )}>
 {cpu !== null ? `${cpu.toFixed(1)}%` : '--'}
 </span>
 <span className={cn(
 "text-[10px] tabular-nums font-semibold leading-none mt-0.5",
 temp === null ? "text-zinc-700" : temp > 75 ? "text-rose-400 font-bold" : temp > 55 ? "text-amber-400 font-semibold" : "text-zinc-500"
 )}>
 {temp !== null ? `${temp.toFixed(1)}°C` : '--'}
 </span>
 </div>
 );
 }
 },
 {
    header: 'Outage / SLA',
    id: 'outage_sla',
    size: 160,
    align: 'left',
    cell: (n) => {
      // [DATE: 2026-07-30] [randyhartonosetiawan23@mhs.politala.ac.id]
      // CHANGE  : Redesigned Outage / SLA table cell from 3-line bloated layout into sleek 2-line inline enterprise NOC layout.
      // REASON  : Eliminate redundant context subtext ('24h' repeated twice, 3-line cell height) and reduce AI slop aesthetic.
      // IMPACT  : NAS table Outage / SLA column density and visual professionalism.
      // REF     : NAS-TABLE-SLA-REDESIGN-2026-07-30
      const slaData = nasSlaMap.get(n.id);
      const period24h = slaData?.periods?.find((p: NasSlaPeriodSummary) => p.period_label === '24h');
      const uptime24h = period24h?.uptime_percentage ?? null;
      const slaTarget = slaData?.sla_target_pct ?? 99.9;
      const slaDisplay = formatNasSlaCell(uptime24h, slaTarget);
      const slaTone = getNasSlaToneClasses(slaDisplay.badge.color);
      return (
        <div
          className="flex flex-col items-start justify-center py-0.5 gap-1"
          aria-label={slaDisplay.ariaLabel}
          title={slaDisplay.ariaLabel}
        >
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className={cn('font-bold tabular-nums text-[12px] leading-none tracking-tight', slaTone.value)}>
              {slaDisplay.valueLabel}
            </span>
            <span className={cn('inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-mono font-semibold leading-none', slaTone.badgeBg)}>
              <span className={cn('h-1 w-1 rounded-full shrink-0', slaTone.dot)} />
              {slaDisplay.badge.label}
            </span>
          </div>
          <span className="text-[10px] font-medium text-zinc-500 leading-none tabular-nums whitespace-nowrap">
            24h · Tgt {slaTarget.toFixed(1)}%
          </span>
        </div>
      );
    }
  }
  ], [siteNameById, onAnalytics, rowTrafficById, nasSlaMap, collapsedParentIds]);

  return (
    <div className="relative bg-zinc-950 space-y-2">
      {/* Table Hierarchy & Layout Control Strip */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#090b10] border border-zinc-800/80 rounded-md">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">View Layout:</span>
          <div className="flex items-center bg-[#12151e] border border-zinc-800 rounded p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('hierarchy')}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold transition-all",
                viewMode === 'hierarchy'
                  ? "bg-sky-500 text-zinc-950 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              )}
            >
              <Tree size={12} />
              <span>Tree Hierarchy</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('flat')}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold transition-all",
                viewMode === 'flat'
                  ? "bg-sky-500 text-zinc-950 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              )}
            >
              <List size={12} />
              <span>Flat Table</span>
            </button>
          </div>

          {viewMode === 'hierarchy' && (
            <div className="flex items-center gap-1 pl-2 border-l border-zinc-800/80">
              <button
                type="button"
                onClick={expandAll}
                className="px-2 py-0.5 text-[9.5px] font-medium text-zinc-400 hover:text-sky-300 hover:bg-zinc-800/60 rounded transition-colors"
              >
                Expand All
              </button>
              <span className="text-zinc-700">·</span>
              <button
                type="button"
                onClick={collapseAll}
                className="px-2 py-0.5 text-[9.5px] font-medium text-zinc-400 hover:text-sky-300 hover:bg-zinc-800/60 rounded transition-colors"
              >
                Collapse All
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono text-zinc-500">
            Showing <strong className="text-zinc-300">{processedData.length}</strong> of {data.length} records
          </span>
        </div>
      </div>

      <DataTable<NasRow>
        data={processedData}
        columns={columns}
        loading={loading}
        actions={(n: NasRow) => (
          <div className="flex items-center justify-center gap-1 opacity-40 group-hover:opacity-100 transition-all duration-200">
            <button
              type="button"
              onClick={() => handleProbeRadius(n)}
              disabled={probingNasId === n.id}
              title="Active Bidirectional RADIUS Probe (UDP 3799 Loopback)"
              aria-label={`Probe RADIUS on ${n.shortname || n.nasname}`}
              className={cn(
                "p-1.5 text-zinc-500 hover:text-amber-400 hover:bg-zinc-800 transition-all rounded",
                probingNasId === n.id && "animate-spin text-amber-500"
              )}
            >
              <Activity size={14} />
            </button>
            <button
              type="button"
              onClick={() => onEdit(n)}
              title={`Edit ${n.shortname || n.nasname}`}
              aria-label={`Edit ${n.shortname || n.nasname}`}
              className="p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition-all rounded"
            >
              <Edit size={14} />
            </button>
            <button
              type="button"
              onClick={() => onAnalytics(n)}
              title={`Open analytics for ${n.shortname || n.nasname}`}
              aria-label={`Open analytics for ${n.shortname || n.nasname}`}
              className="p-1.5 text-zinc-500 hover:text-sky-400 hover:bg-zinc-800 transition-all rounded"
            >
              <ExternalLink size={14} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(n)}
              title={`Delete ${n.shortname || n.nasname}`}
              aria-label={`Delete ${n.shortname || n.nasname}`}
              className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-all rounded"
            >
              <Trash size={14} />
            </button>
          </div>
        )}
        enableRowSelection
        _selectedRows={selectedNas}
        onSelectionChange={onSelectionChange}
        density="compact"
        hidePagination={hidePagination}
        borderless
        rowClassName={cn("group transition-all duration-200", data.length === 0 && hasActiveFilters ? "opacity-40" : "")}
        pageSize={10}
        minRows={10}
        emptyAction={data.length === 0 ? (
          hasActiveFilters ? (
            <button
              ref={clearBtnRef}
              type="button"
              onClick={onClearFilters}
              className="mt-2 h-9 px-6 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold rounded transition-all"
            >
              Clear filters
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onAddNas?.()}
              className="mt-2 h-9 px-6 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold rounded transition-all"
            >
              Add NAS
            </button>
          )
        ) : null}
      emptyIcon={hasActiveFilters ? <Filter size={28} className="text-zinc-700" /> : <BareMetalServer size={28} className="text-zinc-700" />}
      emptyTitle={hasActiveFilters ? "No matching NAS devices found" : "No NAS devices registered"}
      emptyDescription={hasActiveFilters ? "Adjust search query or filter criteria to view devices." : "Register a NAS router or gateway to begin RADIUS authentication & telemetry."}
      footer={(table) => (
        <td colSpan={11} className="px-4 py-3 bg-zinc-950 border-t border-zinc-800/50">
          {data.length > 0 && (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400">
                <span className="text-zinc-100 font-bold">{data.length}</span> devices synchronized
                {table.getPageCount() > 1 && (
                  <span className="text-zinc-500 font-sans text-[10px] pl-1">
                    (Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()})
                  </span>
                )}
              </div>

 <div className="flex items-center gap-6">
 {!hidePagination && (
 <div className="flex items-center gap-2">
 <span className="text-[10px] font-bold text-zinc-500 tracking-wider">Rows per page</span>
 <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded overflow-hidden">
 {[10, 20, 50, 100].map((size) => (
 <button
 type="button"
 key={size}
 onClick={() => table.setPageSize(size)}
 className={cn(
 "px-2.5 py-0.5 text-[10px] font-bold transition-all border-r last:border-0 border-zinc-800 tabular-nums",
 table.getState().pagination.pageSize === size
 ? "bg-zinc-800 text-zinc-100"
 : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900"
 )}
 >
 {size}
 </button>
 ))}
 </div>
 </div>
 )}

 {table.getPageCount() > 1 && (
 <div className="flex items-center gap-1 border-l border-zinc-800/60 pl-6">
 <button
 type="button"
 onClick={() => table.previousPage()}
 disabled={!table.getCanPreviousPage()}
 aria-label="Previous page"
 className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded"
 >
 <ChevronLeft size={14} />
 </button>
 <button
 type="button"
 onClick={() => table.nextPage()}
 disabled={!table.getCanNextPage()}
 aria-label="Next page"
 className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded"
 >
 <ChevronRight size={14} />
 </button>
 </div>
 )}
 </div>
 </div>
 )}
 </td>
 )}
 />
 </div>
 );
}
