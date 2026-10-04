// [DATE: 2026-09-23] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Clean up nested main landmark and pad container against floating bulk-actions overlay.
// REASON  : Eliminate HTML5 nested main violation and prevent bottom table rows from being covered by bulk actions.
// IMPACT  : NAS page container layout semantics, accessibility, and pagination visibility.
// REF     : NAS-UIX-POLISH-ENTERPRISE-2026-09-23

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize NAS workspace controls to the shared neutral action scale.
// REASON  : Route-local blue focus and action treatments bypassed the shared enterprise Button contract.
// IMPACT  : NAS toolbar presentation and keyboard focus only; filtering, pagination, and request flows remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Guard cursor-page responses against newer NAS inventory requests.
// REASON  : A stale load-more response could append data from the previous query after a search or refresh had replaced the list.
// IMPACT  : NAS frontend request lifecycle, cursor pagination, and operator-visible inventory consistency; backend contracts are unchanged.
// REF     : CNIAP-0155

// [2026-08-18] Antigravity
// CHANGE : Implemented debounced search input, chunked bulk action concurrency, explicit Rack/Room types, and enabled flexible rows-per-page pagination.
// REASON : Optimize rendering performance during fast typing on large registries, prevent HTTP connection starvation on bulk actions, harden type-safety, and restore multi-page density controls.
// IMPACT : NasPage search responsiveness, bulk action reliability, table pagination controls, and component contract typing.
// REF : NAS-PERF-POLISH-2026-08-18

// [DATE: 2026-07-12] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Reduced decorative filter toolbar glass treatment for the NAS design baseline.
// REASON  : The NAS page is becoming the reference layout; the toolbar should read as a structural control strip, not a glass overlay.
// IMPACT  : NAS inventory toolbar surface only.
// REF     : NAS-UI-BASELINE-2026-07-12

// [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Added query parameter synchronization to sync global search queries.
// REASON  : User requirement to filter NAS table when redirected from the global search.
// IMPACT  : NAS Inventory page load and filter state.
// REF     : none

// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE : Tightened per-NAS SLA map typing and removed unsafe response unwrapping.
// REASON : Frontend lint requires zero explicit any while preserving per-row SLA accuracy.
// IMPACT : NasPage SLA query typing and NasTable prop contract.
// REF : NAS-SLA-TYPE-SAFETY-2026-07-05

// [2026-05-17] engineer@sistem.id
// CHANGE : Symmetrized margins of the metrics panel and cleaned up redundant borders.
// REASON : Satisfy user request ("gap antara metric ke table iut sama besar nya dengan mteric ke header") to ensure balanced vertical spacing.
// IMPACT : NAS operational view page layout.
// REF : METRICS-MARGINS-SYMMETRY

// [2026-05-09] Antigravity
// CHANGE : Overhauled NasPage with 'Operational Workspace' design philosophy
// REASON : Implement high-density NOC interface inspired by WinBox, UniFi, and Splunk
// IMPACT : NAS operational interface UX
// REF : NOC-OPERATIONAL-REDSIGN

// [2026-05-18] engineer@sistem.id
// CHANGE : Added URL query-param sync (?detail={id}) for NasDetailModal
// REASON : Resolves deep-linking gap — NAS detail pages can now be bookmarked and shared via URL
// without losing inventory list context. Follows Datadog/Grafana hybrid modal pattern.
// IMPACT : NasPage URL state, NasDetailModal open/close handlers, browser Back/Forward history
// REF : NAS-DETAIL-URL-SYNC

// [2026-05-18] engineer@sistem.id
// CHANGE : Conditionally mounted NasRegistrationModal inside NasPage workspace based on isModalOpen boolean.
// REASON : Eliminates initial double-render visual jitter / layout shaking (geter pas awal masuk) by ensuring states are clean and perfectly initialized from props on the very first mount.
// IMPACT : NasPage layout, NAS registration modal instantiation lifecycle.
// REF : NAS-MODAL-LIFE-CYCLE-JITTER

// [2026-05-25] engineer@sistem.id
// CHANGE : Refined NAS workspace controls for enterprise NOC/Admin scanning and reduced repeated filter work.
// REASON : Keep NAS inventory aligned with the enterprise sidebar philosophy: restrained visuals, clear controls, and faster route/workspace comprehension.
// IMPACT : NAS page toolbar, filter count visibility, trend calculation placement, and client-side filtering performance.
// REF : NAS-ENTERPRISE-WORKSPACE-2026-05-25

// [2026-07-05] engineer@sistem.id
// CHANGE : Added Array.isArray() guards to nasList.reduce(), nasList.filter(), for...of nasList, and sites.map() in all useMemo blocks.
// REASON : s.reduce is not a function runtime crash on /radius/nas (page-DZZ-6xXy.js) when API response envelope is not yet unwrapped or state races with a non-array value.
// IMPACT : stats useMemo, filteredNasList useMemo, siteNameById useMemo, deriveFreshLiveTotals helper.
// REF : NOC-OPERATIONAL-STABILITY

// [2026-05-25] Codex
// CHANGE : Tightened the NAS toolbar into a more legible control strip with clearer counts and focus states.
// REASON : Improve route-to-data scanning without adding extra chrome to the workspace.
// IMPACT : NasPage search, filter, and registry count controls.
// REF : NAS-PAGE-TOOLBAR-POLISH-2026-05-25

'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef, useDeferredValue, startTransition } from 'react';
import { Filter as FilterIcon, Search as SearchIcon } from '@/lib/icons/carbon';
import { useRouter, useSearchParams } from '@/lib/next-compat';
import { apiFetch } from '@/lib/api-client';
import { readStoredJson, writeStoredJson } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { NasTable } from '@/components/features/radius/nas/NasTable';
import { NasBulkActions } from '@/components/features/radius/nas/NasBulkActions';
import { NasRegistrationModal } from '@/components/features/radius/nas/NasRegistrationModal';
import { NasImportModal } from '@/components/features/radius/nas/NasImportModal';
import { NasControlHeader } from '@/components/features/radius/nas/NasControlHeader';
import { NasObservabilityGrid } from '@/components/features/radius/nas/NasObservabilityGrid';
import { NasDetailModal } from '@/components/features/radius/nas/NasDetailModal';
import {
  DEFAULT_NAS_INVENTORY_FILTERS,
  type NasInventoryFilters,
  type NasRow,
  type NasTelemetrySummary,
  type Rack,
  type Room,
} from '@/components/features/radius/nas-inventory.types';
 import {
  buildTelemetryTrendSeries,
  deriveStandardStatus,
  formatThroughput,
  matchesNasInventoryFilters,
  normalizeNasInventoryFilters,
  normalizeNasTelemetryNumbers,
  sanitizeNasUpdateCredentials
 } from '@/components/features/radius/nas/nas-inventory.utils';
