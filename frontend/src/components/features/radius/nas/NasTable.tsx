// [DATE: 2026-09-23] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Migrate all hardcoded zinc-* color tokens to semantic enterprise tokens.
// REASON  : Eliminate theme-coupling to dark zinc palette; ensure full Midnight/Dawn compatibility via surface-0/1, border, muted-foreground, and foreground tokens.
// IMPACT  : NAS table cell coloring, status badges, SLA tone, traffic labels, latency, CPU/temp, sessions bar, pagination controls, and empty-state CTAs. No logic changed.
// REF     : NAS-UIX-POLISH-ENTERPRISE-2026-09-23
//
// CHANGE  : Refine NAS view controls and reduce the decorative registry frame to six rows.
// REASON  : The high-contrast active segment and ten-row empty canvas overwhelmed small device fleets.
// IMPACT  : NAS registry control hierarchy and table density only; device data and hierarchy behavior are unchanged.
// REF     : NAS-REGISTRY-DENSITY-POLISH-2026-09-20

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Compact NAS selectors and improve table-control responsiveness and focus visibility.
// REASON  : Selection boxes dominated the identity column and dense controls did not wrap cleanly.
// IMPACT  : NAS inventory table presentation and accessibility only.
// REF     : NAS-UI-POLISH-2026-09-20

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize NAS table layout controls and row action focus states.
// REASON  : View mode and analytics controls used blue as generic actions instead of the shared neutral control treatment.
// IMPACT  : Table presentation and keyboard focus only; sorting, selection, probing, and row handlers remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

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

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Gate NAS row actions and empty-state creation by authenticated permissions.
// REASON      : Read-only operators must not receive active RADIUS probes or NAS mutation controls.
// RISK        : Client permission state may be stale; the FastAPI authorization boundary remains authoritative.
// MITIGATION  : Fail closed when permissions are absent and keep analytics available as a read-only action.
// TESTING     : NAS read-only and privileged action-visibility regression tests.
// APPROVAL    : Pending repository review.
// REF         : NAS-PROBE-RBAC-2026-09-03
// ============================================================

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
  Copy,
  Checkmark,
  Tree,
  List,
} from '@/lib/icons/carbon';
import { cn, formatMacAddress } from '@/lib/utils';
import { apiPost } from '@/lib/api-client';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { NasSlaPeriodSummary, NasSlaResponse } from '@/types';
import type { NasRow } from '../nas-inventory.types';
import {
  formatUptime,
  formatSlaTarget,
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
       className="inline-flex items-center justify-center p-1 rounded-none text-muted-foreground hover:text-foreground hover:bg-surface-highlight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background shrink-0"
    >
      {copied ? (
        <Checkmark size={11} className="text-emerald-400 shrink-0" />
      ) : (
        <Copy size={11} className="opacity-40 hover:opacity-100 transition-opacity shrink-0 text-muted-foreground" />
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
        state === 'stale' && 'text-amber-400 bg-amber-500/10 border border-amber-500/20',
        state === 'inactive' && 'text-muted-foreground bg-surface-1 border border-border',
        state === 'unknown' && 'text-rose-400 bg-rose-500/10 border border-rose-500/20',
        state === 'disabled' && 'text-muted-foreground/40 bg-surface-0 border border-border/30 opacity-40',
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
 value: 'text-foreground',
 badgeBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
 };
 case 'warning':
 return {
 status: 'text-amber-400',
 dot: 'bg-amber-400',
 value: 'text-foreground',
 badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
 };
 case 'danger':
 return {
 status: 'text-rose-400',
 dot: 'bg-rose-400',
 value: 'text-foreground',
 badgeBg: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
 };
 default:
 return {
 status: 'text-muted-foreground',
 dot: 'bg-muted-foreground',
 value: 'text-muted-foreground',
 badgeBg: 'bg-surface-1 text-muted-foreground border-border',
 };
 }
}

