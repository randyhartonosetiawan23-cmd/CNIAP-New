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

import React from 'react';
import { cn, formatMacAddress } from '@/lib/utils';
import { apiFetch } from '@/lib/api-client';
import { DataTable, type Column } from '@/components/ui/DataTable';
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
 ArrowUpRight,
 ArrowDownLeft,
 RecentlyViewed,
 Network_2,
 ChartLine,
 Globe,
 Task
} from '@carbon/icons-react';
import { format } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { NasDnsForensics } from './NasDnsForensics';
import { type NasRow } from '../nas-inventory.types';
import { discoverNasInterfaces } from '@/services/radius-api';
import { getZabbixHost, type ZabbixHost } from '@/services/zabbix-api';
import type { Nas, NasTelemetryChannel } from '@/types';
import { NasOperationalEvents } from './NasOperationalEvents';
import { NasAuditTimeline } from './NasAuditTimeline';
import { NasSlaPanel } from './NasSlaPanel';
import { NasServiceImpactPanel } from './NasServiceImpactPanel';
import {
 Tooltip,
 TooltipContent,
 TooltipProvider,
 TooltipTrigger,
} from "@/components/ui/Tooltip";
import {
 formatThroughput,
 deriveInterfaceTags,
 getTrafficDirectionLabels,
 getWanInterfaceNames,
 toggleInterfaceTag,
} from './nas-inventory.utils';
import { formatTime } from '@/lib/formatters';
import { TabPanel, useTabs } from '@/components/ui/Tabs';
import { useNasAnalytics, useNasFlowSummary, useNasPortStats, useNasPortMonthlyStats, useCoAMetrics } from '@/hooks/useRadiusData';
import { TrafficTrendChart } from '@/components/widgets/analytics/TrafficTrendChart';
import { useToast } from '@/context/ToastContext';

interface NasDetailModalProps {
 nas: NasRow | null;
 onClose: () => void;
}

function TechnicalRow({ label, value, status, tooltip }: { label: string; value: string; status?: 'success' | 'warning' | 'danger'; tooltip?: string }) {
 return (
 <div className="group/row flex min-h-[48px] items-start justify-between rounded border-b border-zinc-900/50 py-3 last:border-0">
 <div className="flex items-center gap-1.5 mt-[2px]">
 <span className="text-[11px] font-bold tracking-tight text-zinc-500 transition-colors group-hover/row:text-zinc-400">{label}</span>
 {tooltip && (
 <TooltipProvider delayDuration={100}>
 <Tooltip>
 <TooltipTrigger asChild>
 <button type="button" className="text-zinc-600 hover:text-primary cursor-help">
 <Information className="w-2.5 h-2.5" />
 </button>
 </TooltipTrigger>
 <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 text-[9px] font-bold tracking-tight text-zinc-100 max-w-[200px]">
 {tooltip}
 </TooltipContent>
 </Tooltip>
 </TooltipProvider>
 )}
 </div>
 <span
 className={cn(
 "text-[11px] font-bold tabular-nums text-right max-w-[65%] leading-relaxed",
 status === 'success' ? 'text-emerald-500' : status === 'warning' ? 'text-amber-500' : status === 'danger' ? 'text-rose-500' : 'text-zinc-200'
 )}
 >
 {value}
 </span>
 </div>
 );
}

