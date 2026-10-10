// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Preserve raw SNMP sample timestamps and exclude stale interface counters from active diagnostics.
// REASON  : Time-only conversion lost date provenance, while stale counters were treated as current faults.
// IMPACT  : NAS Audit & SLA diagnostic freshness and timestamp accuracy.
// REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Adopt shared accessible tabs and responsive header, content, and footer geometry.
// REASON  : Seven visual-only tabs and non-wrapping telemetry controls degraded keyboard and mobile use.
// IMPACT  : NAS detail modal navigation and presentation only.
// REF     : NAS-UI-POLISH-2026-09-20

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize NAS detail modal navigation and refresh controls to the neutral enterprise action scale.
// REASON  : Generic navigation controls used blue focus and active treatments that competed with telemetry colors.
// IMPACT  : Detail modal presentation and keyboard focus only; telemetry, tabs, and refresh behavior remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-07-12] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Standardized NAS detail modal chrome, width, tab copy, and reduced decorative motion.
// REASON  : NAS page will be the visual baseline; the previous detail modal was cramped and visually inconsistent across tabs.
// IMPACT  : NAS detail modal presentation, tab readability, and operator scan ergonomics.
// REF     : NAS-UI-BASELINE-2026-07-12

// [2026-05-17] engineer@sistem.id
// CHANGE : Standardized border radius of modal dialogs, inputs, checkboxes, panels, buttons, and badges from rounded-sm/rounded-t-sm to rounded/rounded-t.
// REASON : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT : NAS operational view, forms, detail views, and bulk actions.
// REF : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE : Migrated tab and sync icons to completely unique Carbon icons that do not clash with sidebar navigation.
// REASON : User requirement to eliminate cognitive overlap/confusion between the main sidebar and modal view tabs.
// IMPACT : NAS Detail modal tab icons, sync status indicators, visual telemetry consistency.
// REF : ICON-UNIQUENESS-STEALTH

// [2026-05-25] Codex
// CHANGE : Increased modal hierarchy clarity with calmer surfaces, better spacing, and more legible telemetry plates.
// REASON : Make deep-dive investigation readable without forcing the operator to parse dense micro-UI.
// IMPACT : NasDetailModal dialog chrome, telemetry cards, and interface tag affordances.
// REF : NAS-DETAIL-MODAL-POLISH-2026-05-25

"use client";

// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-07-07] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Separate NAS interface link status from telemetry freshness and clarify monthly ledger provenance.
// REASON      : Operators must not see a fresh sample as proof that a physical interface is operationally up.
// RISK        : Visual semantics change in the NAS detail interface table.
// MITIGATION  : Revert this file if operator workflow regressions are observed.
// TESTING     : Targeted ESLint, TypeScript check, Vite build, live API validation.
// APPROVAL    : pending reviewer
// REF         : NAS-DETAIL-INTERFACE-VALIDITY-2026-07-07
// ============================================================

// [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add tab-scoped telemetry query enablement and explicit flow freshness presentation.
// REASON  : Hidden NAS tabs must not poll expensive telemetry, and failed summaries must not look live.
// IMPACT  : NAS detail query scheduling, flow status semantics, and operator observability.
// REF     : NAS-TELEMETRY-QUERY-GATING-2026-09-02

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Gate NAS interface-tag mutations by radius:write.
// REASON      : Read-only users must not receive interface metadata mutation affordances in NAS Detail.
// RISK        : Client RBAC state can be stale; backend PATCH authorization remains authoritative.
// MITIGATION  : Render tags as read-only labels and retain a handler-level permission guard.
// TESTING     : NAS Detail mutation-control regression tests and browser RBAC verification.
// APPROVAL    : Pending repository review.
// REF         : NAS-PROBE-RBAC-2026-09-03
// ============================================================

import React from 'react';
import { cn } from '@/lib/utils';
import { apiFetch } from '@/lib/api-client';
import { type Column } from '@/components/ui/DataTable';
import {
 Dialog,
 DialogContent,
 DialogClose,
 DialogTitle,
} from "@/components/ui/Dialog";
import {
 Close,
 Information,
 Catalog,
 RecentlyViewed,
 Network_2,
 ChartLine,
 Globe,
 Task
} from '@/lib/icons/carbon';
import { NasDnsForensics } from './NasDnsForensics';
import { NasOverviewTab } from './NasOverviewTab';
import { NasIntelligenceTab } from './NasIntelligenceTab';
import { NasInventoryTab } from './NasInventoryTab';
import { NasNetworkTab } from './NasNetworkTab';
import { type NasRow } from '../nas-inventory.types';
import { discoverNasInterfaces } from '@/services/radius-api';
import { getZabbixHost, type ZabbixHost } from '@/services/zabbix-api';
import type { Nas, NasTelemetryChannelState } from '@/types';
import { NasOperationalEvents } from './NasOperationalEvents';
import { NasAuditTimeline } from './NasAuditTimeline';
import { NasSlaPanel } from './NasSlaPanel';
import { NasServiceImpactPanel } from './NasServiceImpactPanel';
import { NasDiagnosticAuditHeader } from './NasDiagnosticAuditHeader';
import {
 Tooltip,
 TooltipContent,
 TooltipProvider,
 TooltipTrigger,
} from "@/components/ui/Tooltip";
import {
 formatThroughput,
 deriveInterfaceTags,
 getFlowFreshnessPresentation,
 getTrafficDirectionLabels,
 getWanInterfaceNames,
 toggleInterfaceTag,
 mergeNasDetailState,
 resolveFlowSummaryState,
} from './nas-inventory.utils';
import { formatTime } from '@/lib/formatters';
import { TabPanel, useTabs } from '@/components/ui/Tabs';
import { NasTabBar } from './NasTabBar';
import { getNasDetailStatus, getNasAuditHref } from './nas-inventory.utils';
import { useNasAnalytics, useNasFlowSummary, useNasPortStats, useNasPortMonthlyStats, useCoAMetrics } from '@/hooks/useRadiusData';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';

interface NasDetailModalProps {
  nas: NasRow | null;
  onClose: () => void;
  nasList?: NasRow[];
}

// [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE : Added a Zabbix integration summary helper for NAS overview rendering.
// REASON : The previous sink-oriented label exposed raw IDs without a clear linked/available state.
// IMPACT : NAS detail overview copy, Zabbix status presentation, and operator readability.
// REF : NAS-DETAIL-OVERVIEW-2026-07-06

type ZabbixIntegrationDisplay = {
 value: string;
 status: 'success' | 'warning' | 'danger';
 tooltip: string;
};