import { NasFilterPanel } from '@/components/features/radius/nas/NasFilterPanel';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { useWebSocket, type WSEvent } from '@/hooks/useWebSocket';
// [2026-08-21] Client-side per-channel monotonic reconciliation (P4-2).
// REF: NAS-REALTIME-ORDERING-2026-08-21
import {
  NasChannelWatermarks,
  channelKeyOf,
  mergeNasResourceTelemetry,
  parseEventTimestamp,
  type NasResourceTelemetryUpdate,
} from '@/components/features/radius/nas/nas-realtime';
import type { NasCreate, NasSlaResponse, Site } from '@/types';
// [2026-05-17] engineer@sistem.id
// CHANGE : Standardized camelCase import of '@/services/radiusApi' to kebab-case '@/services/radius-api'.
// REASON : Resolves compile failure due to standard filename casing in active repo.
// IMPACT : NAS Inventory page compile stability.
// REF : none
import { exportNasXlsx, fetchNasInventory, getAuthLogs, getNetworkUsageTrends, getNasTelemetrySummary } from '@/services/radius-api';
import { getNasSlaBulk } from '@/services/nas-outage-api';

const FILTER_STORAGE_KEY = 'nas-inventory-filters-v3';

// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Reuse one immutable create-form baseline across page rerenders.
// REASON  : Inline defaults changed identity on every WebSocket frame and retriggered modal reset effects.
// IMPACT  : Add NAS form lifecycle and parent realtime rendering stability.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Initialize ports as an undiscovered interface count instead of RADIUS UDP 1812.
// REASON  : The backend field represents physical device ports; authentication port configuration is not part of this contract.
// IMPACT  : New NAS registration payload accuracy; existing NAS records are preserved.
// REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20
const DEFAULT_NAS_CREATE: NasCreate = {
 nasname: '', shortname: '', type: 'mikrotik', ports: 0, server: null,
 community: 'public', snmp_version: 'v2c', snmp_port: 161, zabbix_host_id: null,
 rack_id: null, room_id: null, is_monitored: true, is_enabled: true,
 description: '', comment: '', tags: [], extra_data: {}, aliases: [], site_id: null,
 rack_position: null, rack_face: 'front', secret: '', snmp_security_name: null,
 snmp_auth_protocol: null, snmp_auth_password: null, snmp_priv_protocol: null,
 snmp_priv_password: null,
};

type ApiCollectionEnvelope<T> = {
 items?: T[];
 data?: T[];
 results?: T[];
};

function extractCollection<T>(payload: unknown): T[] {
 if (Array.isArray(payload)) {
 return payload as T[];
 }

 if (payload && typeof payload === 'object') {
 const envelope = payload as ApiCollectionEnvelope<T>;
 return envelope.items || envelope.data || envelope.results || [];
 }

 return [];
}

// [2026-06-29] Kiro
// CHANGE : Hardened the trend calculation against cold-start baselines and sub-unit noise.
// REASON : The previous logic divided by the most recent single non-zero point, so a tiny historical
// sample (e.g. a sub-Mbps cold-start value while the live point was already hundreds of Mbps)
// produced nonsensical swings such as "+11004.1%". A short above-noise baseline average plus a
// [2026-08-18]
// CHANGE : Calculate hour-over-hour rate of change vs preceding sample rather than 24h average.
// REASON : Prevents wild swings (+300%) caused by comparing peak midday traffic against early morning trough.
// IMPACT : Observability KPI trend percentage clarity.
// REF : NAS-OBSERVABILITY-TREND-CALC
function calcTrendChange(values: number[], noiseFloor = 0.5): string {
  if (!Array.isArray(values) || values.length < 2) return '0.0';

  const current = values[values.length - 1] ?? 0;
  const previous = values[values.length - 2] ?? 0;

  if (Math.abs(current - previous) < 0.05) return '0.0';
  if (previous <= noiseFloor && current <= noiseFloor) return '0.0';

  const denom = Math.max(previous, noiseFloor);
  const pct = ((current - previous) / denom) * 100;
  const clamped = Math.max(-100, Math.min(100, pct));
  return clamped.toFixed(1);
}

interface NasRealtimeInterface {
 name: string;
 index: number;
 status: string;
 speed_bps: number;
 traffic_in_bps: number;
 traffic_out_bps: number;
 packets_in?: number;
 packets_out?: number;
}

interface NasRealtimeUpdate extends NasResourceTelemetryUpdate {
 nas_id: string | number;
 is_online?: boolean;
 is_snmp_active?: boolean;
 status?: string;
 traffic_in_bps?: number;
 traffic_out_bps?: number;
 cpu_percent?: number;
 cpu_temperature?: number;
 active_sessions?: number;
 latency_ms?: number;
 uptime_seconds?: number;
 interfaces?: NasRealtimeInterface[];
 telemetry_channels?: NasRow['telemetry_channels'];
 timestamp?: string;
 channel?: string;
}

// [2026-05-31] Codex
// CHANGE : Centralized NAS real-time merge logic so websocket updates remain additive and preserve canonical backend state.
// REASON : Live payloads are partial and do not always carry telemetry_channels, so direct inline merges risk overwriting fresher backend-owned fields with incomplete data.
// IMPACT : NAS live inventory updates, modal state continuity, and backend/frontend contract stability.
// REF : docs/architecture/inter_service_contracts.md, backend/app/domains/observability/services/nats_telemetry_consumer.py
function mergeNasRealtimeUpdate(nas: NasRow, data: NasRealtimeUpdate, _eventType: string): NasRow {
  const statusFromPayload = typeof data.status === 'string' ? data.status.toLowerCase() : null;

  let nextIsOnline = nas.is_online;
  if (typeof data.is_online === 'boolean') {
    nextIsOnline = data.is_online;
  } else if (statusFromPayload) {
    if (statusFromPayload === 'online' || statusFromPayload === 'healthy' || statusFromPayload === 'degraded') {
      nextIsOnline = true;
    } else if (statusFromPayload === 'offline' || statusFromPayload === 'down') {
      nextIsOnline = false;
    }
  }

  const mergedTelemetryChannels = data.telemetry_channels
    ? {
        ...nas.telemetry_channels,
        ...data.telemetry_channels,
      }
    : nas.telemetry_channels;

  return {
    ...nas,
    is_online: nextIsOnline,
    is_snmp_active: typeof data.is_snmp_active === 'boolean' ? data.is_snmp_active : nas.is_snmp_active,
    traffic_in_bps: typeof data.traffic_in_bps === 'number' ? data.traffic_in_bps : nas.traffic_in_bps,
    traffic_out_bps: typeof data.traffic_out_bps === 'number' ? data.traffic_out_bps : nas.traffic_out_bps,
    cpu_percent: typeof data.cpu_percent === 'number' ? data.cpu_percent : nas.cpu_percent,
    cpu_temperature: typeof data.cpu_temperature === 'number' ? data.cpu_temperature : nas.cpu_temperature,
    ...mergeNasResourceTelemetry(nas, data),
    active_sessions: typeof data.active_sessions === 'number' ? data.active_sessions : nas.active_sessions,
    latency_ms: typeof data.latency_ms === 'number' && data.latency_ms > 0 ? data.latency_ms : nas.latency_ms,
    interfaces: Array.isArray(data.interfaces) ? data.interfaces : nas.interfaces,
    uptime_seconds: typeof data.uptime_seconds === 'number' ? data.uptime_seconds : nas.uptime_seconds,
    uptime_human: typeof data.uptime_seconds === 'number' ? null : nas.uptime_human,
    telemetry_channels: mergedTelemetryChannels,
    last_seen: data.timestamp || nas.last_seen,
  };
}