export function formatNasSlaCell(uptime24h: number | null | undefined, slaTarget: number = 99.9) {
 const badge = deriveSlaBadge(uptime24h, slaTarget);

 return {
 badge,
 valueLabel: uptime24h !== null && uptime24h !== undefined && Number.isFinite(uptime24h) ? `${uptime24h.toFixed(3)}%` : '---',
 periodLabel: '24h',
 targetLabel: `target ${formatSlaTarget(slaTarget)}%`,
 contextLabel: `24h window · target ${formatSlaTarget(slaTarget)}%`,
 ariaLabel: uptime24h !== null && uptime24h !== undefined && Number.isFinite(uptime24h)
 ? `${badge.label} SLA. ${uptime24h.toFixed(3)} percent uptime in the last 24 hours. Target ${formatSlaTarget(slaTarget)} percent.`
 : `SLA unavailable. Target ${formatSlaTarget(slaTarget)} percent.`,
 };
}

interface NasTableProps {
 data: NasRow[];
 // [DATE: 2026-09-20] The loaded cursor window is independent from locally filtered data.
 loadedCount?: number;
 availableTotal?: number | null;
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
 loadedCount = data.length,
 availableTotal,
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
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('radius:write');
  const canProbe = hasPermission('radius:coa');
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
    // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Give the leading identity and IP columns explicit minimum widths.
    // REASON  : Stretching Identity to 100% let the browser shrink leading operator context in the wide table.
    // IMPACT  : NAS inventory horizontal scrolling and leading-column readability.
    // REF     : NAS-LEADING-COLUMN-CLIPPING-2026-08-22
    {
      id: 'identity',
      header: 'Identity',
      accessorKey: 'shortname',
      sortable: true,
      size: 330,
      className: 'min-w-[330px]',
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
            {isChild && (
              <div className="flex items-center text-border-strong shrink-0 select-none -ml-1 mr-0.5 pointer-events-none">
                <svg width="16" height="22" viewBox="0 0 16 22" fill="none" className="text-border-strong">
                  <path
                    d={isLastChild ? "M3 0v11a4 4 0 0 0 4 4h8" : "M3 0v22M3 11a4 4 0 0 0 4 4h8"}
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            )}

            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              {hasChildren && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleParentCollapse(n.id);
                  }}
                  title={isCollapsed ? `Expand ${childCount} sub-devices` : `Collapse ${childCount} sub-devices`}
                  aria-label={isCollapsed ? `Expand ${childCount} sub-devices` : `Collapse ${childCount} sub-devices`}
                   className="p-1 -ml-1 text-muted-foreground hover:text-foreground hover:bg-surface-highlight rounded-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  {isCollapsed ? <ChevronRight size={13} className="text-sky-400" /> : <ChevronDown size={13} className="text-muted-foreground" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => onAnalytics(n)}
                title={`Open analytics for ${n.shortname || n.nasname}`}
                 className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none transition-colors hover:bg-surface-highlight focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background rounded-none py-0.5"
              >
                 <span className="font-semibold text-foreground truncate group-hover/id:text-foreground transition-colors text-[13px]">
                  {n.shortname || n.nasname}
                </span>

                {role === 'core_nas' && (
                  <span className="px-1.5 py-0.5 text-[9px] font-bold tracking-wider rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0 uppercase">
                    CORE
                  </span>
                )}
                {role === 'switch' && (
                  <span className="px-1.5 py-0.5 text-[9px] font-bold tracking-wider rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0 uppercase">
                    SW
                  </span>
                )}
                {role === 'access_point' && (
                  <span className="px-1.5 py-0.5 text-[9px] font-bold tracking-wider rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 shrink-0 uppercase">
                    AP
                  </span>
                )}