function TelemetryChannelPlate({ label, channel }: { label: string; channel?: NasTelemetryChannel }) {
 const state = channel?.state || 'unknown';
 return (
 <div className="min-h-[66px] rounded border border-zinc-900/80 bg-zinc-950/50 p-2.5">
 <div className="flex items-center justify-between gap-2">
 <span className="text-[9px] font-semibold tracking-[0.08em] text-zinc-500">{label}</span>
 <span className={cn(
 'px-1.5 py-0.5 text-[8px] font-semibold border rounded',
 state === 'healthy' && 'text-emerald-400 border-emerald-500/25 bg-emerald-500/10',
 state === 'degraded' && 'text-amber-400 border-amber-500/25 bg-amber-500/10',
 state === 'stale' && 'text-sky-400 border-sky-500/25 bg-sky-500/10',
 state === 'inactive' && 'text-zinc-500 border-zinc-700/40 bg-zinc-800/30',
 state === 'unknown' && 'text-rose-400 border-rose-500/25 bg-rose-500/10',
 )}>
 {state}
 </span>
 </div>
 <div className="mt-2 truncate text-[9px] font-bold text-zinc-400" title={channel?.reason || channel?.source || 'unknown'}>
 {channel?.last_seen ? formatTime(channel.last_seen) : channel?.reason || 'No sample'}
 </div>
 <div className="truncate text-[8px] font-medium text-zinc-600">{channel?.source || 'unknown source'}</div>
 </div>
 );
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

export function NasDetailModal({ nas, onClose }: NasDetailModalProps) {
 const { activeTab, setActiveTab } = useTabs('overview');
 const { showError } = useToast();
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
 React.useEffect(() => {
 let cancelled = false;
 const currentNasId = nas?.id;
 if (!currentNasId) return;

 void apiFetch<Nas>(`/radius/nas/${currentNasId}`)
 .then((freshNas) => {
 if (!cancelled) {
 setNasDetailState({ nasId: currentNasId, nas: freshNas as NasRow });
 setLocalInterfaceInfo((freshNas.interface_info || {}) as Record<string, unknown>);
 }
 })
 .catch(() => {
 // Keep the live overlay if the canonical refresh fails.
 });

 return () => {
 cancelled = true;
 };
 }, [nas?.id, setLocalInterfaceInfo]);

 const detailedNas = nasDetailState.nasId === nas?.id ? nasDetailState.nas : null;
 const liveNas = React.useMemo(() => {
 if (!nas) return null;
 const canonicalNas = detailedNas ?? nas;
 // [2026-07-07] FIX: nas (list prop) is the base, detailedNas (fresh fetch) overrides it.
 // Previous order overwrote fresh detail data with stale list data.
 return {
 ...nas,
 ...canonicalNas,
 interface_info: localInterfaceInfo
 };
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
 if (!liveNas?.id) return;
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
 }, [liveNas, setLocalInterfaceInfo, showError]);

 const { data: analytics } = useNasAnalytics(liveNas?.id && liveNas.id > 0 ? liveNas.id : 0, refreshIntervalMs);
 const { data: flowSummary } = useNasFlowSummary(liveNas?.id && liveNas.id > 0 ? liveNas.id : 0, 24, refreshIntervalMs);
 const { data: portStats, refetch: refetchPortStats } = useNasPortStats(liveNas?.id && liveNas.id > 0 ? liveNas.id : 0, 1, refreshIntervalMs);
 const { data: coaMetrics } = useCoAMetrics(24);

 // [2026-07-07] FIX: Force refetch port stats when NAS ID becomes available.
 // The useNasPortStats hook may not fire on initial mount due to liveNas being null
 // on first render. This ensures data is fetched as soon as the NAS ID is known.
 React.useEffect(() => {
   if (liveNas?.id && liveNas.id > 0) {
     void refetchPortStats();
   }
 }, [liveNas?.id, refetchPortStats]);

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
 const totalFaults = sortedInterfaces.reduce((acc, iface) => acc + (iface.errors_in || 0) + (iface.errors_out || 0) + (iface.discards_in || 0) + (iface.discards_out || 0), 0);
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
 const { data: portMonthlyStats } = useNasPortMonthlyStats(
 liveNas?.id && liveNas.id > 0 ? liveNas.id : 0,
 selectedLedgerInterface?.index || 0,
 );

  const handleExportMonthly = React.useCallback(() => {
    if (!liveNas?.id || !selectedLedgerInterface || isExporting) return;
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

 const availableRoles = ['WAN', 'Local/LAN', 'VLAN', 'SFP', 'Trunk', 'Management'];

 return (
 <div className="flex flex-col items-end gap-2">
 <div className="flex flex-wrap justify-end gap-1">
 {tags.map(tag => (
 <button
 key={tag}
 type="button"
 onClick={() => handleUpdateInterfaceTags(name, tag)}
 className={cn(
 "px-1.5 py-0.5 rounded text-[8px] font-semibold tracking-tighter border transition-all hover:brightness-125",
 tag === 'WAN' ? "bg-sky-500/10 text-sky-400 border-sky-500/20" :
 tag === 'Local/LAN' ? "bg-zinc-800/40 text-zinc-500 border-zinc-700/30" :
 tag.startsWith('VLAN') ? "bg-purple-500/10 text-purple-400 border-purple-500/20" :
 tag === 'SFP' ? "bg-amber-500/10 text-amber-400 border-amber-500/20" :
 tag === 'Trunk' ? "bg-indigo-500/10 text-indigo-400 border-indigo-500/20" :
 tag === 'Management' ? "bg-rose-500/10 text-rose-400 border-rose-500/20" :
 "bg-zinc-800/40 text-zinc-500 border-zinc-700/30"
 )}
 >
 {tag}
 </button>
 ))}
 </div>
 
 <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
 <span className="text-[7px] font-bold text-zinc-600 mr-1">Assign:</span>
 {availableRoles.filter(r => !tags.includes(r)).map(role => (
 <button
 key={role}
 type="button"
 onClick={() => handleUpdateInterfaceTags(name, role)}
 className="text-[7px] font-bold text-zinc-500 hover:text-zinc-300 border border-zinc-800 px-1 rounded hover:bg-zinc-900 transition-colors"
 >
 +{role}
 </button>
 ))}
 </div>
 </div>
 );
 }, [liveNas, handleUpdateInterfaceTags]);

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
 <span className="font-bold text-zinc-200 text-[11px]">{row.name}</span>
 {row.description && (
 <span className="text-[9px] text-zinc-600 font-medium truncate max-w-[120px]" title={row.description}>{row.description}</span>
 )}
 </div>
 )
 },
 {
 header: 'Status',
 accessorKey: 'status',
 align: 'center',
 cell: (row) => {
 const normalizedStatus = String(row.status || 'unknown').toLowerCase();
 const normalizedAdmin = String(row.admin_status || '').toLowerCase();
 const linkState = row.sample_state !== 'fresh'
 ? row.sample_state
 : !row.enabled || normalizedAdmin === 'down'
 ? 'admin_down'
 : normalizedStatus;
 const label = linkState === 'up'
 ? 'Up'
 : linkState === 'down'
 ? 'Down'
 : linkState === 'not_present'
 ? 'Not present'
 : linkState === 'admin_down'
 ? 'Admin down'
 : linkState === 'stale'
 ? 'Stale'
 : linkState === 'no_sample'
 ? 'No sample'
 : 'Unknown';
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
 const tooltip = `Link: ${normalizedStatus || 'unknown'} / Admin: ${normalizedAdmin || 'unknown'} / Telemetry: ${sampleLabel}`;
 return (
 <TooltipProvider delayDuration={100}>
 <Tooltip>
 <TooltipTrigger asChild>
 <div className={cn(
 "inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-[9px] font-semibold tracking-tight",
 tone === 'success' && "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
 tone === 'danger' && "border-rose-500/20 bg-rose-500/10 text-rose-400",
 tone === 'warning' && "border-amber-500/20 bg-amber-500/10 text-amber-400",
 tone === 'muted' && "border-zinc-800 bg-zinc-900/70 text-zinc-500",
 )}>
 <span className={cn(
 "h-1.5 w-1.5 rounded-full",
 tone === 'success' ? "bg-emerald-500" : tone === 'danger' ? "bg-rose-500" : tone === 'warning' ? "bg-amber-500" : "bg-zinc-600"
 )} />
 {label}
 </div>
 </TooltipTrigger>
 <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 text-[9px] font-bold tracking-tight text-zinc-100">
 {tooltip}
 </TooltipContent>
 </Tooltip>
 </TooltipProvider>
 );
 }
 },
 {
 header: 'Max Speed',
 accessorKey: 'speed_bps',
 sortable: true,
 align: 'center',
 cell: (row) => (
 <span className="text-[10px] font-bold text-zinc-500 tabular-nums">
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
 "text-[10px] font-semibold tabular-nums",
 utilPct === null ? 'text-zinc-600' : utilPct > 80 ? 'text-rose-400' : utilPct > 50 ? 'text-amber-400' : 'text-emerald-400'
 )}>
 {utilPct !== null ? `${utilPct.toFixed(0)}%` : row.sample_state === 'no_sample' ? 'No sample' : 'No speed'}
 </span>
 {utilPct !== null && (
 <div className="h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
 <div className={cn("h-full rounded-full transition-all", utilColor)} style={{ width: `${utilPct}%` }} />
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
 return <span className="text-[10px] font-bold text-zinc-600">No sample</span>;
 }
 return (
 <div className="flex flex-col items-end tabular-nums">
 <span className="text-emerald-500 font-bold leading-none mb-0.5 text-[10px]">{formatThroughput(row.traffic_in_bps)}</span>
 <span className="text-blue-500 font-bold leading-none text-[10px]">{formatThroughput(row.traffic_out_bps)}</span>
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
 const hasFaults = errors + discards > 0;
 return (
 <div className="flex flex-col items-end tabular-nums">
 <span className={cn("text-[10px] font-semibold", hasFaults ? 'text-rose-400' : 'text-zinc-500')}>{errors}</span>
 <span className="text-[8px] font-bold text-zinc-600">err / {discards} drop</span>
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
 ], [renderInterfaceTags]);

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
 const snmpLastSample = snmpChannel?.last_seen ? formatTime(snmpChannel.last_seen) : 'No sample';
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

 return (
 <Dialog open={!!liveNas} onOpenChange={onClose}>
 <DialogContent aria-describedby={undefined} className="w-full max-w-none sm:w-[calc(100vw-32px)] xl:w-[1120px] mx-auto bg-zinc-950 border border-zinc-800 p-0 overflow-hidden shadow-none rounded-none sm:rounded [&>button]:hidden sm:my-6 max-h-screen sm:max-h-[calc(100vh-48px)]">
 <DialogTitle className="sr-only">NAS Details: {liveNas.shortname || liveNas.nasname}</DialogTitle>
 <div className="bg-zinc-950 px-4 py-2 flex items-center justify-between border-b border-zinc-800 select-none">
 <div className="flex items-center gap-2">
 <div className={cn(
 "w-5 h-5 flex items-center justify-center text-zinc-400 rounded border border-zinc-700/50 shadow-inner",
 liveNas.is_online ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400" : liveNas.is_enabled ? "bg-rose-500/10 border-rose-500/25 text-rose-400" : "bg-zinc-900"
 )}>
 <Information size={14} />
 </div>
 <span className="text-[11px] font-bold text-zinc-300 tracking-tight">
 NAS Details: {liveNas.shortname || liveNas.nasname} {liveNas.is_online ? '(Connected)' : liveNas.is_enabled ? '(Ping Failed)' : '(Disabled)'}
 </span>
 </div>
 <div className="flex items-center gap-3">
 <div className="flex items-center gap-1 bg-zinc-950/80 px-1.5 py-0.5 rounded border border-zinc-800/80 shadow-inner">
 <span className="text-[8px] font-bold text-zinc-500 px-1">UI:</span>
 {(['30', '45', '60'] as const).map(mode => (
 <button
 key={mode}
 type="button"
 onClick={() => setRefreshMode(mode)}
 className={cn(
 "px-1.5 py-0.5 rounded text-[8px] font-bold transition-all",
 refreshMode === mode 
 ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" 
 : "text-zinc-500 hover:text-zinc-300"
 )}
 >
 {`${mode}s`}
 </button>
 ))}
 </div>
 <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group rounded">
 <Close size={14} className="text-zinc-400 group-hover:text-rose-500" />
 </DialogClose>
 </div>
 </div>

 <div className="flex flex-col h-[calc(100vh-40px)] sm:h-[calc(100vh-96px)] xl:h-[760px] max-h-screen">
 <div className="bg-zinc-950 border-b border-zinc-800 px-5 pt-2.5 pb-0 flex items-end gap-1 overflow-x-auto scrollbar-hidden shrink-0 shadow-none z-10 select-none">
 {navTabs.map(tab => (
 <button
 key={tab.id}
 onClick={() => setActiveTab(tab.id)}
 className={cn(
 "flex items-center gap-2.5 px-4 text-[11px] font-semibold tracking-tight transition-colors rounded-t shrink-0 relative outline-none select-none focus-visible:ring-2 focus-visible:ring-blue-500/50",
 activeTab === tab.id
 ? "bg-zinc-900 border border-zinc-700 border-b-zinc-900 text-zinc-100 h-[32px] z-20 -mb-[1px]"
 : "border border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/60 h-[32px] -mb-[1px]"
 )}
 >
 <span className={cn("transition-colors", activeTab === tab.id ? "text-zinc-100" : "text-zinc-600")}>
 {React.cloneElement(tab.icon as React.ReactElement<{ size?: number; stroke?: number }>, { size: 12 })}
 </span>
 {tab.label}
 </button>
 ))}
 </div>

 <div className="flex-1 bg-zinc-950 flex flex-col overflow-hidden">
 <div className="flex-1 overflow-y-auto p-5 scrollbar-hidden">

 <TabPanel value="overview" activeTab={activeTab}>
 <div className="space-y-6 pb-6">
 <div className="grid grid-cols-2 gap-x-12 gap-y-2">
 <TechnicalRow
 label="Connection State"
 value={liveNas.is_online ? 'Connected' : liveNas.is_enabled ? 'Ping Failed' : 'Offline'}
 status={liveNas.is_online ? 'success' : liveNas.is_enabled ? 'danger' : 'warning'}
 />
 <TechnicalRow label="Operational Mode" value={liveNas.is_enabled ? 'Provisioned' : 'Disabled'} status={liveNas.is_enabled ? 'success' : 'danger'} />
 <TechnicalRow label="Node Uptime" value={liveNas.uptime_human || '0s'} />
 <TechnicalRow label="Telemetry Seen" value={liveNas.last_seen ? formatTime(liveNas.last_seen) : '---'} />
 <TechnicalRow label="Identity IP" value={liveNas.nasname} />
 <TechnicalRow label="Infrastructure Vendor" value={liveNas.vendor || 'Generic'} />
 </div>

 <div className="space-y-2 pt-4 border-t border-zinc-900">
 <span className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Telemetry Channels</span>
 <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
 <TelemetryChannelPlate label="SNMP" channel={liveNas.telemetry_channels?.snmp} />
 <TelemetryChannelPlate label="ICMP" channel={liveNas.telemetry_channels?.icmp} />
 <TelemetryChannelPlate label="Flow" channel={liveNas.telemetry_channels?.flow} />
 <TelemetryChannelPlate label="DNS" channel={liveNas.telemetry_channels?.dns} />
 <TelemetryChannelPlate label="RADIUS" channel={liveNas.telemetry_channels?.radius} />
 </div>
 </div>

 <div className="grid grid-cols-2 gap-x-12 gap-y-2 pt-4 border-t border-zinc-900">
 <TechnicalRow
 label="CPU Commitment"
 value={typeof liveNas.cpu_percent === 'number' ? `${liveNas.cpu_percent.toFixed(1)}%` : 'No Data'}
 status={typeof liveNas.cpu_percent !== 'number' ? undefined : liveNas.cpu_percent > 80 ? 'danger' : liveNas.cpu_percent > 50 ? 'warning' : 'success'}
 />
 <TechnicalRow
 label="Core Temperature"
 value={(liveNas.cpu_temperature !== undefined && liveNas.cpu_temperature !== null && liveNas.cpu_temperature !== 0) 
 ? `${liveNas.cpu_temperature}°C (${(liveNas.cpu_temperature || 0) > 75 ? 'Critical' : (liveNas.cpu_temperature || 0) > 60 ? 'High' : 'Optimal'})` 
 : 'No Data'}
 status={(liveNas.cpu_temperature || 0) > 75 ? 'danger' : (liveNas.cpu_temperature || 0) > 60 ? 'warning' : 'success'}
 tooltip="CPU hardware thermal state. Optimal: <60°C, High: 60-75°C, Critical: >75°C."
 />
 <TechnicalRow
 label="Memory Commitment"
 value={typeof liveNas.memory_percent === 'number' ? `${liveNas.memory_percent.toFixed(1)}%` : 'No Data'}
 status={typeof liveNas.memory_percent !== 'number' ? undefined : liveNas.memory_percent > 90 ? 'danger' : liveNas.memory_percent > 70 ? 'warning' : 'success'}
 />
 <TechnicalRow
 label="Storage Commitment"
 value={typeof liveNas.storage_percent === 'number' ? `${liveNas.storage_percent.toFixed(1)}%` : 'No Data'}
 status={typeof liveNas.storage_percent !== 'number' ? undefined : liveNas.storage_percent > 90 ? 'danger' : liveNas.storage_percent > 75 ? 'warning' : 'success'}
 />
 </div>

 <div className="grid grid-cols-2 gap-x-12 pt-4 border-t border-zinc-900">
 <TechnicalRow label="Active Sessions" value={String(liveNas.active_sessions || 0)} />
 <TechnicalRow label="Network Latency" value={typeof liveNas.latency_ms === 'number' ? `${liveNas.latency_ms.toFixed(3)}ms` : '---'} />
 {typeof liveNas.packet_loss === 'number' && (
 <TechnicalRow
 label="Packet Loss"
 value={`${liveNas.packet_loss.toFixed(1)}%`}
 status={liveNas.packet_loss > 5 ? 'danger' : liveNas.packet_loss > 1 ? 'warning' : 'success'}
 />
 )}
 {typeof liveNas.availability_pct === 'number' && (
 <TechnicalRow
 label="SLA Availability"
 value={`${liveNas.availability_pct.toFixed(2)}%`}
 status={liveNas.availability_pct < 99 ? 'danger' : liveNas.availability_pct < 99.9 ? 'warning' : 'success'}
 />
 )}
 </div>

 {/* [2026-05-21] Codex
 CHANGE : Present Rust as the NAS SNMP polling source of truth.
 REASON : Zabbix may remain an observability sink, but the NAS drilldown
 must not imply it owns SNMP runtime telemetry after cutover.
 IMPACT : NAS detail SNMP status copy and rollback clarity.
 REF : NAS-RUST-TELEMETRY-CUTOVER */}
 <div className="space-y-2 pt-4 border-t border-zinc-900">
 <div className="flex items-center justify-between mb-1">
 <span className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Telemetry &amp; Integration</span>
 <span className={cn(
 "text-[8px] font-semibold tracking-widest px-2 py-0.5 rounded border",
 liveNas.snmp_version === 'v3'
 ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
 : 'text-zinc-500 bg-zinc-800/50 border-zinc-700/30'
 )}>
 {liveNas.snmp_version?.toUpperCase() || 'v2c'}
 </span>
 </div>
 <div className="grid grid-cols-2 gap-x-12">
 <TechnicalRow label="SNMP Port" value={String(liveNas.snmp_port || 161)} />
 <TechnicalRow
 label="Polling Engine"
 value="Rust Engine"
 status="success"
 />
 <TechnicalRow
 label="SNMP Freshness"
 value={snmpChannel?.state || 'unknown'}
 status={snmpChannel?.state === 'healthy' ? 'success' : snmpChannel?.state === 'stale' || snmpChannel?.state === 'degraded' ? 'warning' : 'danger'}
 tooltip="Rust SNMP channel state derived from the latest successful sample and poll reason."
 />
 <TechnicalRow
 label="Last SNMP Sample"
 value={snmpLastSample}
 status={snmpChannel?.last_seen ? 'success' : 'warning'}
 />
 <TechnicalRow
 label="SNMP Poll Duration"
 value={snmpPollDuration}
 status={liveNas.snmp_poll_latency_ms ? 'success' : 'warning'}
 tooltip="Rust SNMP request duration. ICMP latency is shown separately as Network Latency."
 />
 <TechnicalRow
 label="SNMP Reason"
 value={snmpReason}
 status={snmpReason === 'healthy' ? 'success' : 'warning'}
 />
 <TechnicalRow
 label="Detail Refresh"
 value={`${refreshMode}s`}
 status="success"
 tooltip="Frontend query refresh interval for this modal. Rust poll interval remains controlled by SNMP_POLLER_INTERVAL_SECS."
 />
 {liveNas.snmp_version === 'v3' && (
 <>
 <TechnicalRow
 label="Security Name"
 value={liveNas.snmp_security_name || '⚠ Not Set'}
 status={liveNas.snmp_security_name ? undefined : 'danger'}
 tooltip="SNMPv3 USM Username — must match device configuration"
 />
 <TechnicalRow
 label="Auth Protocol"
 value={liveNas.snmp_auth_protocol || '⚠ Not Set'}
 status={liveNas.snmp_auth_protocol ? 'success' : 'danger'}
 />
 <TechnicalRow
 label="Privacy Protocol"
 value={liveNas.snmp_priv_protocol || '⚠ Not Set'}
 status={liveNas.snmp_priv_protocol ? 'success' : 'danger'}
 />
 </>
 )}
 {liveNas.snmp_version !== 'v3' && (
 <TechnicalRow
 label="Community String"
 value={liveNas.community ? '••••••••' : '⚠ Not Set'}
 status={liveNas.community ? undefined : 'warning'}
 tooltip="SNMP v1/v2c community string — masked for security"
 />
 )}
 <TechnicalRow
 label="Zabbix Integration"
 value={zabbixIntegration.value}
 status={zabbixIntegration.status}
 tooltip={zabbixIntegration.tooltip}
 />
 </div>
 </div>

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
 <span className="text-[9px] font-bold text-zinc-500">Updated {format(new Date(liveNas.last_seen), 'HH:mm:ss')}</span>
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
 </TabPanel>

 <TabPanel value="network" activeTab={activeTab}>
 <div className="space-y-8 pb-6">
 <div className="space-y-4">
 <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
 <div className="flex items-center gap-2">
 <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Active Interfaces</h4>
 </div>
 <button
 type="button"
 onClick={handleDiscoverInterfaces}
 disabled={isDiscoveringInterfaces}
 className="px-2 py-1 text-[9px] font-semibold text-sky-400 border border-sky-500/25 bg-sky-500/10 rounded hover:bg-sky-500/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
 >
 {isDiscoveringInterfaces ? 'Discovering...' : 'Discover via Rust'}
 </button>
 </div>
 {interfaceDiscoveryMessage && (
 <div className="text-[9px] font-bold text-zinc-400 border border-zinc-900 bg-black/30 px-2 py-1.5 rounded">
 {interfaceDiscoveryMessage}
 </div>
 )}
 <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
 <div className="rounded border border-zinc-900 bg-black/30 px-3 py-2">
 <span className="block text-[8px] font-semibold tracking-widest text-zinc-600">Ports</span>
 <span className="text-sm font-semibold tabular-nums text-zinc-200">{interfaceSummary.totalPorts}</span>
 </div>
 <div className="rounded border border-zinc-900 bg-black/30 px-3 py-2">
 <span className="block text-[8px] font-semibold tracking-widest text-zinc-600">Fresh samples</span>
 <span className="text-sm font-semibold tabular-nums text-emerald-400">{interfaceSummary.freshPorts}/{interfaceSummary.totalPorts}</span>
 {interfaceSummary.stalePorts + interfaceSummary.noSamplePorts > 0 && (
 <span className="ml-1 text-[9px] font-bold text-amber-500">{interfaceSummary.stalePorts} stale / {interfaceSummary.noSamplePorts} empty</span>
 )}
 </div>
 <div className="rounded border border-zinc-900 bg-black/30 px-3 py-2">
 <span className="block text-[8px] font-semibold tracking-widest text-zinc-600">
 {interfaceSummary.throughputScope === 'wan' ? 'WAN Throughput' : 'Interface I/O Sum'}
 </span>
 <span
 className="text-sm font-semibold tabular-nums text-zinc-200"
 title={interfaceSummary.throughputScope === 'wan' ? 'Sum of tagged WAN interfaces' : 'Non-unique sum; routed traffic may appear on multiple interfaces'}
 >
 {formatThroughput(interfaceSummary.totalBps)}
 </span>
 </div>
 <div className="rounded border border-zinc-900 bg-black/30 px-3 py-2">
 <span className="block text-[8px] font-semibold tracking-widest text-zinc-600">Fault counters</span>
 <span className={cn("text-sm font-semibold tabular-nums", interfaceSummary.totalFaults > 0 ? 'text-rose-400' : 'text-zinc-200')}>{interfaceSummary.totalFaults}</span>
 </div>
 <div className="rounded border border-zinc-900 bg-black/30 px-3 py-2">
 <span className="block text-[8px] font-semibold tracking-widest text-zinc-600">Last sample</span>
 <span className="text-[11px] font-semibold tabular-nums text-zinc-300">{interfaceSummary.latestObservedAt ? formatTime(interfaceSummary.latestObservedAt) : 'No data'}</span>
 </div>
 </div>
 <div className="bg-[#0c0c0e] border border-zinc-900 overflow-hidden rounded">
 <DataTable
 data={sortedInterfaces}
 columns={interfaceColumns}
 density="compact"
 borderless
 hidePagination
 minRows={6}
 emptyTitle="No interface telemetry"
 emptyDescription="Run Discover via Rust or wait for the next SNMP telemetry sample."
 />
 </div>
 </div>

 <div className="space-y-4 pt-6 border-t border-zinc-900">
 <div className="flex items-center justify-between">
 <div className="flex flex-col gap-0.5">
 <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Historical Monthly Usage</h4>
 <span className="text-[9px] font-bold text-zinc-600 tracking-tight">TimescaleDB SNMP counter-delta telemetry · available data only</span>
 </div>
 <div className="flex items-center gap-2">
 <Select value={effectiveSelectedLedgerYear} onValueChange={setSelectedLedgerYear}>
 <SelectTrigger className="h-7 bg-zinc-900/50 border-zinc-800 rounded text-[10px] font-bold text-zinc-400 min-w-[60px] w-[60px] hover:bg-zinc-800 transition-colors px-2 [&>svg]:hidden">
 <SelectValue placeholder="Year" />
 </SelectTrigger>
 <SelectContent className="bg-zinc-950 border-zinc-800 min-w-[60px] w-[60px] rounded shadow-2xl">
 {availableYears.map(y => (
 <SelectItem key={y} value={y} className="text-[10px] font-bold py-1.5 pl-2 pr-2 [&>span:first-child]:hidden">
 {y}
 </SelectItem>
 ))}
 </SelectContent>
 </Select>

 <Select value={resolvedSelectedLedgerIface} onValueChange={setSelectedLedgerIface}>
 <SelectTrigger className="h-7 bg-zinc-900/50 border-zinc-800 rounded text-[10px] font-bold text-zinc-400 min-w-[120px] max-w-[180px] hover:bg-zinc-800 transition-colors px-2 [&>svg]:hidden">
 <SelectValue placeholder="Interface" />
 </SelectTrigger>
 <SelectContent className="bg-zinc-950 border-zinc-800 max-h-[200px] min-w-[120px] w-[var(--radix-select-trigger-width)] rounded shadow-2xl">
 {ledgerInterfaceOptions.map(iface => (
 <SelectItem key={iface.name} value={iface.name} className="text-[10px] font-bold py-1.5 pl-2 pr-2 [&>span:first-child]:hidden">
 {iface.name}
 </SelectItem>
 ))}
 </SelectContent>
 </Select>
 </div>
 </div>
 <div className="flex items-center gap-2 shrink-0">
 <button
   type="button"
   onClick={handleExportMonthly}
   disabled={isExporting || !selectedLedgerInterface}
   className="h-7 px-2.5 bg-zinc-900/50 border border-zinc-800 rounded text-[10px] font-bold text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-50 transition-colors flex items-center gap-1.5"
 >
   <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
   {isExporting ? 'Exporting...' : 'Export CSV'}
 </button>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
 {!selectedLedgerInterface ? (
 <div className="col-span-full py-12 flex flex-col items-center justify-center border border-dashed border-zinc-900 rounded bg-black/20">
 <RecentlyViewed size={24} className="text-zinc-800/50 mb-2" />
 <span className="text-[10px] font-bold text-zinc-600">Select an interface to load canonical telemetry.</span>
 </div>
 ) : ledgerData.length === 0 ? (
 <div className="col-span-full py-12 flex flex-col items-center justify-center border border-dashed border-zinc-900 rounded bg-black/20">
 <RecentlyViewed size={24} className="text-zinc-800/50 mb-2" />
 <span className="text-[10px] font-bold text-zinc-600">No telemetry data for {effectiveSelectedLedgerYear}</span>
 </div>
 ) : (
 ledgerData.map((row, idx) => (
 <div key={idx} className="p-3 bg-black/40 border border-zinc-900 rounded space-y-3 group hover:border-zinc-700/50 transition-all shadow-sm">
 <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
 <span className="text-[11px] font-bold text-zinc-300">{row.month}</span>
 <span className="text-[10px] font-bold text-zinc-500 tabular-nums">{formatBytes(row.total)}</span>
 </div>
 <div className="grid grid-cols-2 gap-4">
 <div className="space-y-0.5">
 <span className="text-[8px] font-bold text-zinc-600 tracking-tight">{ledgerDirectionLabels.received}</span>
 <div className="text-[10px] font-bold text-emerald-500 tabular-nums">{formatBytes(row.rx)}</div>
 </div>
 <div className="space-y-0.5 text-right">
 <span className="text-[8px] font-bold text-zinc-600 tracking-tight">{ledgerDirectionLabels.transmitted}</span>
 <div className="text-[10px] font-bold text-blue-500 tabular-nums">{formatBytes(row.tx)}</div>
 </div>
 </div>
 </div>
 ))
 )}
 </div>
 </div>
 </div>
 </TabPanel>

 <TabPanel value="intelligence" activeTab={activeTab}>
 <div className="space-y-8 pb-6">
 <div className="grid grid-cols-4 gap-4 p-4 bg-black/40 border border-zinc-900 rounded">
 <div className="space-y-1">
 <span className="text-[9px] font-semibold text-zinc-500 tracking-tight block">Total Auth Sessions</span>
 <span className="text-sm font-semibold text-zinc-200 tabular-nums">{analytics?.total_sessions?.toLocaleString() || '---'}</span>
 </div>
 <div className="space-y-1">
 <span className="text-[9px] font-semibold text-zinc-500 tracking-tight block">Cumulative Identities</span>
 <span className="text-sm font-semibold text-zinc-200 tabular-nums">{analytics?.unique_users?.toLocaleString() || '---'}</span>
 </div>
 <div className="space-y-1">
 <span className="text-[9px] font-semibold text-zinc-500 tracking-tight block">Policy Success</span>
 <span className="text-sm font-semibold text-emerald-500 tabular-nums">{coaMetrics ? `${coaMetrics.success_rate.toFixed(1)}%` : '---'}</span>
 </div>
 <div className="space-y-1">
 <span className="text-[9px] font-semibold text-zinc-500 tracking-tight block">Avg CoA Latency</span>
 <span className="text-sm font-semibold text-zinc-300 tabular-nums">{coaMetrics ? `${coaMetrics.avg_latency_ms.toFixed(0)}ms` : '---'}</span>
 </div>
 </div>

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
 <span className="text-sm font-semibold text-zinc-100 tabular-nums">{flowSummary ? formatBytes(flowSummary.bytes) : '---'}</span>
 </div>
 <div className="p-3 border border-zinc-900 bg-black/30 rounded">
 <span className="block text-[8px] font-semibold text-zinc-600">Aggregated flows</span>
 <span className="text-sm font-semibold text-zinc-100 tabular-nums">{flowSummary?.flows.toLocaleString() || '---'}</span>
 </div>
 <div className="p-3 border border-zinc-900 bg-black/30 rounded">
 <span className="block text-[8px] font-semibold text-zinc-600">Latest flow</span>
 <span className="text-[10px] font-semibold text-zinc-300">{flowSummary?.latest_seen ? formatTime(flowSummary.latest_seen) : flowSummary?.reason || 'No sample'}</span>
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
 </TabPanel>

 <TabPanel value="dns" activeTab={activeTab}>
 <div className="h-full min-h-[500px] flex flex-col pb-6">
 <NasDnsForensics nasIp={liveNas.nasname} />
 </div>
 </TabPanel>

 {/* [2026-05-16] Antigravity — GAP-3: Added Location & Compliance sections to Inventory tab */}
 <TabPanel value="inventory" activeTab={activeTab}>
 <div className="space-y-6 pb-6">
 <div className="space-y-1">
 <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Hardware Identity</h4>
 <div className="grid grid-cols-2 gap-x-12 border-t border-zinc-900 pt-1">
 <TechnicalRow label="Hardware Model" value={liveNas.model || 'Not Discovered'} />
 <TechnicalRow label="Firmware Version" value={liveNas.firmware_version || 'Not Discovered'} />
 <TechnicalRow label="Hardware Serial" value={liveNas.serial_number || 'Not Discovered'} />
 <TechnicalRow label="Interface MAC" value={liveNas.mac_address ? formatMacAddress(liveNas.mac_address) : 'Not Discovered'} />
 <TechnicalRow label="Storage Capacity" value={liveNas.storage_size_bytes ? `${(liveNas.storage_size_bytes / (1024**3)).toFixed(1)} GB` : 'Not Discovered'} />
 <TechnicalRow label="Vendor" value={liveNas.vendor || 'Not Discovered'} />
 </div>
 </div>

 <div className="space-y-1 pt-4 border-t border-zinc-900">
 <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Physical Location</h4>
 <div className="grid grid-cols-2 gap-x-12 pt-1">
 <TechnicalRow
 label="Site"
 value={liveNas.site_name || 'Unassigned'}
 status={liveNas.site_name ? undefined : 'warning'}
 />
 <TechnicalRow
 label="Rack"
 value={liveNas.rack_name
 ? `${liveNas.rack_name}${liveNas.rack_position ? ` — U${liveNas.rack_position}` : ''} (${liveNas.rack_face || 'front'})`
 : 'Not Racked'}
 />
 </div>
 </div>

 <div className="space-y-1 pt-4 border-t border-zinc-900">
 <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Security Compliance</h4>
 <div className="grid grid-cols-2 gap-x-12 pt-1">
 <TechnicalRow
 label="RADIUS Secret"
 value={liveNas.has_secret ? 'Configured' : '⚠ Not Set'}
 status={liveNas.has_secret ? 'success' : 'danger'}
 tooltip="Shared RADIUS secret must be set for NAS to authenticate users"
 />
 <TechnicalRow
 label="Monitoring"
 value={liveNas.is_monitored ? 'Rust Telemetry Enabled' : 'Not Monitored'}
 status={liveNas.is_monitored ? 'success' : 'warning'}
 />
 <TechnicalRow
 label="Segment Tags"
 value={liveNas.tags?.length > 0 ? liveNas.tags.join(', ') : 'Untagged'}
 />
 </div>
 </div>

 {liveNas.description && (
 <div className="space-y-3 pt-4 border-t border-zinc-900">
 <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Operational Role</h4>
 <div className="bg-black/40 border border-zinc-900 p-4 rounded">
 <p className="text-[11px] text-zinc-400 leading-relaxed font-medium">
 {liveNas.description}
 </p>
 </div>
 </div>
 )}

 <div className="space-y-3 pt-4 border-t border-zinc-900">
 <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Administrative Notes</h4>
 <div className="bg-black/40 border border-zinc-900 p-6 rounded">
 <p className="text-[11px] text-zinc-500 leading-relaxed italic font-medium">
 {liveNas.comment || 'No operational notes documented.'}
 </p>
 </div>
 </div>
 </div>
 </TabPanel>

 <TabPanel value="logs" activeTab={activeTab}>
 <div className="h-full min-h-[500px] flex flex-col pb-6">
 <NasOperationalEvents 
 nasIp={liveNas.nasname} 
 onViewFullLogs={() => setActiveTab('logs')}
 />
 </div>
 </TabPanel>

 <TabPanel value="audit-sla" activeTab={activeTab}>
 <div className="h-full min-h-[500px] flex flex-col pb-6 space-y-4 p-4">
 <NasAuditTimeline nasId={liveNas.id} />

 <div className="border-t border-zinc-800/50" />

 <NasSlaPanel nasId={liveNas.id} />

 <div className="border-t border-zinc-800/50" />

 <NasServiceImpactPanel nasId={liveNas.id} />
 </div>
 </TabPanel>
 </div>

 <div className="h-[52px] bg-zinc-950 border-t border-zinc-800 flex items-center justify-between px-5 shrink-0">
 <div className="flex items-center gap-3">
 <span className="text-[10px] font-bold text-zinc-500 tracking-tight">Sessions: <span className="text-zinc-300 font-semibold">{liveNas.active_sessions || 0}</span></span>
 <span className="text-zinc-800">|</span>
 <span className="text-[10px] font-bold text-zinc-500 tracking-tight">RTT: <span className="text-zinc-300 font-semibold">{typeof liveNas.latency_ms === 'number' ? `${liveNas.latency_ms.toFixed(3)}ms` : '---'}</span></span>
 <span className="text-zinc-800">|</span>
 <span className="text-[10px] font-bold text-zinc-500 tracking-tight">↓ <span className="text-emerald-400 font-semibold">{formatThroughput(trafficIntelligence.ingressBps)}</span></span>
 <span className="text-[10px] font-bold text-zinc-500 tracking-tight">↑ <span className="text-blue-400 font-semibold">{formatThroughput(trafficIntelligence.egressBps)}</span></span>
 </div>
 <div className="flex items-center gap-2">
 <div className={cn("w-1.5 h-1.5 rounded-full", liveNas.is_online ? "bg-emerald-500" : "bg-rose-500")} />
 <span className={cn("text-[10px] font-semibold tracking-tight", liveNas.is_online ? "text-emerald-500" : "text-rose-500")}>
 {liveNas.is_online ? "Operational" : "Offline"}
 </span>
 </div>
 </div>
 </div>
 </div>
 </DialogContent>
 </Dialog>
 );
}