export function deriveZabbixIntegrationDisplay(
 zabbixHostId: string | null | undefined,
 zabbixHost?: ZabbixHost | null,
): ZabbixIntegrationDisplay {
 const normalizedHostId = zabbixHostId?.trim();
 if (!normalizedHostId) {
 return {
 value: 'Not linked',
 status: 'warning',
 tooltip: 'Zabbix is not linked to this NAS.',
 };
 }

 if (!zabbixHost) {
 return {
 value: `Linked · ${normalizedHostId}`,
 status: 'warning',
 tooltip: `Zabbix host ID ${normalizedHostId} is linked, but the host record has not refreshed yet.`,
 };
 }

 const availability = zabbixHost.available === '1' ? 'Available' : zabbixHost.available === '2' ? 'Unavailable' : 'Unknown';
 const status = zabbixHost.available === '1' && zabbixHost.status === '0'
 ? 'success'
 : zabbixHost.available === '2'
 ? 'danger'
 : 'warning';
 const lifecycle = zabbixHost.status === '0' ? 'enabled' : 'disabled';

 return {
 value: `Linked · ${availability}`,
 status,
 tooltip: `Zabbix host ${zabbixHost.name} (${zabbixHost.host}, ID ${zabbixHost.hostid}) is ${lifecycle} and ${availability.toLowerCase()}.`,
 };
}

type TrafficIntelligenceDisplay = {
 ingressBps: number;
 egressBps: number;
 sourceLabel: string;
 sourceDetail: string;
 ingressLabel: string;
 egressLabel: string;
};

function FlowFreshnessBanner({
 state,
 reason,
 latestSeen,
}: {
 state: NasTelemetryChannelState;
 reason?: string | null;
 latestSeen?: string | null;
}) {
 const presentation = getFlowFreshnessPresentation(state);
 const icon = presentation.icon === 'healthy'
 ? <Task size={13} aria-hidden="true" />
 : presentation.icon === 'warning'
 ? <RecentlyViewed size={13} aria-hidden="true" />
 : presentation.icon === 'muted'
 ? <Network_2 size={13} aria-hidden="true" />
 : <Information size={13} aria-hidden="true" />;

 return (
 <div
 role="status"
 aria-live="polite"
 className={cn(
 'flex items-start gap-2 rounded border px-3 py-2',
 presentation.tone === 'healthy' && 'border-emerald-500/15 bg-emerald-500/5 text-emerald-400',
 presentation.tone === 'warning' && 'border-amber-500/20 bg-amber-500/5 text-amber-400',
  presentation.tone === 'muted' && 'border-border bg-surface-0 text-muted-foreground',
 presentation.tone === 'danger' && 'border-rose-500/20 bg-rose-500/5 text-rose-400',
 )}
 >
 <span className="mt-0.5 shrink-0">{icon}</span>
 <div className="min-w-0">
 <div className="text-[9px] font-semibold tracking-tight">{presentation.label}</div>
 <div className="text-[9px] font-medium opacity-80">{presentation.detail}</div>
 {reason && <div className="text-[8px] font-medium opacity-70">Reason: {reason}</div>}
 {latestSeen && state !== 'healthy' && (
 <div className="mt-0.5 text-[8px] font-medium opacity-70">Last sample: {formatTime(latestSeen)}</div>
 )}
 </div>
 </div>
 );
}

// [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Scope traffic cards by effective WAN tags and present interface directions from the observation point.
// REASON  : Device ingress/egress was mistaken for subscriber download/upload and all-interface sums double-count routed paths.
// IMPACT  : NAS detail traffic cards, interface summary, monthly ledger, and CSV labels.
// REF     : NAS-TRAFFIC-DIRECTION-AUDIT-2026-07-16
export function deriveTrafficIntelligenceDisplay(nas: Nas | null): TrafficIntelligenceDisplay {
 if (!nas) {
 return {
 ingressBps: 0,
 egressBps: 0,
 sourceLabel: 'No data',
 sourceDetail: 'No NAS payload available.',
 ingressLabel: getTrafficDirectionLabels(false).received,
 egressLabel: getTrafficDirectionLabels(false).transmitted,
 };
 }

 const interfaces = Array.isArray(nas.interfaces) ? nas.interfaces : [];
 const hasInterfaceSamples = interfaces.length > 0;
 const interfaceInfo = (nas.interface_info as Record<string, unknown>) || {};
 const wanInterfaces = getWanInterfaceNames(interfaceInfo);
 const matchedWanInterfaces = interfaces.filter((iface) => wanInterfaces.includes(iface.name));
 const hasWanScope = wanInterfaces.length > 0 && matchedWanInterfaces.length > 0;
 const scopedInterfaces = hasWanScope ? matchedWanInterfaces : interfaces;
 const directionLabels = getTrafficDirectionLabels(hasWanScope);
 const interfaceIn = scopedInterfaces.reduce((acc, iface) => acc + Number(iface?.traffic_in_bps || 0), 0);
 const interfaceOut = scopedInterfaces.reduce((acc, iface) => acc + Number(iface?.traffic_out_bps || 0), 0);

 if (hasInterfaceSamples) {
 return {
 ingressBps: interfaceIn,
 egressBps: interfaceOut,
 sourceLabel: hasWanScope ? 'SNMP WAN aggregate' : 'All-interface I/O sum',
 sourceDetail: hasWanScope
 ? `${scopedInterfaces.length} tagged WAN interfaces · Rx=Download / Tx=Upload`
 : `${scopedInterfaces.length} interfaces · device-centric Rx/Tx; mirrored routed, bridge, and VLAN traffic may be counted more than once`,
 ingressLabel: directionLabels.received,
 egressLabel: directionLabels.transmitted,
 };
 }

 return {
 ingressBps: Number(nas.traffic_in_bps || 0),
 egressBps: Number(nas.traffic_out_bps || 0),
 sourceLabel: 'Flow snapshot',
 sourceDetail: 'Redis flow hash fallback · device-centric direction',
 ingressLabel: getTrafficDirectionLabels(false).received,
 egressLabel: getTrafficDirectionLabels(false).transmitted,
 };
}