// [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Map the registry filter group onto /nas/page server-side params.
// REASON  : Registry filters (site/flags/capability/role) must constrain the
//           keyset query itself so totals and pages cover the whole inventory.
// IMPACT  : fetchNas and loadMoreNas request shape (additive params).
// REF     : NAS-PAGE-SERVER-FILTERS-2026-08-21
function buildRegistryParams(registry: NasInventoryFilters['registry']) {
 return {
 ...(registry.siteId !== null ? { site_id: registry.siteId } : {}),
 ...(registry.enabled !== 'any' ? { is_enabled: registry.enabled === 'yes' } : {}),
 ...(registry.monitored !== 'any' ? { is_monitored: registry.monitored === 'yes' } : {}),
 ...(registry.capability ? { capability: registry.capability } : {}),
 ...(registry.deviceRole ? { device_role: registry.deviceRole } : {}),
 };
}

export default function NasPage() {
 const router = useRouter();
 const searchParams = useSearchParams();

 const [nasList, setNasList] = useState<NasRow[]>([]);
 const [telemetrySummary, setTelemetrySummary] = useState<NasTelemetrySummary | null>(null);
 const [sites, setSites] = useState<Site[]>([]);
 const [racks, setRacks] = useState<Rack[]>([]);
 const [rooms, setRooms] = useState<Room[]>([]);
 const [loading, setLoading] = useState(true);
 const [isRefreshing, setIsRefreshing] = useState(false);
 const [isExporting, setIsExporting] = useState(false);
 const exportInFlight = useRef(false);
 const [isModalOpen, setIsModalOpen] = useState(false);
 const [isImportModalOpen, setIsImportModalOpen] = useState(false);
 const [editingNas, setEditingNas] = useState<NasRow | null>(null);
 const [isSubmitting, setIsSubmitting] = useState(false);
 const [selectedNas, setSelectedNas] = useState<NasRow[]>([]);
 // [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE : Widen nasCursor to number | string | null for opaque composite cursors.
 // REASON : /nas/page emits an opaque token for non-ID sorts; the cursor is an
 // opaque pass-through value and must not be assumed numeric.
 // IMPACT : NAS inventory load-more pagination state.
 // REF : NAS-PAGE-COMPOSITE-CURSOR-2026-08-21
 const [nasCursor, setNasCursor] = useState<number | string | null>(null);
 const [nasHasMore, setNasHasMore] = useState(false);
 const [nasTotal, setNasTotal] = useState<number | null>(null);
 const [isLoadingMore, setIsLoadingMore] = useState(false);
 const [deepLinkedNas, setDeepLinkedNas] = useState<NasRow | null>(null);
 // [2026-05-18] engineer@sistem.id
 // CHANGE : Replaced activeNas useState with derived useMemo from URL query parameter, and replaced telemetryTrend useState with baseTelemetryTrend to use derived memo.
 // REASON : Resolve react-hooks/set-state-in-effect ESLint warnings, completely eliminating cascading renders and synchronizing state declaratively.
 // IMPACT : page.tsx, telemetryTrend, activeNas modal synchronization
 // REF : none
 const detailId = searchParams.get('detail');
 const listActiveNas = useMemo(() => {
 if (!detailId || nasList.length === 0) return null;
 const byId = nasList.find(n => n.id.toString() === detailId);
 if (byId) return byId;
 const lowerQuery = detailId.toLowerCase();
 return nasList.find(n => n.nasname.toLowerCase() === lowerQuery || (n.shortname && n.shortname.toLowerCase() === lowerQuery)) || null;
 }, [detailId, nasList]);

 // [2026-08-20] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Fetch a detail record when a deep-linked NAS is outside the current cursor page.
 // REASON  : Cursor pagination cannot guarantee that ?detail={id} is present in the first page.
 // IMPACT  : NAS detail deep links, bookmarks, and direct route redirects.
 // REF     : NAS-CURSOR-INVENTORY-2026-08-20
 useEffect(() => {
 const nasId = Number(detailId);
 if (!detailId || listActiveNas || !Number.isInteger(nasId) || nasId < 1) return;
 let cancelled = false;
 void apiFetch<NasRow>(`/radius/nas/${encodeURIComponent(detailId)}`)
 .then((nas) => {
 if (!cancelled) setDeepLinkedNas(nas);
 })
 .catch(() => { });
 return () => {
 cancelled = true;
 };
 }, [detailId, listActiveNas]);

 const activeNas = useMemo(() => {
 if (!detailId) return null;
 if (listActiveNas) return listActiveNas;
 if (!deepLinkedNas) return null;
 const normalized = detailId.toLowerCase();
 return deepLinkedNas.id.toString() === detailId
 || deepLinkedNas.nasname.toLowerCase() === normalized
 || deepLinkedNas.shortname?.toLowerCase() === normalized
 ? deepLinkedNas
 : null;
 }, [deepLinkedNas, detailId, listActiveNas]);

 const [statsState, setStatsState] = useState(() => ({ failedAuth: 0 }));
 // [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE : Replaced per-row SLA useQueries with one bulk SLA request.
 // REASON : One request per NAS delayed table stabilization and does not scale beyond a small lab inventory.
 // IMPACT : /radius/nas table loading, Outage/SLA accuracy, backend request pressure.
 // REF : NAS-SLA-BULK-2026-07-06
 const [nasSlaMap, setNasSlaMap] = useState<Map<number, NasSlaResponse>>(() => new Map());

 const [isApiHealthy, setIsApiHealthy] = useState(true);
 const [lastSyncTime, setLastSyncTime] = useState<string>('Never');
 const [inventoryFilters, setInventoryFilters] = useState<NasInventoryFilters>(() =>
 normalizeNasInventoryFilters(readStoredJson(FILTER_STORAGE_KEY, DEFAULT_NAS_INVENTORY_FILTERS)),
 );
 const deferredQuery = useDeferredValue(inventoryFilters.query);
 const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Start trend charts empty instead of a fabricated flat zero day.
 // REASON  : A synthetic 24-point zero baseline rendered before real samples existed.
 // IMPACT  : NAS observability sparklines initial state.
 // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
 const [baseTelemetryTrend, setBaseTelemetryTrend] = useState({
 traffic: [] as number[],
 sessions: [] as number[],
 });
 const [refreshCadence, setRefreshCadence] = useState<'30' | '45' | '60'>('30');
 const nasAbortRef = useRef<AbortController | null>(null);
 const nasRequestGenerationRef = useRef(0);
 const lastAppliedUrlQueryRef = useRef<string | null>(null);
 const lastRealtimeUpdateAtRef = useRef(new Map<string, number>());

 const { showSuccess, showError } = useToast();
 const { confirmDelete } = useConfirmAction();

 const fetchNasSla = useCallback(async (list: NasRow[], options?: { merge?: boolean; accept?: () => boolean }) => {
 const merge = options?.merge ?? false;
 const shouldAccept = options?.accept ?? (() => true);
 const ids = list.map((nas) => nas.id).filter((id): id is number => typeof id === 'number');
 if (ids.length === 0) {
 if (!merge && shouldAccept()) setNasSlaMap(new Map());
 return;
 }

 try {
 const responses = await getNasSlaBulk(ids);
 if (!shouldAccept()) return;
 const next = new Map<number, NasSlaResponse>();
 responses.forEach((sla) => next.set(sla.nas_id, sla));
 setNasSlaMap((previous) => merge ? new Map([...previous, ...next]) : next);
 } catch {
 if (!merge && shouldAccept()) setNasSlaMap(new Map());
 }
 }, []);

 // URL-sync handlers for NasDetailModal — open sets ?detail={id}, close clears it
 const handleOpenNasDetail = useCallback((nas: NasRow) => {
 router.push(`/radius/nas?detail=${nas.id}`);
 }, [router]);

 const handleCloseNasDetail = useCallback(() => {
 router.push('/radius/nas');
 }, [router]);

 useEffect(() => {
 writeStoredJson(FILTER_STORAGE_KEY, normalizeNasInventoryFilters(inventoryFilters));
 }, [inventoryFilters]);

 // [2026-07-15] [engineer@sistem.id]
 // CHANGE : Added URL query param synchronization for global search filters.
 // REASON : Enables deep-linking into specific search results from external notification/dashboards.
 // IMPACT : Search filter state consistency.
 // REF : NAS-SEARCH-SYNC
 const urlSearchQuery = searchParams.get('search') || searchParams.get('query');
 useEffect(() => {
   if (urlSearchQuery === null || lastAppliedUrlQueryRef.current === urlSearchQuery) return;
   lastAppliedUrlQueryRef.current = urlSearchQuery;
   setInventoryFilters(prev => prev.query === urlSearchQuery ? prev : { ...prev, query: urlSearchQuery });
 }, [urlSearchQuery]);

 const fetchInfrastructure = useCallback(async () => {
 try {
 const [sitesData, racksData, roomsData] = await Promise.all([
 apiFetch<unknown>('/topology/sites', {}).catch(() => []),
 apiFetch<unknown>('/topology/racks', {}).catch(() => []),
 apiFetch<unknown>('/topology/rooms', {}).catch(() => [])
 ]);
 setSites(extractCollection<Site>(sitesData));
 setRacks(extractCollection<Rack>(racksData));
 setRooms(extractCollection<Room>(roomsData));
 } catch { }
 }, []);

 const fetchNas = useCallback(async (options?: { silent?: boolean; query?: string; reconcile?: boolean }) => {
 // [DATE: 2026-08-25] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Add a non-destructive background reconciliation mode for connected-but-silent WebSockets.
 // REASON  : A transport can remain OPEN without authorized/fresh NAS events; the prior !isConnected gate froze CPU, memory, storage, traffic, and sessions indefinitely.
 // IMPACT  : NAS inventory refresh cadence, cursor-page preservation, and WebSocket/API race handling.
 // REF     : NAS-FRONTEND-SILENT-WEBSOCKET-2026-08-25
 const reconcile = options?.reconcile ?? false;
 if (reconcile && nasAbortRef.current) return;
 // Abort any in-flight request and invalidate all continuation callbacks.
 nasAbortRef.current?.abort();
  const ac = new AbortController();
  const requestGeneration = ++nasRequestGenerationRef.current;
  // A full refresh or search supersedes any in-flight cursor append.
  setIsLoadingMore(false);
  const requestStartedAt = Date.now();
 const isCurrentRequest = () => !ac.signal.aborted && nasRequestGenerationRef.current === requestGeneration;
 nasAbortRef.current = ac;
 const silent = options?.silent ?? false;
 if (!silent) setLoading(true);
 else if (!reconcile) setIsRefreshing(true);

 try {
 // [2026-08-20] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Fetch the bounded cursor-based NAS inventory page alongside live telemetry summary.
 // REASON  : Replace the legacy limit=1000 request with the deployed keyset pagination contract.
 // IMPACT  : fetchNas, table records rendering, search query, cursor state, and telemetry dashboard cards.
 // REF     : NAS-CURSOR-INVENTORY-2026-08-20
 const summaryPromise = getNasTelemetrySummary().catch(() => null);
 // [2026-08-21] Registry filters are enforced server-side (NAS-PAGE-SERVER-FILTERS).
 const registryParams = buildRegistryParams(inventoryFilters.registry);
 const inventoryPage = await fetchNasInventory({
 limit: 100,
 query: options?.query?.trim() || undefined,
 ...registryParams,
 }, { signal: ac.signal });
 if (!isCurrentRequest()) return;
 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Normalize telemetry numerics at the inventory fetch boundary.
 // REASON  : Redis-backed strings crossed into state and broke numeric consumers (e.g. "00300" KPI).
 // IMPACT  : NAS initial inventory load; all downstream table/KPI/realtime consumers receive numbers or null.
 // REF     : NAS-ACTIVE-SESSIONS-NUMERIC-BOUNDARY-2026-08-22
 const list: NasRow[] = inventoryPage.items.map(normalizeNasTelemetryNumbers);
 if (reconcile) {
  const freshById = new Map(list.map((nas) => [nas.id.toString(), nas]));
  setNasList((previous) => previous.map((nas) => {
   const key = nas.id.toString();
   if ((lastRealtimeUpdateAtRef.current.get(key) ?? 0) > requestStartedAt) return nas;
   return freshById.get(key) ?? nas;
  }));
 } else {
  setNasCursor(inventoryPage.meta.next_cursor);
  setNasHasMore(inventoryPage.meta.has_more);
  setNasTotal(inventoryPage.meta.total);
  setNasList(list);
  void fetchNasSla(list, { accept: isCurrentRequest });
 }

 // [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE : Release table loading immediately after registry data arrives.
 // REASON : Summary/SLA are secondary overlays; they must not block operator access to the NAS table.
 // IMPACT : /radius/nas perceived table loading and refresh responsiveness.
 // REF : NAS-TABLE-LOADING-STABILITY-2026-07-06
 setLoading(false);
 setIsRefreshing(false);

 const summary = await summaryPromise;
 if (!isCurrentRequest()) return;
 if (summary) {
 setTelemetrySummary(summary);
 if (typeof summary.failed_auth === 'number') {
   setStatsState(prev => ({ ...prev, failedAuth: summary.failed_auth }));
 }
 }
 
 setIsApiHealthy(true);
 const now = new Date();
 const timeStr = [now.getHours(), now.getMinutes(), now.getSeconds()]
 .map(n => n.toString().padStart(2, '0'))
 .join(':');
 setLastSyncTime(timeStr);

 // Fetch Auth Logs occasionally or on demand if summary did not provide failed_auth
 if (!summary || typeof summary.failed_auth !== 'number') {
   getAuthLogs({ limit: 100, start_date: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() })
     .then(res => {
       if (!isCurrentRequest()) return;
       const failedCount = (res.items || []).filter((entry) => !entry.is_success).length;
       setStatsState(prev => ({ ...prev, failedAuth: failedCount }));
     })
     .catch(() => { });
 }
 } catch {
 if (!isCurrentRequest()) return;
 showError('Failed to synchronize infrastructure registry.');
 setIsApiHealthy(false);
 } finally {
 if (isCurrentRequest()) {
 setLoading(false);
 setIsRefreshing(false);
 nasAbortRef.current = null;
 }
 }
 }, [fetchNasSla, showError, inventoryFilters.registry]);

 const loadMoreNas = useCallback(async () => {
  if (!nasHasMore || nasCursor === null || isLoadingMore || isRefreshing) return;
  const requestGeneration = nasRequestGenerationRef.current;
  const isCurrentRequest = () => nasRequestGenerationRef.current === requestGeneration;
  setIsLoadingMore(true);
 setIsRefreshing(true);
 try {
 const inventoryPage = await fetchNasInventory({
 cursor: nasCursor,
 limit: 100,
  query: deferredQuery.trim() || undefined,
  ...buildRegistryParams(inventoryFilters.registry),
  });
  if (!isCurrentRequest()) return;
  const nextItems: NasRow[] = inventoryPage.items.map(normalizeNasTelemetryNumbers);
 setNasList(previous => [...previous, ...nextItems]);
 setNasCursor(inventoryPage.meta.next_cursor);
 setNasHasMore(inventoryPage.meta.has_more);
 void fetchNasSla(nextItems, { merge: true });
  } catch {
  if (!isCurrentRequest()) return;
  showError('Failed to load the next NAS inventory page.');
  } finally {
  if (!isCurrentRequest()) return;
  setIsLoadingMore(false);
 setIsRefreshing(false);
 }
 }, [deferredQuery, fetchNasSla, inventoryFilters.registry, isLoadingMore, isRefreshing, nasCursor, nasHasMore, showError]);

 const fetchTrendData = useCallback(async () => {
 try {
 // Constrain search to the last 24 hours to ensure we query actual recent telemetry, not old seeded seeds
 const startDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
 const trends = await getNetworkUsageTrends({ 
 granularity: 'hour', 
 limit: 24,
 start_date: startDate
 });
 
 if (Array.isArray(trends) && trends.length > 0) {
        // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Store the raw hourly accounting series exactly as persisted.
        // REASON  : Ratio scaling against the live value, zero floors, and newest-point overwrites fabricated history.
        // IMPACT  : Network Traffic & Active Sessions sparklines truthfulness.
        // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
        setBaseTelemetryTrend(buildTelemetryTrendSeries(trends));
 } else {
 setBaseTelemetryTrend({ traffic: [], sessions: [] });
 }
 } catch { }
 }, []);

 // Initial fetch
 useEffect(() => {
 const init = async () => {
 await Promise.all([
 fetchInfrastructure(),
 fetchTrendData()
 ]);
 };
 void init();
 }, [fetchInfrastructure, fetchTrendData]);

 useEffect(() => {
 const timer = window.setTimeout(() => {
 void fetchNas({ query: deferredQuery });
 }, 300);
 return () => window.clearTimeout(timer);
 }, [deferredQuery, fetchNas]);

 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Abort and invalidate the active inventory request when the page unmounts.
 // REASON  : Late transport and enrichment callbacks otherwise attempted state writes after navigation.
 // IMPACT  : NAS page request lifecycle and navigation safety.
 // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
 useEffect(() => () => {
  nasRequestGenerationRef.current += 1;
  nasAbortRef.current?.abort();
 }, []);

 // [2026-05-25] Codex
 // CHANGE : Only accept latency updates from the ICMP-backed host.status_change event.
 // REASON : Generic metric streams can carry SNMP poll timings, which should not replace the user-facing RTT field.
 // IMPACT : NAS live list latency updates and detail modal refreshes.
 // REF : NAS-ICMP-LATENCY-SOURCE-OF-TRUTH
 // [REAL-TIME] WebSocket Integration
 // [2026-05-10] engineer@sistem.id
 // CHANGE : Added WebSocket listener for NAS live telemetry events
 // REASON : Eliminate 5s UI latency for status/traffic updates
 // [2026-06-29] Kiro
 // CHANGE : Simplified the WebSocket handler to only patch the canonical NasRow; the Active Sessions
 // KPI is now derived from nasList (single source of truth).
 // REASON : Because the KPI strip reads its aggregates from nasList via useMemo, the previous approach
 // of delta-patching telemetrySummary.sessions — with stale-ref reads and multi-room frame
 // de-duplication — is no longer needed. mergeNasRealtimeUpdate writes absolute row values, so
 // the same event delivered to both the 'monitoring' and 'dashboard' rooms is idempotent.
 // IMPACT : NAS live updates; Active Sessions KPI stays accurate and consistent with the table.
 // REF : NAS-SESSION-COUNT-GAP
 const watermarksRef = useRef(new NasChannelWatermarks());
 useWebSocket({
 rooms: ['monitoring', 'dashboard'],
 onEvent: useCallback((event: WSEvent) => startTransition(() => {
 if (event.type === 'host.status_change' || event.type === 'metric.update') {
 const data = event.data as unknown as NasRealtimeUpdate;
 // [2026-08-21] Drop frames older than the per-(nas, channel) watermark —
 // mirrors the backend fan-out guard (NAS-REALTIME-ORDERING-2026-08-21).
 const key = channelKeyOf(data.nas_id, data.channel ?? event.type);
 if (!watermarksRef.current.accept(key, parseEventTimestamp(data.timestamp))) {
 return;
 }
 const nasKey = data.nas_id?.toString();
 if (nasKey) lastRealtimeUpdateAtRef.current.set(nasKey, Date.now());
 setNasList(prev => prev.map(nas =>
 (nas.id === data.nas_id || nas.id.toString() === data.nas_id?.toString())
 ? mergeNasRealtimeUpdate(nas, data, event.type)
 : nas,
 ));
 setDeepLinkedNas((previous) => previous && nasKey === previous.id.toString()
 ? mergeNasRealtimeUpdate(previous, data, event.type)
 : previous);
 }
 }), [])
 });

 // [FALLBACK] Adaptive reconciliation remains active even when the WebSocket transport is open.
 useEffect(() => {
 const ms = parseInt(refreshCadence, 10) * 1000;
 const interval = setInterval(() => {
 if (document.visibilityState === 'visible') {
 void fetchNas({ silent: true, query: deferredQuery, reconcile: true });
 }
 }, ms);
 return () => clearInterval(interval);
 }, [deferredQuery, fetchNas, refreshCadence]);

 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Removed the dead live-snapshot memo and mirror ref.
 // REASON  : No consumer remained after the honest trend pass-through; the duplicate aggregation invited drift.
 // IMPACT  : NAS page render cost and single-source KPI aggregation.
 // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22

 // [2026-08-18]
 // CHANGE : Telemetry trends are strictly 24-hour hourly snapshots from DB; real-time live synchronization is handled cleanly in telemetryTrend useMemo without shifting the 24-hour timeline.
 // REASON : Pushing 30-second poller samples into a 24-hour array previously corrupted the 24h timeline and produced needle spikes.
 // IMPACT : Network Traffic & Active Sessions sparklines maintain smooth, continuous 24h diurnal curves.
 // REF : NAS-SPARKLINE-STABILITY-2026-08-18
 useEffect(() => {
   const trendInterval = setInterval(() => {
     if (document.visibilityState === 'visible') {
       void fetchTrendData();
     }
   }, 5 * 60 * 1000); // Refresh 24h trend from DB every 5 minutes
   return () => clearInterval(trendInterval);
 }, [fetchTrendData]);

 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Pass the persisted hourly accounting series through unchanged.
 // REASON  : Ratio scaling, zero floors, and live-tail overwrites fabricated graph history.
 // IMPACT  : NAS observability sparkline truthfulness.
 // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
 const telemetryTrend = useMemo(() => baseTelemetryTrend, [baseTelemetryTrend]);

 // [2026-05-17] engineer@sistem.id
 // CHANGE: Dynamically compute uptimeHuman from updated.uptime_seconds in real-time.
 // REASON: Keeps the human readable uptime ticking and responsive to live WebSocket telemetry changes.
 // IMPACT: frontend/src/app/radius/nas/page.tsx
 // REF: none
 const liveActiveNas = useMemo(() => {
 if (!activeNas) return null;
 const updated = nasList.find(n => n.id === activeNas.id);
 if (!updated) return activeNas;
 
 let uptimeHuman = updated.uptime_human;
 if (updated.uptime_seconds) {
 const secs = updated.uptime_seconds;
 const days = Math.floor(secs / 86400);
 const hours = Math.floor((secs % 86400) / 3600);
 const mins = Math.floor((secs % 3600) / 60);
 const remainderSecs = secs % 60;
 if (days > 0) {
 uptimeHuman = `${days}d ${hours}h`;
 } else if (hours > 0) {
 uptimeHuman = `${hours}h ${mins}m`;
 } else if (mins > 0) {
 uptimeHuman = `${mins}m ${remainderSecs}s`;
 } else {
 uptimeHuman = `${secs}s`;
 }
 }
 
 return { ...activeNas, ...updated, uptime_human: uptimeHuman || activeNas.uptime_human };
 }, [nasList, activeNas]);

 const siteNameById = useMemo(() => {
 const safeSites = Array.isArray(sites) ? sites : [];
 return new Map(safeSites.map((site) => [site.id, site.name]));
 }, [sites]);

 // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Include server-side registry constraints in the toolbar filter count.
 // REASON  : Active registry filters changed results without appearing in the badge or enabling the clear affordance.
 // IMPACT  : NAS inventory filter-state visibility and accessibility.
 // REF     : NAS-UI-POLISH-2026-09-20
 const activeFilterCount = useMemo(() => {
  const registry = inventoryFilters.registry;
  return [
 inventoryFilters.statuses.length > 0,
 inventoryFilters.vendors.length > 0,
 inventoryFilters.zones.length > 0,
 inventoryFilters.healthStates.length > 0,
 inventoryFilters.pollingStates.length > 0,
 inventoryFilters.authStates.length > 0,
 inventoryFilters.latencyBuckets.length > 0,
 inventoryFilters.trafficBuckets.length > 0,
  inventoryFilters.lastSeenBuckets.length > 0,
  registry.siteId !== null
   || registry.enabled !== 'any'
   || registry.monitored !== 'any'
   || registry.capability !== null
   || registry.deviceRole !== null,
  ].filter(Boolean).length;
 }, [
 inventoryFilters.statuses.length,
 inventoryFilters.vendors.length,
 inventoryFilters.zones.length,
 inventoryFilters.healthStates.length,
 inventoryFilters.pollingStates.length,
 inventoryFilters.authStates.length,
 inventoryFilters.latencyBuckets.length,
 inventoryFilters.trafficBuckets.length,
  inventoryFilters.lastSeenBuckets.length,
  inventoryFilters.registry,
 ]);

  const hasActiveFilters = activeFilterCount > 0 || inventoryFilters.query.trim().length > 0;

  const effectiveFilters = useMemo(() => ({
    ...inventoryFilters,
    query: deferredQuery,
  }), [inventoryFilters, deferredQuery]);

  const filteredNasList = useMemo(() => {
    const safeList = Array.isArray(nasList) ? nasList : [];
    return safeList.filter((nas) => {
      const siteName = nas.site_id ? siteNameById.get(nas.site_id) ?? null : null;
      return matchesNasInventoryFilters(nas, siteName, effectiveFilters);
    });
  }, [nasList, siteNameById, effectiveFilters]);

 const trafficChange = useMemo(() => calcTrendChange(telemetryTrend.traffic), [telemetryTrend.traffic]);
 const sessionsChange = useMemo(() => calcTrendChange(telemetryTrend.sessions), [telemetryTrend.sessions]);

 const stats = useMemo(() => {
 // [2026-06-29] Kiro
 // CHANGE : Derive the Active Sessions total from nasList (single source of truth) in BOTH the
 // summary and fallback paths, so the KPI always equals the sum the table shows.
 // REASON : The backend summary gates sessions by RADIUS channel freshness, which undercounts
 // long-lived sessions and disagreed with the per-row Sessions column.
 // IMPACT : Active Sessions KPI accuracy + table consistency; live updates flow through nasList.
 // REF : NAS-SESSION-COUNT-GAP
 const safeNasList = Array.isArray(nasList) ? nasList : [];

 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Coerce per-device session counts to finite non-negative integers before aggregation.
 // REASON  : Redis-backed inventory values can cross the JSON boundary as strings, causing addition to concatenate them.
 // IMPACT  : NAS Active Sessions KPI runtime-boundary safety; no API shape change.
 // REF     : NAS-ACTIVE-SESSIONS-NUMERIC-BOUNDARY-2026-08-22
 const liveSessions = safeNasList.reduce(
 (acc, n) => {
  if (!n.is_enabled) return acc;
  const activeSessions = Number(n.active_sessions);
  return acc + (Number.isFinite(activeSessions) && activeSessions > 0 ? Math.trunc(activeSessions) : 0);
 },
 0,
 );

 // [2026-05-18] engineer@sistem.id
 // CHANGE : Use backend-aggregated live telemetry summary when available, falling back to client-side reduce.
 // REASON : Optimize CPU consumption, eliminate client-side estimation latency, and ensure statistics reflect 100% of devices.
 // IMPACT : stats, metrics dashboard widgets
 // REF : none
 // [2026-06-01] Codex
 // CHANGE : Prefer explicit reachability buckets from the backend summary and mirror them in the client-side fallback.
 // REASON : The NAS KPI strip must stop treating unreachable, unknown, and degraded as the same operational state.
 // IMPACT : NAS summary card semantics and fallback accuracy when the summary endpoint is unavailable.
 // REF : docs/architecture/inter_service_contracts.md
 if (telemetrySummary) {
 const total = telemetrySummary.total ?? safeNasList.length;
 const reachable = telemetrySummary.reachable ?? telemetrySummary.online ?? 0;
 const unreachable = telemetrySummary.unreachable ?? telemetrySummary.offline ?? 0;
 const unknown = telemetrySummary.unknown ?? 0;
 const online = telemetrySummary.online ?? reachable;
 const trafficIn = telemetrySummary.traffic_in_bps ?? 0;
 const trafficOut = telemetrySummary.traffic_out_bps ?? 0;
 return {
 total,
 monitored: telemetrySummary.monitored ?? (reachable + unreachable + unknown),
 online,
 offline: telemetrySummary.offline ?? (unreachable + unknown),
 reachable,
 unreachable,
 unknown,
 degraded: telemetrySummary.degraded ?? 0,
 sessions: liveSessions,
 throughput: formatThroughput(trafficIn + trafficOut),
 failedAuth: statsState.failedAuth,
  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Represent fleet reachability as unavailable when no monitored denominator exists.
  // REASON  : A synthetic 100% value falsely communicated confirmed health for an empty telemetry sample.
  // IMPACT  : NAS fleet KPI truthfulness; backend telemetry values are otherwise unchanged.
  // REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
  availability: (telemetrySummary.monitored ?? (reachable + unreachable + unknown)) > 0
   ? telemetrySummary.current_reachability_pct ?? telemetrySummary.availability_pct ?? (reachable / (telemetrySummary.monitored ?? (reachable + unreachable + unknown))) * 100
   : null
 };
 }

 // Client-side fallback when telemetrySummary is unavailable.
 let onlineCount = 0;
 let reachableCount = 0;
 let unreachableCount = 0;
 let unknownCount = 0;
 let degradedCount = 0;
 let totalBps = 0;
 let monitoredCount = 0;

 for (const n of safeNasList) {
 const flowState = n.telemetry_channels?.flow?.state;

 if (n.is_monitored) {
 monitoredCount++;
 // [2026-06-29] Kiro
 // Derive reachability from the same canonical status the table and filters use
 // (deriveStandardStatus), so the KPI strip never contradicts the per-row Online/Offline
 // badge. The previous logic counted a device as online only when icmp.state === 'healthy'
 // and miscounted 'degraded' (reachable-but-slow) as unreachable, so devices that were
 // online via the persisted is_online flag — but missing a fresh ICMP channel state —
 // collapsed into "unknown" and produced a 0% reachability KPI next to an "Online" table.
 const status = deriveStandardStatus(n);
 if (status === 'offline') {
 unreachableCount++;
 } else if (status === 'unmanaged') {
 unknownCount++;
 } else {
 // operational / warning / critical → the device is reachable.
 onlineCount++;
 reachableCount++;
 if ((n.latency_ms || 0) > 100) degradedCount++;
 }
 }
 // [2026-07-07] CNIAP-FRONTEND-FLOW-STABILITY-2026-07-07
 // Only count healthy flow channel in live totals (stale data excluded)
 if (flowState === 'healthy') {
 totalBps += (n.traffic_in_bps || 0) + (n.traffic_out_bps || 0);
 }
 }

 return {
 total: safeNasList.length,
 monitored: monitoredCount,
 online: onlineCount,
 offline: unreachableCount + unknownCount,
 reachable: reachableCount,
 unreachable: unreachableCount,
 unknown: unknownCount,
 degraded: degradedCount,
 sessions: liveSessions,
 throughput: formatThroughput(totalBps),
 failedAuth: statsState.failedAuth,
  availability: monitoredCount > 0 ? (reachableCount / monitoredCount) * 100 : null
 };
 }, [nasList, telemetrySummary, statsState.failedAuth]);

 const handleSubmit = async (formData: NasCreate) => {
 setIsSubmitting(true);
 try {
 if (editingNas) {
 // [2026-06-29] Kiro
 // CHANGE : Strip masked/unchanged credentials from the PATCH body on edit.
 // REASON : NasRead returns secrets as the masked sentinel "********". Re-sending that
 // value on update overwrote the real RADIUS shared secret and SNMPv3 auth/priv
 // passwords with literal asterisks, because the backend only skips an EMPTY
 // secret, not the masked sentinel. Omitting unchanged credential fields lets the
 // backend's exclude_unset path preserve the stored values.
 // IMPACT : NAS edit no longer corrupts stored RADIUS/SNMPv3 credentials.
 // REF : backend/app/domains/radius/schemas/nas.py (NasRead masking), nas_service.update
 const body = sanitizeNasUpdateCredentials({ ...formData });
 await apiFetch(`/radius/nas/${editingNas.id}`, { method: 'PATCH', body: JSON.stringify(body) });
 showSuccess('Asset updated.');
 } else {
 await apiFetch('/radius/nas', { method: 'POST', body: JSON.stringify(formData) });
 showSuccess('New asset registered.');
 }
 setIsModalOpen(false);
 void fetchNas({ query: deferredQuery });
 } catch (_err) {
 throw _err;
 } finally {
 setIsSubmitting(false);
 }
 };

 const handleDelete = (n: NasRow) => {
 confirmDelete(n.shortname || n.nasname, async () => {
 try {
 await apiFetch(`/radius/nas/${n.id}`, { method: 'DELETE' });
 showSuccess('Asset removed.');
 void fetchNas({ query: deferredQuery });
 } catch { showError('Failed to remove asset.'); }
 });
 };

 const handleBulkAction = async (action: 'enable' | 'disable' | 'delete') => {
    if (action === 'delete') {
      confirmDelete(`${selectedNas.length} Assets`, async () => {
        try {
          const chunkSize = 10;
          for (let i = 0; i < selectedNas.length; i += chunkSize) {
            const chunk = selectedNas.slice(i, i + chunkSize);
            await Promise.all(chunk.map(n => apiFetch(`/radius/nas/${n.id}`, { method: 'DELETE' })));
          }
          showSuccess('Batch decommission complete.');
          setSelectedNas([]);
          void fetchNas({ query: deferredQuery });
        } catch { showError('Some operations failed.'); }
      });
      return;
    }

    setIsRefreshing(true);
    try {
      const chunkSize = 10;
      for (let i = 0; i < selectedNas.length; i += chunkSize) {
        const chunk = selectedNas.slice(i, i + chunkSize);
        await Promise.all(chunk.map(n => apiFetch(`/radius/nas/${n.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ is_enabled: action === 'enable' })
        })));
      }
      showSuccess(`Batch ${action} complete.`);
      setSelectedNas([]);
      void fetchNas({ query: deferredQuery });
    } catch { showError('Orchestration failed.'); } finally { setIsRefreshing(false); }
  };

  const handleExport = async () => {
    if (exportInFlight.current) return;
    exportInFlight.current = true;
    setIsExporting(true);
    try {
      await exportNasXlsx();
      showSuccess('Exported infrastructure registry.');
    } catch { showError('Failed to generate export.'); }
    finally { exportInFlight.current = false; setIsExporting(false); }
  };

  return (
    <div className="nas-workspace min-h-screen bg-surface-0 text-foreground-secondary font-sans selection:bg-surface-highlight selection:text-foreground flex flex-col gap-0">
      <NasControlHeader 
        onAddNas={() => { setEditingNas(null); setIsModalOpen(true); }}
        onBatchImport={() => setIsImportModalOpen(true)}
        onRefresh={() => fetchNas({ silent: true, query: deferredQuery })}
        onExport={handleExport}
        isApiHealthy={isApiHealthy}
        lastSyncTime={lastSyncTime}
        isRefreshing={isRefreshing}
        isExporting={isExporting}
        refreshCadence={refreshCadence}
        onRefreshCadenceChange={setRefreshCadence}
      />

      <NasFilterPanel 
        isOpen={isFilterPanelOpen}
        onClose={() => setIsFilterPanelOpen(false)}
        filters={inventoryFilters}
        onFiltersChange={setInventoryFilters}
        sites={sites}
        nasList={nasList}
      />

      <div role="region" aria-label="NAS inventory workspace" className="flex-1 overflow-y-auto custom-scrollbar relative bg-surface-0">
        <div className={cn("flex flex-col min-h-full transition-[padding]", selectedNas.length > 0 ? "pb-24" : "pb-0")}>
          
          <section className="bg-surface-0 border-b border-border">
            <NasObservabilityGrid 
              stats={stats} 
              telemetryTrend={telemetryTrend} 
              trafficChange={trafficChange}
              sessionsChange={sessionsChange}
            />
          </section>

          <div className="flex-1 flex flex-col">
            <div className="flex flex-col bg-surface-0">
              {/* [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
                  CHANGE  : Add registry hierarchy and bound the desktop search field to a readable width.
                  REASON  : A full-width anonymous search bar made the inventory controls visually flat and difficult to scan.
                  IMPACT  : NAS inventory toolbar presentation only.
                  REF     : NAS-UI-POLISH-VISIBLE-2026-09-20 */}
              <div className="flex flex-col gap-3 border-b border-border bg-surface-0 px-4 py-3 lg:flex-row lg:items-center">
                <div className="min-w-40 shrink-0">
                  <h2 className="text-sm font-semibold text-foreground">Device registry</h2>
                  <p className="mt-0.5 text-[10px] font-mono text-muted-foreground tabular-nums">
                    {filteredNasList.length} visible · {nasList.length} loaded
                  </p>
                </div>

                <div className="group relative w-full min-w-0 lg:max-w-2xl">
                   <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-foreground transition-colors" size={13} />
                  <input
                    id="nas-table-search"
                    type="search"
                    aria-label="Search NAS devices"
                    placeholder="Filter by IP, hostname, vendor, or site..."
                     className="h-9 w-full rounded-none border border-border bg-surface-1 pl-7 pr-3 text-[12px] text-foreground transition-colors placeholder:text-muted-foreground focus:border-border-strong focus:bg-surface-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:max-w-2xl"
                    value={inventoryFilters.query}
                    onChange={(e) => setInventoryFilters({ ...inventoryFilters, query: e.target.value })}
                  />
                </div>

                <div className="flex shrink-0 items-center gap-2 lg:ml-auto">
                   <Button
                     type="button"
                     onClick={() => setIsFilterPanelOpen((open) => !open)}
                     variant={isFilterPanelOpen ? 'secondary' : 'outline'}
                     size="sm"
                     className={cn(
                       "relative h-9 shrink-0 gap-1.5 px-3 text-[11px]",
                       isFilterPanelOpen ? "text-foreground" : "text-muted-foreground"
                     )}
                     title="Advanced filters"
                     aria-label={activeFilterCount > 0 ? `Filter, ${activeFilterCount} active` : 'Filter'}
                     aria-expanded={isFilterPanelOpen}
                  >
                    <FilterIcon size={13} />
                    <span>Filter</span>
                    {activeFilterCount > 0 && (
                       <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-none bg-action-primary text-[8px] font-bold text-action-primary-foreground leading-none">
                        {activeFilterCount}
                      </span>
                    )}
                   </Button>

                  {hasActiveFilters && (
                     <Button
                       type="button"
                       onClick={() => setInventoryFilters(DEFAULT_NAS_INVENTORY_FILTERS)}
                       variant="outline"
                       size="sm"
                       className="h-9 px-3 text-[11px] font-semibold text-muted-foreground"
                     >
                       Reset
                     </Button>
                  )}
                </div>
              </div>

              <NasBulkActions
                selectedCount={selectedNas.length}
                onAction={handleBulkAction}
                onClear={() => setSelectedNas([])}
                loading={isRefreshing}
              />
               <div className="border-t border-border overflow-x-auto">
                 <NasTable
                   data={filteredNasList}
                   loadedCount={nasList.length}
                   availableTotal={nasTotal}
                  sites={sites}
                  loading={loading}
                  onEdit={(n) => { setEditingNas(n); setIsModalOpen(true); }}
                  onDelete={handleDelete}
                  onAnalytics={handleOpenNasDetail}
                  selectedNas={selectedNas}
                  onSelectionChange={setSelectedNas}
                  hidePagination
                  onAddNas={() => { setEditingNas(null); setIsModalOpen(true); }}
                  onRefresh={() => fetchNas({ silent: true, query: deferredQuery })}
                  hasActiveFilters={hasActiveFilters}
                  onClearFilters={() => setInventoryFilters(DEFAULT_NAS_INVENTORY_FILTERS)}
                  nasSlaMap={nasSlaMap}
                />
              </div>
              <div
                role="status"
                aria-live="polite"
                className="flex min-h-12 items-center justify-center border-t border-border bg-surface-0 px-4 py-3"
              >
                {/* [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
                    CHANGE  : Keep cursor completion visible and announce loaded-window changes.
                    REASON  : Hiding the continuation area made terminal pages look as if pagination was absent.
                    IMPACT  : NAS inventory pagination clarity and assistive-technology feedback.
                    REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20 */}
                {nasHasMore ? (
                   <Button
                     type="button"
                     onClick={() => void loadMoreNas()}
                     disabled={isLoadingMore || isRefreshing}
                     variant="outline"
                     size="sm"
                     className="min-h-9 px-4 text-[11px] font-semibold"
                   >
                     {isLoadingMore ? "Loading..." : `Load more (${nasList.length}/${nasTotal ?? "—"})`}
                   </Button>
                ) : (
                  <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                    All {nasList.length} loaded device{nasList.length === 1 ? '' : 's'} are displayed
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <NasDetailModal 
        key={liveActiveNas?.id ?? 'nas-detail-empty'}
        nas={liveActiveNas} 
        nasList={nasList}
        onClose={handleCloseNasDetail} 
      />

      {isModalOpen && (
        <NasRegistrationModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleSubmit}
          initialData={editingNas || DEFAULT_NAS_CREATE}
          isEditing={!!editingNas}
          sites={sites}
          racks={racks}
          rooms={rooms}
          nasList={nasList}
          isSubmitting={isSubmitting}
        />
      )}

      <NasImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={() => void fetchNas({ query: deferredQuery })}
      />
    </div>
  );
}