                {hasChildren && (
                  <span className="text-[10px] text-sky-400/90 font-medium bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.2 rounded-full shrink-0">
                    {childCount} sub-{childCount === 1 ? 'device' : 'devices'}
                  </span>
                )}
              </button>
            </div>
          </div>
        );
      }
    },
    {
      id: 'ip_address',
      header: 'IP Address',
      accessorKey: 'nasname',
      sortable: true,
      size: 200,
      className: 'min-w-[200px]',
      cell: (n) => {
        const extra = extractExtraData(n);
        const isDhcp = extra.ip_discovery_mode === 'dhcp_mac';
        const treeNode = n as NasTreeNode;
        const parentName = treeNode._parentNas?.shortname || treeNode._parentNas?.nasname;

        return (
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-mono text-foreground tabular-nums text-xs">{n.nasname}</span>
              <QuickCopy text={n.nasname} label="IP address" />
              {isDhcp && (
                <span className="px-1.5 py-0.2 text-[9px] font-bold tracking-tight rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 shrink-0">
                  DHCP
                </span>
              )}
            </div>
            {treeNode._isChild && parentName && (
              <span className="text-[10px] text-muted-foreground font-medium flex items-center gap-1 truncate" title={`Uplink router: ${parentName}`}>
                <span className="text-muted-foreground">↳</span>
                <span className="truncate">{parentName}</span>
              </span>
            )}
          </div>
        );
      }
    },
    {
      id: 'device_info',
      header: 'Device Info',
      accessorKey: 'vendor',
      sortable: true,
      size: 220,
      cell: (n) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-muted-foreground font-medium tabular-nums text-[11px] whitespace-nowrap">
            {n.vendor || n.type || 'Generic'} {n.model ? `/ ${n.model}` : ''}
          </span>
          <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-medium tabular-nums whitespace-nowrap">
            <span>MAC:</span>
            {n.management_mac ? (
              <>
                <span className="font-mono text-foreground text-[10px]">{formatMacAddress(n.management_mac)}</span>
                <QuickCopy text={formatMacAddress(n.management_mac)} label="MAC address" />
              </>
            ) : (
              <span className="text-muted-foreground/50">--</span>
            )}
          </div>
        </div>
      )
    },
    {
      id: 'connectivity',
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
              <span className="text-foreground font-medium tabular-nums text-[11px]">
                Port: {n.ports || 1812} / SNMP: {n.snmp_version?.startsWith('v') ? n.snmp_version : `v${n.snmp_version || '2c'}`}
              </span>
              {isDhcp && (
                <span className="px-1 py-0.2 rounded text-[8px] font-mono font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30">
                  DHCP
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-medium whitespace-nowrap">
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
      id: 'uptime',
      header: 'Uptime',
      accessorKey: 'uptime_seconds',
      sortable: true,
      size: 130,
      cell: (n) => (
        <div className="flex flex-col justify-center min-h-[32px]">
          <span className="text-foreground font-semibold tabular-nums text-[11px] whitespace-nowrap">
            {n.uptime_seconds ? formatUptime(n.uptime_seconds) : 'no telemetry'}
          </span>
        </div>
      )
    },
    {
      id: 'status_telemetry',
      header: 'Status & Telemetry',
      accessorKey: 'is_online',
      sortable: true,
      size: 220,
      cell: (n) => {
        const caps = getNasCapabilities(n);
        const channels = n.telemetry_channels;

        // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Prefer canonical ICMP/SNMP channel freshness over legacy activity booleans.
        // REASON  : A stale backend channel was promoted to healthy whenever an older boolean or latency value stayed truthy.
        // IMPACT  : NAS primary status plus ICMP/SNMP badges and tooltips; no API contract change.
        // REF     : NAS-CANONICAL-CHANNEL-PRECEDENCE-2026-08-22
        // 1. Precise Protocol Channel States
        const hasLivePing = typeof n.latency_ms === 'number' && n.latency_ms > 0;
        const isDeviceOnline = Boolean(n.is_online || hasLivePing);
        const isPingHigh = typeof n.latency_ms === 'number' && n.latency_ms > 100;
        const canonicalIcmpState = channels?.icmp?.state;
        const icmpState: NasTelemetryBadgeState = !caps.includes('icmp')
          ? 'disabled'
          : canonicalIcmpState && canonicalIcmpState !== 'unknown'
          ? (canonicalIcmpState === 'healthy' && isPingHigh ? 'degraded' : canonicalIcmpState)
          : isDeviceOnline
          ? (isPingHigh ? 'degraded' : 'healthy')
          : 'unknown';

        const canonicalSnmpState = channels?.snmp?.state;
        const snmpState: NasTelemetryBadgeState = !caps.includes('snmp')
          ? 'disabled'
          : canonicalSnmpState && canonicalSnmpState !== 'unknown'
          ? canonicalSnmpState
          : n.is_snmp_active
          ? 'healthy'
          : 'inactive';

        const flowTrafficActive = (n.traffic_in_bps || 0) > 0 || (n.traffic_out_bps || 0) > 0;
        const flowState: NasTelemetryBadgeState = !caps.includes('flow')
          ? 'disabled'
          : flowTrafficActive || channels?.flow?.state === 'healthy'
          ? 'healthy'
          : 'inactive';

        const dnsState: NasTelemetryBadgeState = !caps.includes('dns')
          ? 'disabled'
          : channels?.dns?.state === 'healthy'
          ? 'healthy'
          : 'inactive';

        const radState: NasTelemetryBadgeState = !caps.includes('radius')
          ? 'disabled'
          : n.is_radius_active || channels?.radius?.state === 'healthy'
          ? 'healthy'
          : 'inactive';

        // 2. Primary Status Badge
        let label = 'Online';
        let bg = 'bg-emerald-500/10';
        let color = 'text-emerald-400';
        let dotColor = 'bg-emerald-400';
        let tooltip = 'Operational: active services are healthy.';
        let animateDot = false;
        const isDeviceUnreachable = caps.includes('icmp')
          ? icmpState === 'inactive' || icmpState === 'unknown'
          : !isDeviceOnline;
        const hasStaleTelemetry = icmpState === 'stale' || snmpState === 'stale';
        const hasDegradedTelemetry = icmpState === 'degraded' || snmpState === 'degraded';
        const hasSnmpAlert = caps.includes('snmp') && snmpState !== 'healthy' && snmpState !== 'disabled';

        if (!n.is_enabled && caps.includes('radius')) {
          label = 'Disabled';
          bg = 'bg-surface-1';
          color = 'text-muted-foreground';
          dotColor = 'bg-muted-foreground/50';
          tooltip = 'Administratively disabled.';
        } else if (isDeviceUnreachable) {
          label = 'Offline';
          bg = 'bg-rose-500/10';
          color = 'text-rose-400';
          dotColor = 'bg-rose-400';
          animateDot = true;
          const secretNote = caps.includes('radius') && !n.has_secret ? ' Shared RADIUS secret is also missing.' : '';
          tooltip = `No ICMP response.${secretNote}`;
        } else if (hasStaleTelemetry) {
          label = 'Telemetry stale';
          bg = 'bg-amber-500/10';
          color = 'text-amber-400';
          dotColor = 'bg-amber-400';
          animateDot = true;
          tooltip = 'One or more canonical telemetry samples are older than the freshness policy.';
        } else if (hasDegradedTelemetry) {
          label = 'Degraded';
          bg = 'bg-amber-500/10';
          color = 'text-amber-400';
          dotColor = 'bg-amber-400';
          animateDot = true;
          tooltip = 'One or more canonical telemetry channels report degraded health.';
        } else if (hasSnmpAlert) {
          label = 'SNMP Alert';
          bg = 'bg-amber-500/10';
          color = 'text-amber-400';
          dotColor = 'bg-amber-400';
          animateDot = true;
          tooltip = `Host responds to ping, but SNMP polling timed out.`;
        } else {
          label = 'Online';
          bg = 'bg-emerald-500/10';
          color = 'text-emerald-400';
          dotColor = 'bg-emerald-400';
          animateDot = false;
          tooltip = 'Operational: ping and active telemetry healthy.';
        }

        // Layered border status
        let borderColor = 'border-emerald-500/30';
        if (!n.is_enabled && caps.includes('radius')) {
          borderColor = 'border-border';
        } else if (isDeviceUnreachable) {
          borderColor = 'border-rose-500/80 border-2';
        } else if (hasStaleTelemetry || hasDegradedTelemetry || hasSnmpAlert) {
          borderColor = 'border-amber-500/80 border-2';
        }

        const pingLatencyStr = typeof n.latency_ms === 'number' ? `${n.latency_ms.toFixed(3)} ms` : 'N/A';
        const packetLossStr = typeof n.packet_loss === 'number' ? `${n.packet_loss}%` : 'No Data';

        const rows = [
          [
            'ICMP',
            icmpState,
            icmpState === 'disabled'
              ? 'ICMP Monitoring: DISABLED'
              : `ICMP Reachability Check: ${icmpState === 'healthy' ? 'ONLINE' : icmpState === 'degraded' ? 'LATENCY ALERT' : icmpState === 'stale' ? 'STALE (no recent ping)' : icmpState === 'inactive' ? 'INACTIVE' : 'HOST UNREACHABLE'} | Latency: ${pingLatencyStr} | Packet Loss: ${packetLossStr}${channels?.icmp?.last_seen ? ` | Last Seen: ${channels.icmp.last_seen}` : ''}`
          ],
          [
            'SNMP',
            snmpState,
            snmpState === 'disabled'
              ? 'SNMP Poller: DISABLED for this device'
              : `SNMP Query Poller: ${snmpState === 'healthy' ? 'HEALTHY' : snmpState === 'degraded' ? 'DEGRADED' : snmpState === 'stale' ? 'STALE' : snmpState === 'inactive' ? 'INACTIVE' : 'UNKNOWN'} | Fetching system metrics and interface states.${channels?.snmp?.last_seen ? ` | Last Seen: ${channels.snmp.last_seen}` : ''}`
          ],
          [
            'FLOW',
            flowState,
            flowState === 'disabled'
              ? 'Flow Telemetry: DISABLED'
              : `NetFlow Traffic Engine: ${flowState === 'healthy' ? 'ACTIVE' : 'INACTIVE'} | Capturing aggregate flow telemetry and traffic attribution.`
          ],
          [
            'DNS',
            dnsState,
            dnsState === 'disabled'
              ? 'DNS Tracking: DISABLED'
              : `DNS Traffic Telemetry: ${dnsState === 'healthy' ? 'ACTIVE' : 'INACTIVE'} | Processing client DNS queries.`
          ],
          [
            'RAD',
            radState,
            radState === 'disabled'
              ? 'RADIUS AAA: DISABLED (Standalone AP/Switch)'
              : `RADIUS AAA Engine: ${n.is_radius_active ? 'HEALTHY' : 'IDLE'} | Handling user authentication and accounting sessions.${n.last_radius_seen ? ` | Last Active: ${new Date(n.last_radius_seen).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' })}` : ''}`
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
      id: 'sessions',
      header: 'Sessions',
      accessorKey: 'active_sessions',
      sortable: true,
      align: 'center',
      size: 100,
      cell: (n) => {
 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Distinguish a genuine zero from a missing session sample.
 // REASON  : Null active_sessions rendered as "0", conflating no telemetry sample with an idle device.
 // IMPACT  : NAS Sessions column display; boundary normalization now supplies number or null only.
 // REF     : NAS-ACTIVE-SESSIONS-NUMERIC-BOUNDARY-2026-08-22
 const hasSessionSample = typeof n.active_sessions === 'number';
 const sessions = typeof n.active_sessions === 'number' ? n.active_sessions : 0;
 const isHigh = sessions > 800;
 return (
 <div className="flex flex-col items-center gap-1">
 <span className={cn(
 "font-bold tabular-nums text-[12px] leading-none",
 !n.is_enabled ? "text-muted-foreground/50 font-medium" : isHigh ? "text-amber-400" : "text-sky-400"
 )}>
 {!n.is_enabled || !hasSessionSample ? '--' : sessions.toLocaleString('en-US')}
 </span>
 <div className="h-1 w-12 bg-border rounded-full overflow-hidden">
 <div
 className={cn("h-full transition-colors duration-500", !n.is_enabled ? "bg-border" : isHigh ? "bg-amber-500/60" : "bg-sky-500/60")}
               />
            </div>
          </div>
        );
      }
    },
    {
      id: 'traffic',
      header: 'Traffic (Rx / Tx)',
      accessorKey: 'traffic_in_bps',
      sortable: true,
      align: 'center',
      size: 175,
      cell: (n) => {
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
                <span className="text-muted-foreground text-[9px] font-medium tracking-tight whitespace-nowrap" title={directionLabels.received}>
                  ↓ {isWanAggregated ? 'Down' : 'Rx'}
                </span>
                <span className={cn("leading-none whitespace-nowrap font-bold tabular-nums text-[11px]", !n.is_enabled ? "text-muted-foreground/40 font-medium" : "text-emerald-400")}>
                  {formatBandwidth(rxBps)}
                </span>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-muted-foreground text-[9px] font-medium tracking-tight whitespace-nowrap" title={directionLabels.transmitted}>
                  ↑ {isWanAggregated ? 'Up' : 'Tx'}
                </span>
                <span className={cn("leading-none whitespace-nowrap font-bold tabular-nums text-[11px]", !n.is_enabled ? "text-muted-foreground/40 font-medium" : "text-sky-400")}>
                  {formatBandwidth(txBps)}
                </span>
              </div>
            </div>
          </div>
        );
      }
    },
    {
      id: 'latency',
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
            !n.is_enabled ? 'text-muted-foreground/50' : lat > 100 ? 'text-rose-400' : lat > 50 ? 'text-amber-400' : 'text-emerald-400'
          )}>
            {hasLat ? `${lat.toFixed(3)} ms` : '--'}
          </span>
        );
      }
    },
    {
      id: 'cpu_temp',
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
              cpu === null ? "text-muted-foreground/40 font-medium" : cpu > 80 ? "text-rose-400 animate-pulse" : cpu > 50 ? "text-amber-400" : "text-foreground"
            )}>
              {cpu !== null ? `${cpu.toFixed(1)}%` : '--'}
            </span>
            <span className={cn(
              "text-[10px] tabular-nums font-semibold leading-none mt-0.5",
              temp === null ? "text-muted-foreground/30" : temp > 75 ? "text-rose-400 font-bold" : temp > 55 ? "text-amber-400 font-semibold" : "text-muted-foreground"
            )}>
              {temp !== null ? `${temp.toFixed(1)}°C` : '--'}
            </span>
          </div>
        );
      }
    },
    {
      id: 'outage_sla',
      header: 'Outage / SLA',
      size: 160,
      align: 'left',
      cell: (n) => {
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
            <span className="text-[10px] font-medium text-muted-foreground leading-none tabular-nums whitespace-nowrap">
              24h · Tgt {formatSlaTarget(slaTarget)}%
            </span>
          </div>
        );
      }
    }
  ], [siteNameById, onAnalytics, rowTrafficById, nasSlaMap, collapsedParentIds]);

  return (
    <div className="relative bg-surface-0 space-y-2">
      {/* [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
          CHANGE  : Promote inventory view controls to a readable segmented toolbar and compact record summary.
          REASON  : The previous 20px-tall controls were visually lost inside the wide registry canvas.
          IMPACT  : NAS inventory layout controls and summary presentation only.
          REF     : NAS-UI-POLISH-VISIBLE-2026-09-20 */}
       <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border bg-surface-1/70 px-4 py-2.5">
         <div className="flex min-w-0 flex-wrap items-center gap-3">
           <span className="text-xs font-semibold text-foreground-secondary">Inventory view</span>
            <div aria-label="Inventory view" className="flex items-center gap-0.5 border border-border bg-surface-0 p-0.5">
             <button
              type="button"
              onClick={() => setViewMode('hierarchy')}
              aria-pressed={viewMode === 'hierarchy'}
              className={cn(
                "flex h-8 items-center gap-1.5 border border-transparent px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                viewMode === 'hierarchy'
                   ? "border-primary/40 bg-primary/10 text-foreground"
                   : "text-muted-foreground hover:bg-surface-highlight hover:text-foreground"
              )}
            >
              <Tree size={12} />
              <span>Tree Hierarchy</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('flat')}
              aria-pressed={viewMode === 'flat'}
              className={cn(
                "flex h-8 items-center gap-1.5 border border-transparent px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                viewMode === 'flat'
                   ? "border-primary/40 bg-primary/10 text-foreground"
                   : "text-muted-foreground hover:bg-surface-highlight hover:text-foreground"
              )}
            >
              <List size={12} />
              <span>Flat Table</span>
            </button>
          </div>

          {viewMode === 'hierarchy' && (
            <div className="flex items-center gap-1 border-l border-border pl-3">
              <button
                type="button"
                onClick={expandAll}
                 className="min-h-8 border border-transparent px-2.5 text-[10px] font-medium text-muted-foreground transition-colors hover:border-border hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={collapseAll}
                 className="min-h-8 border border-transparent px-2.5 text-[10px] font-medium text-muted-foreground transition-colors hover:border-border hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                Collapse All
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span
            aria-label={`${processedData.length} visible, ${loadedCount} loaded, ${availableTotal ?? loadedCount} available`}
            className="border border-border bg-surface-0 px-3 py-1.5 text-[10px] font-mono text-muted-foreground tabular-nums"
          >
             {/* [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
                 CHANGE  : Disclose visible, loaded, and available scopes independently.
                 REASON  : Client-side filters and sorting operate only on the loaded cursor window.
                 IMPACT  : NAS inventory scope clarity; pagination and filtering behavior are unchanged.
                 REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20 */}
             <strong className="text-foreground-secondary">{processedData.length}</strong> visible · {loadedCount} loaded · {availableTotal ?? loadedCount} available
          </span>
        </div>
      </div>

      <DataTable<NasRow>
        data={processedData}
        columns={columns}
        loading={loading}
        actions={(n: NasRow) => (
          <div className="flex items-center justify-center gap-1 opacity-70 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100">
            {canProbe && (
              <button
                type="button"
                onClick={() => handleProbeRadius(n)}
                disabled={probingNasId === n.id}
                title="Active Bidirectional RADIUS Probe (UDP 3799 Loopback)"
                aria-label={`Probe RADIUS on ${n.shortname || n.nasname}`}
                className={cn(
                   "p-1.5 text-muted-foreground hover:text-amber-400 hover:bg-surface-highlight transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  probingNasId === n.id && "animate-spin text-amber-500"
                )}
              >
                <Activity size={14} />
              </button>
            )}
            {canWrite && (
              <button
                type="button"
                onClick={() => onEdit(n)}
              title={`Edit ${n.shortname || n.nasname}`}
              aria-label={`Edit ${n.shortname || n.nasname}`}
               className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-surface-highlight transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Edit size={14} />
            </button>
            )}
            <button
              type="button"
              onClick={() => onAnalytics(n)}
              title={`Open analytics for ${n.shortname || n.nasname}`}
              aria-label={`Open analytics for ${n.shortname || n.nasname}`}
               className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-surface-highlight transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <ExternalLink size={14} />
            </button>
            {canWrite && (
              <button
                type="button"
                onClick={() => onDelete(n)}
                title={`Delete ${n.shortname || n.nasname}`}
                aria-label={`Delete ${n.shortname || n.nasname}`}
                 className="p-1.5 text-muted-foreground hover:text-rose-400 hover:bg-surface-highlight transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <Trash size={14} />
              </button>
            )}
          </div>
        )}
        enableRowSelection
        selectionSize="sm"
        selectionBoxClassName="h-3.5 w-3.5 border"
        _selectedRows={selectedNas}
        onSelectionChange={onSelectionChange}
        density="compact"
        hidePagination={hidePagination}
        borderless
        rowClassName={cn("group transition-colors duration-200", data.length === 0 && hasActiveFilters ? "opacity-40" : "")}
        // [2026-08-21] Server-paginated mode renders every received row:
        // an internal 10-row window over keyset pages hid records and
        // produced misleading page controls. Legacy client-side mode keeps
        // pageSize 10. REF: NAS-TABLE-REMOTE-PAGINATION-2026-08-21
        pageSize={hidePagination ? Math.max(processedData.length, 1) : 10}
        minRows={6}
        emptyAction={data.length === 0 ? (
           hasActiveFilters ? (
             // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
             // CHANGE  : Use the semantic primary-action token for filter recovery.
             // REASON  : Empty-state recovery is the sole primary action and must satisfy the global action contract.
             // IMPACT  : NAS empty filtered-state CTA presentation only.
             // REF     : NAS-UI-POLISH-VISIBLE-2026-09-20
             <button
              ref={clearBtnRef}
              type="button"
              onClick={onClearFilters}
               className="mt-2 h-9 bg-action-primary px-6 text-[11px] font-bold text-action-primary-foreground transition-colors hover:bg-action-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Clear filters
            </button>
          ) : canWrite ? (
            <button
              type="button"
              onClick={() => onAddNas?.()}
              className="mt-2 h-9 px-6 bg-action-primary text-action-primary-foreground text-[11px] font-bold transition-colors hover:bg-action-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Add NAS
            </button>
          ) : null
        ) : null}
      emptyIcon={hasActiveFilters ? <Filter size={28} className="text-border-strong" /> : <BareMetalServer size={28} className="text-border-strong" />}
      emptyTitle={hasActiveFilters ? "No matching NAS devices found" : "No NAS devices registered"}
      emptyDescription={hasActiveFilters ? "Adjust search query or filter criteria to view devices." : "Register a NAS router or gateway to begin RADIUS authentication & telemetry."}
      footer={(table) => (
        <td colSpan={table.getVisibleFlatColumns().length} className="px-4 py-3 bg-surface-1 border-t border-border">
          {/* [2026-08-22] Derive span from composed selection/data/action columns. REF: NAS-FRONTEND-STABILITY-AUDIT-2026-08-22 */}
                {data.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
                      <span className="text-foreground font-bold">{loadedCount}</span> devices synchronized
                      {!hidePagination && table.getPageCount() > 1 && (
                        <span className="text-muted-foreground/60 font-sans text-[10px] pl-1">
                          (Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()})
                        </span>
                      )}
                    </div>

 <div className="flex flex-wrap items-center gap-3 sm:gap-6">
 {!hidePagination && (
 <div className="flex items-center gap-2">
 <span className="text-[10px] font-bold text-muted-foreground tracking-wider">Rows per page</span>
 <div className="flex items-center bg-surface-0 border border-border rounded-none overflow-hidden">
 {[10, 20, 50, 100].map((size) => (
 <button
 type="button"
 key={size}
 onClick={() => table.setPageSize(size)}
 aria-pressed={table.getState().pagination.pageSize === size}
 className={cn(
 "px-2.5 py-0.5 text-[10px] font-bold transition-colors border-r last:border-0 border-border tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
 table.getState().pagination.pageSize === size
 ? "bg-surface-1 text-foreground"
 : "text-muted-foreground hover:text-foreground hover:bg-surface-highlight"
 )}
 >
 {size}
 </button>
 ))}
 </div>
 </div>
 )}

 {!hidePagination && table.getPageCount() > 1 && (
 <div className="flex items-center gap-1 border-l border-border pl-6">
 <button
 type="button"
 onClick={() => table.previousPage()}
 disabled={!table.getCanPreviousPage()}
 aria-label="Previous page"
 className="p-1 hover:bg-surface-highlight text-muted-foreground hover:text-foreground disabled:opacity-20 transition-colors border border-border rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 >
 <ChevronLeft size={14} />
 </button>
 <button
 type="button"
 onClick={() => table.nextPage()}
 disabled={!table.getCanNextPage()}
 aria-label="Next page"
 className="p-1 hover:bg-surface-highlight text-muted-foreground hover:text-foreground disabled:opacity-20 transition-colors border border-border rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