export function NasDetailModal({ nas, onClose, nasList = [] }: NasDetailModalProps) {
 const { activeTab, setActiveTab } = useTabs('overview');
 const { showError } = useToast();
 const { hasPermission } = useAuth();
 const canWrite = hasPermission('radius:write');
 const [refreshMode, setRefreshMode] = React.useState<'30' | '45' | '60'>('30');
 // [2026-05-26] Codex
 // CHANGE : Convert the visible refresh selector into a real query interval.
 // REASON : NAS detail sync controls must tune backend polling cadence instead of only changing local state.
 // IMPACT : NAS detail analytics, flow summary, and bandwidth query refresh behavior.
 // REF : NAS-RUST-SNMP-STABILITY
 const refreshIntervalMs = React.useMemo(() => Number(refreshMode) * 1000, [refreshMode]);
 const [selectedLedgerIface, setSelectedLedgerIface] = React.useState<string>('');
 const [localInterfaceInfoState, setLocalInterfaceInfoState] = React.useState<{
 nasId: number | null;
 value: Record<string, unknown>;
 }>(() => ({ nasId: nas?.id ?? null, value: (nas?.interface_info || {}) as Record<string, unknown> }));
 const localInterfaceInfo = React.useMemo(
 () => localInterfaceInfoState.nasId === nas?.id
 ? localInterfaceInfoState.value
 : (nas?.interface_info || {}) as Record<string, unknown>,
 [localInterfaceInfoState, nas?.id, nas?.interface_info],
 );
 const setLocalInterfaceInfo = React.useCallback((value: Record<string, unknown>) => {
 setLocalInterfaceInfoState({ nasId: nas?.id ?? null, value });
 }, [nas?.id]);
 const [nasDetailState, setNasDetailState] = React.useState<{ nasId: number | null; nas: NasRow | null }>({ nasId: nas?.id ?? null, nas });
 const [zabbixHostState, setZabbixHostState] = React.useState<{ hostId: string | null; host: ZabbixHost | null }>({ hostId: nas?.zabbix_host_id?.trim() ?? null, host: null });

// [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE : Fetch canonical NAS detail payload before rendering the overview and refresh Zabbix host linkage state.
// REASON : The modal previously depended on the list row payload, which could be partial or stale for SNMP and Zabbix fields.
// IMPACT : NAS detail overview accuracy, SNMP telemetry freshness, and Zabbix integration validation.
// REF : NAS-DETAIL-OVERVIEW-2026-07-06
  const refreshNasDetail = React.useCallback(async () => {
    const currentNasId = nas?.id;
    if (!currentNasId) return;
    try {
      const freshNas = await apiFetch<Nas>(`/radius/nas/${currentNasId}`);
      setNasDetailState({ nasId: currentNasId, nas: freshNas as NasRow });
      setLocalInterfaceInfo((freshNas.interface_info || {}) as Record<string, unknown>);
    } catch {
      // Keep the live overlay if the canonical refresh fails.
    }
  }, [nas?.id, setLocalInterfaceInfo]);

  React.useEffect(() => {
    let ignore = false;
    const currentNasId = nas?.id;
    if (!currentNasId) return;

    void apiFetch<Nas>(`/radius/nas/${currentNasId}`)
      .then((freshNas) => {
        if (!ignore) {
          setNasDetailState({ nasId: currentNasId, nas: freshNas as NasRow });
          setLocalInterfaceInfoState({ nasId: currentNasId, value: (freshNas.interface_info || {}) as Record<string, unknown> });
        }
      })
      .catch(() => {
        // Keep the live overlay if the canonical refresh fails.
      });

    return () => {
      ignore = true;
    };
  }, [nas?.id]);

  const detailedNas = nasDetailState.nasId === nas?.id ? nasDetailState.nas : null;
  const liveNas = React.useMemo(() => {
    if (!nas) return null;
    return mergeNasDetailState(nas, detailedNas, localInterfaceInfo);
  }, [nas, detailedNas, localInterfaceInfo]);

 React.useEffect(() => {
 let cancelled = false;
 const hostId = liveNas?.zabbix_host_id?.trim();
 if (!hostId) return;

 void getZabbixHost(hostId)
 .then((host) => {
 if (!cancelled) {
 setZabbixHostState({ hostId, host });
 }
 })
 .catch(() => {
 if (!cancelled) {
 setZabbixHostState({ hostId, host: null });
 }
 });

 return () => {
 cancelled = true;
 };
 }, [liveNas?.zabbix_host_id]);

 const zabbixHost = zabbixHostState.hostId === liveNas?.zabbix_host_id?.trim() ? zabbixHostState.host : null;
 const zabbixIntegration = React.useMemo(() => deriveZabbixIntegrationDisplay(liveNas?.zabbix_host_id, zabbixHost), [liveNas?.zabbix_host_id, zabbixHost]);
 const trafficIntelligence = React.useMemo(() => deriveTrafficIntelligenceDisplay(liveNas), [liveNas]);

 const [selectedLedgerYear, setSelectedLedgerYear] = React.useState<string>(new Date().getFullYear().toString());


 // [2026-06-01] Codex
 // CHANGE : Made interface tag updates rollback on failure and surface an operator-visible toast.
 // REASON : Silent PATCH failures left the NAS detail modal in a diverged optimistic state with no recovery clue.
 // IMPACT : NAS interface tag editing reliability and frontend/backend state consistency.
 // REF : docs/architecture/inter_service_contracts.md
 const handleUpdateInterfaceTags = React.useCallback((ifaceName: string, tag: string) => {
 if (!canWrite || !liveNas?.id) return;
 const targetId = liveNas.id;
 // [2026-05-17] engineer@sistem.id
 // CHANGE : Replaced loose 'any' cast with type-safe 'unknown' in interface_info parsing.
 // REASON : Eliminate 'any' type to satisfy strict Zero-Warning Standard (Rule 11 & 12).
 // IMPACT : NasDetailModal.tsx interface tags update
 const info = (liveNas.interface_info as Record<string, unknown>) || {};
 const previousInfo = info;
 const finalInfo = toggleInterfaceTag(info, ifaceName, tag);

 setLocalInterfaceInfo(finalInfo);

 void apiFetch(`/radius/nas/${targetId}`, {
 method: 'PATCH',
 body: JSON.stringify({
 interface_info: finalInfo
 })
 }).catch((error) => {
 setLocalInterfaceInfo(previousInfo);
 showError(
 'Failed to update interface tags',
 error instanceof Error ? error.message : 'NAS interface metadata could not be saved.',
 );
 });
 }, [canWrite, liveNas, setLocalInterfaceInfo, showError]);

 const detailNasId = liveNas?.id && liveNas.id > 0 ? liveNas.id : 0;
  const isAnalyticsTabActive = activeTab === 'intelligence';
  const isNetworkTabActive = activeTab === 'network';
  const isPortStatsActive = isNetworkTabActive || activeTab === 'audit-sla';
  const { data: analytics } = useNasAnalytics(detailNasId, refreshIntervalMs, isAnalyticsTabActive);
 const {
    data: flowSummary,
    isError: flowSummaryQueryFailed,
  } = useNasFlowSummary(detailNasId, 24, refreshIntervalMs, isAnalyticsTabActive);
 const { data: portStats, refetch: refetchPortStats } = useNasPortStats(detailNasId, 1, refreshIntervalMs, isPortStatsActive);
 const canReadCoA = hasPermission('audit:read');
 const { data: coaMetrics } = useCoAMetrics(24, isAnalyticsTabActive && canReadCoA);
  const flowState: NasTelemetryChannelState = resolveFlowSummaryState(
    flowSummary?.state,
    flowSummaryQueryFailed,
    liveNas?.telemetry_channels?.flow?.state,
  );
  const flowSummaryReason = flowSummaryQueryFailed
    ? 'flow_summary_unavailable'
    : flowSummary?.reason ?? liveNas?.telemetry_channels?.flow?.reason;
  const flowSummaryLatestSeen = flowSummaryQueryFailed
    ? null
    : flowSummary?.latest_seen ?? liveNas?.telemetry_channels?.flow?.last_seen;

 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Removed the forced port-stats refetch effect.
 // REASON  : TanStack Query already enables the query once nasId exists, so this duplicated every open with an identical GET.
 // IMPACT  : NAS detail open latency and backend request volume.
 // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22

 const [isDiscoveringInterfaces, setIsDiscoveringInterfaces] = React.useState(false);
 const [interfaceDiscoveryMessage, setInterfaceDiscoveryMessage] = React.useState<string | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

 const handleDiscoverInterfaces = async () => {
 if (!liveNas?.id || isDiscoveringInterfaces) return;
 setIsDiscoveringInterfaces(true);
 setInterfaceDiscoveryMessage(null);
 try {
 const result = await discoverNasInterfaces(liveNas.id);
 await refetchPortStats();
 setInterfaceDiscoveryMessage(
 `Rust discovered ${result.discovered.length} interfaces. ${result.created_count} new monitors created, ${result.skipped_count} already tracked.`,
 );
 } catch (error) {
 setInterfaceDiscoveryMessage(error instanceof Error ? error.message : 'Rust interface discovery failed.');
 } finally {
 setIsDiscoveringInterfaces(false);
 }
 };

  // [2026-07-07] randyhartonosetiawan23@mhs.politala.ac.id
  // CHANGE  : Add CSV export handler for monthly ledger data.
  // REASON  : Operators need to download monthly interface usage for billing/audit.
  // IMPACT  : NasDetailModal monthly ledger, CSV export download.
  // REF     : NAS-INTERFACE-MONTHLY-EXPORT-2026-07-07


 // [2026-06-01] Codex
 // CHANGE : Prefer canonical backend port stats for the interface tab, with overlay fallback for fields the backend does not yet own.
 // REASON : NAS interface tables must stop depending solely on ephemeral live overlays when a typed backend contract exists.
 // IMPACT : NAS detail interface tab accuracy and canonical backend/frontend integration.
 // REF : docs/architecture/inter_service_contracts.md
 const liveInterfaces = React.useMemo(() => liveNas?.interfaces ?? [], [liveNas?.interfaces]);
 const portEntries = React.useMemo(() => portStats?.ports ?? [], [portStats?.ports]);

 // [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE : Enriched NAS interface rows with canonical sample quality, fault counters, utilization, and physical port ordering.
 // REASON : The interface tab must distinguish real zero traffic from missing samples and present backend-owned telemetry accurately.
 // IMPACT : NAS Detail Interfaces tab UI, frontend data transformation, operator observability.
 // REF : NAS-DETAIL-INTERFACE-VALIDATION-2026-07-06
 const sortedInterfaces = React.useMemo(() => {
 const overlayInterfaces = [...liveInterfaces];
 const overlayByIndex = new Map(overlayInterfaces.map((iface) => [iface.index, iface]));
 const overlayByName = new Map(overlayInterfaces.map((iface) => [iface.name, iface]));

 if (portEntries.length) {
 return [...portEntries]
 .sort((a, b) => a.port_index - b.port_index || a.port_name.localeCompare(b.port_name))
 .map((port) => {
 const overlay = overlayByIndex.get(port.port_index) || overlayByName.get(port.port_name);
 return {
 id: `${port.port_index}:${port.port_name}`,
 name: port.port_name,
 index: port.port_index,
 status: port.status || overlay?.status || 'unknown',
 admin_status: port.admin_status || overlay?.admin_status || null,
 speed_bps: port.speed_bps || overlay?.speed_bps || 0,
 traffic_in_bps: port.throughput_in_mbps !== null ? port.throughput_in_mbps * 1_000_000 : (overlay?.traffic_in_bps || 0),
 traffic_out_bps: port.throughput_out_mbps !== null ? port.throughput_out_mbps * 1_000_000 : (overlay?.traffic_out_bps || 0),
 description: overlay?.description || port.sample_reason || undefined,
 enabled: port.enabled,
 vlan_id: port.vlan_id,
 errors_in: port.errors_in,
 errors_out: port.errors_out,
 discards_in: port.discards_in,
 discards_out: port.discards_out,
 bandwidth_utilization_pct: port.bandwidth_utilization_pct,
 sample_state: port.sample_state,
 sample_reason: port.sample_reason,
 observed_at: port.timestamp,
 };
 });
 }

 return overlayInterfaces
 .sort((a, b) => (a.index || 0) - (b.index || 0) || (a.name || '').localeCompare(b.name || ''))
 .map((iface) => ({
 ...iface,
 id: iface.name,
 admin_status: iface.admin_status || null,
 enabled: true,
 vlan_id: null,
 errors_in: null,
 errors_out: null,
 discards_in: null,
 discards_out: null,
 bandwidth_utilization_pct: null,
 sample_state: 'no_sample' as const,
 sample_reason: 'live_overlay_without_canonical_sample',
 observed_at: null,
 }));
 }, [liveInterfaces, portEntries]);

 const interfaceSummary = React.useMemo(() => {
 const totalPorts = sortedInterfaces.length;
 const freshPorts = sortedInterfaces.filter((iface) => iface.sample_state === 'fresh').length;
 const stalePorts = sortedInterfaces.filter((iface) => iface.sample_state === 'stale').length;
 const noSamplePorts = sortedInterfaces.filter((iface) => iface.sample_state === 'no_sample').length;
 const configuredWanNames = getWanInterfaceNames(liveNas?.interface_info);
 const throughputInterfaces = configuredWanNames.length > 0
 ? sortedInterfaces.filter((iface) => configuredWanNames.includes(iface.name))
 : sortedInterfaces;
 const totalBps = throughputInterfaces.reduce((acc, iface) => acc + (iface.traffic_in_bps || 0) + (iface.traffic_out_bps || 0), 0);
 const throughputScope = configuredWanNames.length > 0 ? 'wan' : 'all-interfaces';
 const totalFaults = sortedInterfaces
 .filter((iface) => iface.sample_state === 'fresh')
 .reduce((acc, iface) => acc + (iface.errors_in || 0) + (iface.errors_out || 0) + (iface.discards_in || 0) + (iface.discards_out || 0), 0);
 const latestObservedAt = sortedInterfaces
 .map((iface) => iface.observed_at)
 .filter((value): value is string => Boolean(value))
 .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;

 return { totalPorts, freshPorts, stalePorts, noSamplePorts, totalBps, throughputScope, totalFaults, latestObservedAt };
 }, [liveNas?.interface_info, sortedInterfaces]);

 const ledgerInterfaceOptions = React.useMemo(
 () => sortedInterfaces.filter((iface) => iface.index > 0),
 [sortedInterfaces],
 );

 const resolvedSelectedLedgerIface = React.useMemo(() => {
 if (ledgerInterfaceOptions.length === 0) {
 return '';
 }

 if (!ledgerInterfaceOptions.some((iface) => iface.name === selectedLedgerIface)) {
 return ledgerInterfaceOptions[0]?.name || '';
 }

 return selectedLedgerIface;
 }, [ledgerInterfaceOptions, selectedLedgerIface]);

 const selectedLedgerInterface = React.useMemo(
 () => ledgerInterfaceOptions.find((iface) => iface.name === resolvedSelectedLedgerIface) || null,
 [ledgerInterfaceOptions, resolvedSelectedLedgerIface],
 );
 const selectedLedgerIsWan = Boolean(
 selectedLedgerInterface && getWanInterfaceNames(liveNas?.interface_info).includes(selectedLedgerInterface.name),
 );
 const ledgerDirectionLabels = getTrafficDirectionLabels(selectedLedgerIsWan);

 // [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Read the historical ledger from durable monthly audit buckets.
 // REASON  : Raw interface telemetry expires after retention and cannot be the audit source.
 // IMPACT  : NAS detail historical monthly usage view.
 // REF     : NAS-INTERFACE-AUDIT-PERSISTENCE-2026-07-16
 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Surface ledger query state and accept interface index zero.
 // REASON  : Failed queries rendered a silent blank section and ifIndex 0 was unreachable.
 // IMPACT  : Interface Monthly Traffic Ledger reliability and completeness.
 // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
 const {
 data: portMonthlyStats,
 isLoading: ledgerIsLoading,
 isError: ledgerIsError,
 refetch: refetchLedgerStats,
 } = useNasPortMonthlyStats(
 detailNasId,
 selectedLedgerInterface?.index ?? -1,
  undefined,
  isNetworkTabActive,
 );

  const handleExportMonthly = React.useCallback(() => {
    if (!liveNas?.id || !selectedLedgerInterface || isExporting) return;
    if (!portMonthlyStats || portMonthlyStats.length === 0) {
      // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]: refuse header-only audit exports. REF: NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
      showError('Nothing to export', 'No monthly samples are recorded for the selected interface yet.');
      return;
    }
    setIsExporting(true);
    try {
      const rows = [
        'year,month,received_bytes_rx,transmitted_bytes_tx,avg_rx_mbps,avg_tx_mbps,peak_rx_mbps,peak_tx_mbps,sample_count,first_sample_at,last_sample_at',
        ...(portMonthlyStats || []).map((record) => [
          record.year,
          record.month,
          record.total_bytes_in,
          record.total_bytes_out,
          record.avg_throughput_in_mbps,
          record.avg_throughput_out_mbps,
          record.peak_throughput_in_mbps,
          record.peak_throughput_out_mbps,
          record.sample_count,
          record.first_sample_at || '',
          record.last_sample_at || '',
        ].join(',')),
      ];
      const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `nas_${liveNas.shortname || liveNas.nasname}_${selectedLedgerInterface.name}_monthly_audit.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch (error) {
      showError(
        'Export failed',
        error instanceof Error ? error.message : 'Monthly usage export could not be completed.',
      );
    } finally {
      setIsExporting(false);
    }
  }, [isExporting, liveNas, portMonthlyStats, selectedLedgerInterface, showError]);

 const availableYears = React.useMemo(() => {
 const years = new Set<string>();
 portMonthlyStats?.forEach((record) => {
 const y = record.year;
 if (y > 2000) years.add(y.toString());
 });

 if (years.size === 0) {
 return [new Date().getFullYear().toString()];
 }
 return Array.from(years).sort((a, b) => b.localeCompare(a));
 }, [portMonthlyStats]);

 const effectiveSelectedLedgerYear = availableYears.includes(selectedLedgerYear)
 ? selectedLedgerYear
 : (availableYears[0] || new Date().getFullYear().toString());

 const renderInterfaceTags = React.useCallback((name: string) => {
 // [2026-05-17] engineer@sistem.id
 // CHANGE : Replaced loose 'any' cast with type-safe 'unknown' in interface_info parsing.
 // REASON : Eliminate 'any' type to satisfy strict Zero-Warning Standard (Rule 11 & 12).
 // IMPACT : NasDetailModal.tsx interface tags render
 const info = (liveNas?.interface_info as Record<string, unknown>) || {};
 const tagsRegistry = (info.interface_tags as Record<string, string[]>) || {};
 const configuredWanNames = getWanInterfaceNames(info);
 
 let tags = tagsRegistry[name];
 if (!tags) {
 tags = deriveInterfaceTags(name, configuredWanNames.includes(name));
 }

 const availableRoles = ['WAN', 'Local/LAN', 'VLAN', 'SFP', 'Trunk', 'Management', 'Ignore'];

 return (
 <div className="flex flex-col items-end gap-2">
 <div className="flex flex-wrap justify-end gap-1">
 {tags.map(tag => {
 const className = cn(
 "px-1.5 py-0.5 rounded text-[8px] font-semibold tracking-tighter border transition-colors hover:brightness-125",
 tag === 'WAN' ? "bg-sky-500/10 text-sky-400 border-sky-500/20" :
 tag === 'Local/LAN' ? "bg-surface-1 text-muted-foreground border-border" :
 tag.startsWith('VLAN') ? "bg-purple-500/10 text-purple-400 border-purple-500/20" :
 tag === 'SFP' ? "bg-amber-500/10 text-amber-400 border-amber-500/20" :
 tag === 'Trunk' ? "bg-indigo-500/10 text-indigo-400 border-indigo-500/20" :
 tag === 'Management' ? "bg-rose-500/10 text-rose-400 border-rose-500/20" :
 tag === 'Ignore' ? "bg-surface-1 text-muted-foreground border-border font-bold" :
 "bg-surface-1 text-muted-foreground border-border"
 );
 return canWrite ? (
 <button
 key={tag}
 type="button"
 onClick={() => handleUpdateInterfaceTags(name, tag)}
 className={className}
 >
 {tag}
 </button>
 ) : <span key={tag} className={className}>{tag}</span>;
 })}
 </div>
 
 {canWrite && (
 <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
 <span className="mr-1 text-[10px] font-semibold text-muted-foreground">Assign:</span>
 {availableRoles.filter(r => !tags.includes(r)).map(role => (
 <button
 key={role}
 type="button"
 onClick={() => handleUpdateInterfaceTags(name, role)}
  className="text-[7px] font-bold text-muted-foreground hover:text-foreground border border-border px-1 rounded-none hover:bg-surface-highlight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 >
 +{role}
 </button>
 ))}
 </div>
 )}
 </div>
 );
 }, [canWrite, liveNas, handleUpdateInterfaceTags]);

 // [2026-05-16] Antigravity
 // CHANGE : Added Max Speed column and port utilization % to interface columns
 // REASON : GAP-5 — without speed_bps display, operators cannot assess link utilization
 // (e.g., 500 Mbps on a 1 Gbps link = 50% utilized vs. 500 Mbps on 100 Mbps = saturated)
 // IMPACT : NasDetailModal interface tab, NOC observability
 // REF : GAP-5, Blueprint Section 4 (Utilisasi Port)
 const interfaceColumns = React.useMemo((): Column<{
 id: string;
 name: string;
 index: number;
 status: string;
 admin_status?: string | null;
 speed_bps: number;
 traffic_in_bps: number;
 traffic_out_bps: number;
 description?: string;
 enabled?: boolean;
 vlan_id?: number | null;
 errors_in?: number | null;
 errors_out?: number | null;
 discards_in?: number | null;
 discards_out?: number | null;
 bandwidth_utilization_pct?: number | null;
 sample_state: 'fresh' | 'stale' | 'no_sample';
 sample_reason?: string | null;
 observed_at?: string | null;
 }>[] => [
 {
 header: 'Interface',
 accessorKey: 'name',
 sortable: true,
 className: 'w-full',
 cell: (row) => (
 <div className="flex flex-col gap-0.5">
 <span className="text-[11px] font-semibold font-mono text-foreground">{row.name}</span>
 {row.description && (
 <span className="max-w-[140px] truncate text-[10px] font-medium text-muted-foreground" title={row.description}>{row.description}</span>
 )}
 </div>
 )
 },
 {
 header: 'Status',
 accessorKey: 'status',
 align: 'center',
 cell: (row) => {
 const info = (liveNas?.interface_info as Record<string, unknown>) || {};
 const tagsRegistry = (info.interface_tags as Record<string, string[]>) || {};
 const configuredWanNames = getWanInterfaceNames(info);
 let tags = tagsRegistry[row.name];
 if (!tags) {
 tags = deriveInterfaceTags(row.name, configuredWanNames.includes(row.name));
 }
 const isIgnored = tags.includes('Ignore');

 const normalizedStatus = String(row.status || 'unknown').toLowerCase();
 const normalizedAdmin = String(row.admin_status || '').toLowerCase();
 const linkState = isIgnored
 ? 'ignored'
 : row.sample_state !== 'fresh'
 ? row.sample_state
 : !row.enabled || normalizedAdmin === 'down'
 ? 'admin_down'
 : normalizedStatus;

 const label = linkState === 'up'
 ? 'UP'
 : linkState === 'down'
 ? 'DOWN'
 : linkState === 'ignored'
 ? 'IGNORED'
 : linkState === 'not_present'
 ? 'NOT PRESENT'
 : linkState === 'admin_down'
 ? 'ADMIN DOWN'
 : linkState === 'stale'
 ? 'STALE'
 : linkState === 'no_sample'
 ? 'NO SAMPLE'
 : 'UNKNOWN';

 const tone = linkState === 'up'
 ? 'success'
 : linkState === 'down'
 ? 'danger'
 : linkState === 'admin_down' || linkState === 'stale'
 ? 'warning'
 : 'muted';
 const sampleLabel = row.sample_state === 'fresh'
 ? `fresh${row.observed_at ? ` / ${formatTime(row.observed_at)}` : ''}`
 : row.sample_state === 'stale'
 ? `stale${row.observed_at ? ` / ${formatTime(row.observed_at)}` : ''}`
 : row.sample_reason || 'no telemetry sample';
 const tooltip = `Link: ${normalizedStatus || 'unknown'} / Admin: ${normalizedAdmin || 'unknown'} / Telemetry: ${sampleLabel}${isIgnored ? ' (Status Ignored)' : ''}`;
 return (
 <TooltipProvider delayDuration={100}>
 <Tooltip>
 <TooltipTrigger asChild>
 <div className={cn(
 "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[9px] font-bold tracking-tight uppercase font-mono select-none",
 tone === 'success' && "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
 tone === 'danger' && "border-rose-500/30 bg-rose-500/10 text-rose-400",
 tone === 'warning' && "border-amber-500/30 bg-amber-500/10 text-amber-400",
  tone === 'muted' && "border-border bg-surface-1 text-muted-foreground",
 )}>
 <span className={cn(
 "h-1.5 w-1.5 rounded-full shrink-0",
 tone === 'success' ? "bg-emerald-400" : tone === 'danger' ? "bg-rose-500" : tone === 'warning' ? "bg-amber-400" : "bg-muted-foreground"
 )} />
 {label}
 </div>
 </TooltipTrigger>
  <TooltipContent side="top" className="border border-border-strong bg-surface-1 text-[9px] font-bold text-foreground shadow-panel-soft">
 {tooltip}
 </TooltipContent>
 </Tooltip>
 </TooltipProvider>
 );
 }
 },
 {
 header: 'Link Speed',
 accessorKey: 'speed_bps',
 sortable: true,
 align: 'center',
 cell: (row) => (
  <span className="text-[10px] font-bold font-mono text-foreground-secondary tabular-nums">
 {row.speed_bps > 0 ? formatThroughput(row.speed_bps) : '---'}
 </span>
 )
 },
 {
 id: 'utilization',
 header: 'Utilization',
 accessorKey: 'traffic_in_bps',
 sortable: true,
 align: 'center',
 cell: (row) => {
 const maxBps = row.speed_bps || 0;
 const activeBps = Math.max(row.traffic_in_bps || 0, row.traffic_out_bps || 0);
 const backendUtilPct = typeof row.bandwidth_utilization_pct === 'number' ? row.bandwidth_utilization_pct : null;
 const computedUtilPct = maxBps > 0 ? (activeBps / maxBps) * 100 : null;
 const rawUtilPct = backendUtilPct ?? computedUtilPct;
 const utilPct = rawUtilPct !== null ? Math.min(100, Math.max(0, rawUtilPct)) : null;
 const utilColor = (utilPct ?? 0) > 80 ? 'bg-rose-500' : (utilPct ?? 0) > 50 ? 'bg-amber-500' : 'bg-emerald-500';
 return (
 <div className="flex w-20 flex-col items-center gap-1 mx-auto">
 <span className={cn(
 "text-[10px] font-bold tabular-nums font-mono",
 utilPct === null ? 'text-muted-foreground' : utilPct > 80 ? 'text-rose-400' : utilPct > 50 ? 'text-amber-400' : 'text-emerald-400'
 )}>
 {utilPct !== null ? `${utilPct.toFixed(0)}%` : row.sample_state === 'no_sample' ? 'No sample' : 'No speed'}
 </span>
 {utilPct !== null && (
  <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
  <div className={cn("h-full rounded-full transition-[width,background-color]", utilColor)} style={{ width: `${utilPct}%` }} />
 </div>
 )}
 </div>
 );
 }
 },
 {
 header: 'Throughput (In/Out)',
 accessorKey: 'traffic_in_bps',
 sortable: true,
 align: 'right',
 cell: (row) => {
 const hasCanonicalSample = row.sample_state !== 'no_sample';
 const hasOverlayTraffic = (row.traffic_in_bps || 0) > 0 || (row.traffic_out_bps || 0) > 0;
 if (!hasCanonicalSample && !hasOverlayTraffic) {
 return <span className="text-[10px] font-medium text-muted-foreground font-mono">No sample</span>;
 }
 return (
 <div className="flex flex-col items-end tabular-nums font-mono whitespace-nowrap">
 <span className="text-emerald-400 font-bold leading-none mb-0.5 text-[10px]">↓ {formatThroughput(row.traffic_in_bps)}</span>
  <span className="text-sky-400 font-bold leading-none text-[10px]">↑ {formatThroughput(row.traffic_out_bps)}</span>
 </div>
 );
 }
 },
 {
 id: 'faults',
 header: 'Faults',
 accessorKey: 'errors_in',
 align: 'right',
 cell: (row) => {
 const errors = (row.errors_in || 0) + (row.errors_out || 0);
 const discards = (row.discards_in || 0) + (row.discards_out || 0);
 return (
 <div className="flex flex-col items-end tabular-nums font-mono whitespace-nowrap">
 <span className={cn("text-[10px] font-bold", errors > 0 ? 'text-rose-400' : 'text-muted-foreground')}>{errors} err</span>
 <span className={cn("text-[9px] font-medium", discards > 0 ? 'text-amber-400' : 'text-muted-foreground')}>{discards} drop</span>
 </div>
 );
 }
 },
 {
 id: 'tags',
 header: 'Tags',
 accessorKey: 'name',
 align: 'right',
 cell: (row) => renderInterfaceTags(row.name)
 }
 ], [renderInterfaceTags, liveNas?.interface_info]);

 const formatBytes = React.useCallback((bytes: number) => {
 if (!bytes || isNaN(bytes) || bytes === 0) return '0.00 B';
 const k = 1024;
 const dm = 2;
 const sizes = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
 const i = Math.floor(Math.log(bytes) / Math.log(k));
 if (i < 0) return '0.00 B';
 return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
 }, []);

 const ledgerData = React.useMemo(() => {
 const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
 const ledgerRecords: Record<string, { month: string; totalBytesRx: number; totalBytesTx: number }> = {};

 (portMonthlyStats || []).forEach((record) => {
 if (record.year.toString() !== effectiveSelectedLedgerYear) return;

 const monthIndex = record.month - 1;
 if (monthIndex < 0 || monthIndex >= monthNames.length) return;
 const key = `${effectiveSelectedLedgerYear}-${monthIndex}`;
 ledgerRecords[key] = {
 month: monthNames[monthIndex],
 totalBytesRx: Number(record.total_bytes_in) || 0,
 totalBytesTx: Number(record.total_bytes_out) || 0,
 };
 });

 return Object.values(ledgerRecords)
 .sort((a, b) => monthNames.indexOf(b.month) - monthNames.indexOf(a.month))
 .map((record) => ({
 month: record.month,
 rx: record.totalBytesRx,
 tx: record.totalBytesTx,
 total: record.totalBytesRx + record.totalBytesTx,
 }));
 }, [effectiveSelectedLedgerYear, portMonthlyStats]);

 if (!liveNas) return null;


 // [2026-05-26] Codex
 // CHANGE : Normalize Rust SNMP channel diagnostics for overview rendering.
 // REASON : Operators need freshness, poll duration, and failure reason in one stable detail surface.
 // IMPACT : NAS detail SNMP configuration and troubleshooting view.
 // REF : NAS-RUST-SNMP-STABILITY
 const snmpChannel = liveNas.telemetry_channels?.snmp;
 const snmpPollDuration = typeof liveNas.snmp_poll_latency_ms === 'number'
 ? `${liveNas.snmp_poll_latency_ms.toFixed(1)}ms`
 : 'No sample';
 const snmpLastSampleAt = snmpChannel?.last_seen ?? null;
 const snmpLastSample = snmpLastSampleAt ? formatTime(snmpLastSampleAt) : 'No sample';
 const snmpReason = snmpChannel?.reason || (liveNas.is_snmp_active ? 'healthy' : 'snmp_poll_inactive');

 const navTabs = [
 { id: 'overview', label: 'Overview', icon: <Information size={14} /> },
 { id: 'network', label: 'Interfaces', icon: <Network_2 size={14} /> },
 { id: 'intelligence', label: 'Analytics', icon: <ChartLine size={14} /> },
 { id: 'dns', label: 'DNS', icon: <Globe size={14} /> },
 { id: 'inventory', label: 'Inventory', icon: <Catalog size={14} /> },
 { id: 'logs', label: 'Logs', icon: <RecentlyViewed size={14} /> },
 { id: 'audit-sla', label: 'Audit & SLA', icon: <Task size={14} /> }
 ];

 const sectionDescriptions: Record<string, string> = {
 overview: 'Service configuration, topology, and current telemetry for this device.',
 network: 'Interface samples, link state, traffic utilization, and monthly accounting.',
 intelligence: 'Flow analytics and throughput with explicit telemetry freshness.',
 dns: 'DNS query evidence and resolution records attributed to this device.',
 inventory: 'Hardware identity, placement, configuration posture, and operator notes.',
 logs: 'Recent RADIUS authentication and accounting records for this device.',
 'audit-sla': 'Current diagnostics, recorded incidents, availability windows, and service impact.',
 };

 return (
 <Dialog open={!!liveNas} onOpenChange={onClose}>
  <DialogContent aria-describedby={undefined} className="nas-workspace mx-auto h-[100dvh] max-h-[100dvh] w-full max-w-none overflow-hidden rounded-none border border-border bg-surface-0 p-0 shadow-panel-soft sm:my-6 sm:h-[calc(100dvh-48px)] sm:w-[calc(100vw-32px)] xl:h-[min(820px,calc(100dvh-48px))] xl:w-[1120px] [&>button]:hidden">
 <TooltipProvider delayDuration={0}>
 <DialogTitle className="sr-only">NAS Details: {liveNas.shortname || liveNas.nasname}</DialogTitle>
   <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-0 px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className={cn(
                "w-6 h-6 flex items-center justify-center rounded border",
                !liveNas.is_enabled ? "bg-surface-1 border-border text-muted-foreground" : liveNas.is_online ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : "bg-rose-500/10 border-rose-500/30 text-rose-400"
              )}>
                <Information size={14} />
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="truncate text-[16px] font-semibold text-foreground tracking-tight">
                  {liveNas.shortname || liveNas.nasname}
                </span>
                <span className="text-[11px] font-mono text-muted-foreground">
                  {liveNas.nasname}
                </span>
                <span className={cn(
                  "px-1.5 py-0.5 rounded text-[8.5px] font-mono font-bold uppercase border",
                  !liveNas.is_enabled ? "bg-surface-1 border-border text-muted-foreground" : liveNas.is_online ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : "bg-rose-500/10 border-rose-500/30 text-rose-400"
                )}>
                  {getNasDetailStatus(liveNas)}
                </span>
              </div>
            </div>
  <div className="flex flex-wrap items-center justify-end gap-2">
  <div className="flex items-center gap-1 bg-surface-1 px-1.5 py-0.5 rounded-none border border-border">
 <span className="px-1 text-[10px] font-medium text-muted-foreground">Refresh</span>
 {(['30', '45', '60'] as const).map(mode => (
 <button
 key={mode}
 type="button"
 onClick={() => setRefreshMode(mode)}
 aria-pressed={refreshMode === mode}
 className={cn(
  "min-h-7 px-2 py-1 rounded-none text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 refreshMode === mode 
  ? "bg-action-primary text-action-primary-foreground border border-border-strong"
  : "text-muted-foreground hover:text-foreground"
 )}
 >
 {`${mode}s`}
 </button>
 ))}
 </div>
   <DialogClose aria-label="Close NAS details" className="flex h-8 w-8 items-center justify-center hover:bg-rose-500/20 text-muted-foreground hover:text-rose-400 transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
 <Close size={15} />
 </DialogClose>
 </div>
 </div>

 <div className="flex min-h-0 flex-1 flex-col">
  <NasTabBar tabs={navTabs} activeTab={activeTab} onChange={setActiveTab} label="NAS detail sections" />

  <div className="flex-1 bg-surface-0 flex flex-col overflow-hidden">
 <div className="flex-1 overflow-y-auto p-3 sm:p-5 custom-scrollbar">

 <header className="mb-4 space-y-1 border-b border-border pb-3">
   <h2 className="text-sm font-semibold tracking-tight text-foreground">{navTabs.find((tab) => tab.id === activeTab)?.label}</h2>
   <p className="text-[11px] leading-relaxed text-muted-foreground">{sectionDescriptions[activeTab]}</p>
 </header>

  <TabPanel value="overview" activeTab={activeTab}>
  <NasOverviewTab
   liveNas={liveNas}
   zabbixIntegration={zabbixIntegration}
   snmpChannel={snmpChannel}
   snmpLastSample={snmpLastSample}
   snmpPollDuration={snmpPollDuration}
   snmpReason={snmpReason}
   refreshMode={refreshMode}
   trafficIntelligence={trafficIntelligence}
   nasList={nasList}
   onRefresh={refreshNasDetail}
  />
 </TabPanel>

 <TabPanel value="network" activeTab={activeTab}>
 <NasNetworkTab
  interfaceSummary={interfaceSummary}
  isDiscoveringInterfaces={isDiscoveringInterfaces}
  handleDiscoverInterfaces={handleDiscoverInterfaces}
  interfaceDiscoveryMessage={interfaceDiscoveryMessage}
  sortedInterfaces={sortedInterfaces}
  interfaceColumns={interfaceColumns}
  formatThroughput={formatThroughput}
  effectiveSelectedLedgerYear={effectiveSelectedLedgerYear}
  setSelectedLedgerYear={setSelectedLedgerYear}
  availableYears={availableYears}
  resolvedSelectedLedgerIface={resolvedSelectedLedgerIface}
  setSelectedLedgerIface={setSelectedLedgerIface}
  ledgerInterfaceOptions={ledgerInterfaceOptions}
  handleExportMonthly={handleExportMonthly}
  isExporting={isExporting}
  selectedLedgerInterface={selectedLedgerInterface}
  ledgerData={ledgerData}
  ledgerDirectionLabels={ledgerDirectionLabels}
  formatBytes={formatBytes}
  ledgerIsLoading={ledgerIsLoading}
  ledgerIsError={ledgerIsError}
  onRetryLedger={() => void refetchLedgerStats()}
 />
 </TabPanel>

  <TabPanel value="intelligence" activeTab={activeTab}>
  <div className="space-y-4 pb-6">
   <FlowFreshnessBanner
    state={flowState}
    reason={flowSummaryReason}
    latestSeen={flowSummaryLatestSeen}
   />
   <NasIntelligenceTab
   liveNas={liveNas}
   analytics={analytics}
   coaMetrics={coaMetrics}
   canReadCoA={canReadCoA}
   flowSummary={flowSummary}
  />
   </div>
  </TabPanel>

   <TabPanel value="dns" activeTab={activeTab}>
  <div className="h-full min-h-[500px] flex flex-col pb-6">
  <NasDnsForensics 
    nasIp={liveNas.nasname} 
    isEnabled={Boolean(
      (!Array.isArray((liveNas.extra_data as Record<string, unknown>)?.capabilities) || ((liveNas.extra_data as Record<string, unknown>)?.capabilities as string[]).includes('dns')) &&
      ((liveNas.extra_data as Record<string, unknown>)?.dns_tracker_enabled ?? true)
    )}
  />
  </div>
  </TabPanel>

 <TabPanel value="inventory" activeTab={activeTab}>
 <NasInventoryTab liveNas={liveNas} />
 </TabPanel>

  <TabPanel value="logs" activeTab={activeTab}>
  <div className="h-full min-h-[500px] flex flex-col pb-6">
  <NasOperationalEvents 
  nasIp={liveNas.nasname} 
  onViewFullLogs={() => {
    window.open(getNasAuditHref(liveNas.nasname || ''), '_blank', 'noopener,noreferrer');
  }}
  />
  </div>
  </TabPanel>

  <TabPanel value="audit-sla" activeTab={activeTab}>
  <div className="h-full min-h-[500px] flex flex-col pb-6 space-y-5">
  <NasDiagnosticAuditHeader
  liveNas={liveNas}
  sortedInterfaces={sortedInterfaces}
  interfaceSummary={interfaceSummary}
  snmpLastSample={snmpLastSampleAt}
  />

  <NasAuditTimeline nasId={liveNas.id} />

   <div className="border-t border-border" />

  <NasSlaPanel nasId={liveNas.id} />

   <div className="border-t border-border" />

  <NasServiceImpactPanel nasId={liveNas.id} />
  </div>
  </TabPanel>
 </div>

  <div className="flex min-h-[52px] shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-0 px-4 py-2 sm:px-5">
             <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
               <span className="text-[10px] font-semibold tracking-tight text-muted-foreground">Sessions: <span className="font-bold tabular-nums text-foreground">{typeof liveNas.active_sessions === 'number' ? liveNas.active_sessions.toLocaleString() : 'No data'}</span></span>
               <span className="text-border">|</span>
               <span className="text-[10px] font-semibold tracking-tight text-muted-foreground">RTT: <span className="font-bold tabular-nums text-foreground">{typeof liveNas.latency_ms === 'number' ? `${liveNas.latency_ms.toFixed(3)}ms` : '---'}</span></span>
               <span className="text-border">|</span>
               <span className="text-[10px] font-semibold tracking-tight text-muted-foreground">↓ <span className="font-bold font-mono tabular-nums text-emerald-400">{formatThroughput(trafficIntelligence.ingressBps)}</span></span>
               <span className="text-[10px] font-semibold tracking-tight text-muted-foreground">↑ <span className="font-bold font-mono tabular-nums text-sky-400">{formatThroughput(trafficIntelligence.egressBps)}</span></span>
            </div>
            <div className="flex items-center gap-2">
              <div className={cn("w-1.5 h-1.5 rounded-full", 
                !liveNas.is_enabled ? "bg-muted-foreground" :
                liveNas.is_online ? "bg-emerald-500" : "bg-rose-500"
              )} />
              <span className={cn("text-[10px] font-bold tracking-tight", 
                !liveNas.is_enabled ? "text-muted-foreground" :
                liveNas.is_online ? "text-emerald-400" : "text-rose-400"
              )}>
                {getNasDetailStatus(liveNas)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </TooltipProvider>
  </DialogContent>
</Dialog>
);
}
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Distinguish an unavailable active-session sample from a measured zero in the detail footer.
// REASON  : Defaulting absent telemetry to zero converted missing evidence into a confident operational value.
// IMPACT  : NAS detail footer telemetry truthfulness only.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
