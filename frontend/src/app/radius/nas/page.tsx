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
import { Filter as FilterIcon, Search as SearchIcon } from '@carbon/icons-react';
import { useRouter, useSearchParams } from '@/lib/next-compat';
import { apiFetch } from '@/lib/api-client';
import { readStoredJson, writeStoredJson } from '@/lib/storage';
import { cn } from '@/lib/utils';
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
 deriveLiveTrafficMbps,
 deriveStandardStatus,
 formatThroughput,
 matchesNasInventoryFilters,
 normalizeNasInventoryFilters,
 sanitizeNasUpdateCredentials
} from '@/components/features/radius/nas/nas-inventory.utils';
import { NasFilterPanel } from '@/components/features/radius/nas/NasFilterPanel';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { useWebSocket, type WSEvent } from '@/hooks/useWebSocket';
// [2026-08-21] Client-side per-channel monotonic reconciliation (P4-2).
// REF: NAS-REALTIME-ORDERING-2026-08-21
import { NasChannelWatermarks, channelKeyOf, parseEventTimestamp } from '@/components/features/radius/nas/nas-realtime';
import type { NasCreate, NasSlaResponse, Site } from '@/types';
// [2026-05-17] engineer@sistem.id
// CHANGE : Standardized camelCase import of '@/services/radiusApi' to kebab-case '@/services/radius-api'.
// REASON : Resolves compile failure due to standard filename casing in active repo.
// IMPACT : NAS Inventory page compile stability.
// REF : none
import { exportNasXlsx, fetchNasInventory, getAuthLogs, getNetworkUsageTrends, getNasTelemetrySummary } from '@/services/radius-api';
import { getNasSlaBulk } from '@/services/nas-outage-api';

const FILTER_STORAGE_KEY = 'nas-inventory-filters-v3';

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

function deriveFreshLiveTotals(nasList: NasRow[]): { trafficMbps: number; sessions: number } {
  let totalBps = 0;
  let totalSessions = 0;

  const safeList = Array.isArray(nasList) ? nasList : [];
  for (const nas of safeList) {
    if (nas.is_enabled || nas.is_online) {
      totalBps += (nas.traffic_in_bps || 0) + (nas.traffic_out_bps || 0);
    }
    if (nas.is_enabled) {
      totalSessions += nas.active_sessions || 0;
    }
  }

  return {
    trafficMbps: totalBps / 1_000_000,
    sessions: totalSessions,
  };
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

interface NasRealtimeUpdate {
 nas_id: string | number;
 is_online?: boolean;
 status?: string;
 traffic_in_bps?: number;
 traffic_out_bps?: number;
 cpu_percent?: number;
 memory_percent?: number;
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
    traffic_in_bps: typeof data.traffic_in_bps === 'number' ? data.traffic_in_bps : nas.traffic_in_bps,
    traffic_out_bps: typeof data.traffic_out_bps === 'number' ? data.traffic_out_bps : nas.traffic_out_bps,
    cpu_percent: typeof data.cpu_percent === 'number' ? data.cpu_percent : nas.cpu_percent,
    memory_percent: typeof data.memory_percent === 'number' ? data.memory_percent : nas.memory_percent,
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
 const [baseTelemetryTrend, setBaseTelemetryTrend] = useState({
 traffic: Array(24).fill(0),
 sessions: Array(24).fill(0),
 });
 const [refreshCadence, setRefreshCadence] = useState<'30' | '45' | '60'>('30');

 const { showSuccess, showError } = useToast();
 const { confirmDelete } = useConfirmAction();

 const fetchNasSla = useCallback(async (list: NasRow[], options?: { merge?: boolean }) => {
 const merge = options?.merge ?? false;
 const ids = list.map((nas) => nas.id).filter((id): id is number => typeof id === 'number');
 if (ids.length === 0) {
 if (!merge) setNasSlaMap(new Map());
 return;
 }

 try {
 const responses = await getNasSlaBulk(ids);
 const next = new Map<number, NasSlaResponse>();
 responses.forEach((sla) => next.set(sla.nas_id, sla));
 setNasSlaMap((previous) => merge ? new Map([...previous, ...next]) : next);
 } catch {
 if (!merge) setNasSlaMap(new Map());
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
 useEffect(() => {
   const q = searchParams.get('search') || searchParams.get('query');
   if (q !== null && q !== undefined && q !== inventoryFilters.query) {
     // eslint-disable-next-line react-hooks/set-state-in-effect
     setInventoryFilters(prev => ({ ...prev, query: q }));
   }
 }, [searchParams, inventoryFilters.query]);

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

 const fetchNas = useCallback(async (options?: { silent?: boolean; query?: string }) => {
 // Abort any in-flight request to prevent race conditions.
 nasAbortRef.current?.abort();
 const ac = new AbortController();
 nasAbortRef.current = ac;
 const silent = options?.silent ?? false;
 if (!silent) setLoading(true);
 else setIsRefreshing(true);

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
 });
 const list: NasRow[] = inventoryPage.items;
 setNasCursor(inventoryPage.meta.next_cursor);
 setNasHasMore(inventoryPage.meta.has_more);
 setNasTotal(inventoryPage.meta.total);
 setNasList(list);
 void fetchNasSla(list);

 // [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE : Release table loading immediately after registry data arrives.
 // REASON : Summary/SLA are secondary overlays; they must not block operator access to the NAS table.
 // IMPACT : /radius/nas perceived table loading and refresh responsiveness.
 // REF : NAS-TABLE-LOADING-STABILITY-2026-07-06
 setLoading(false);
 setIsRefreshing(false);

 const summary = await summaryPromise;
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
       const failedCount = (res.items || []).filter((entry) => !entry.is_success).length;
       setStatsState(prev => ({ ...prev, failedAuth: failedCount }));
     })
     .catch(() => { });
 }
 } catch {
 if (ac.signal.aborted) return; // Superseded by a newer fetch
 showError('Failed to synchronize infrastructure registry.');
 setIsApiHealthy(false);
 } finally {
 if (!ac.signal.aborted) {
 setLoading(false);
 setIsRefreshing(false);
 }
 }
 }, [fetchNasSla, showError, inventoryFilters.registry]);

 const loadMoreNas = useCallback(async () => {
 if (!nasHasMore || nasCursor === null || isLoadingMore || isRefreshing) return;
 setIsLoadingMore(true);
 setIsRefreshing(true);
 try {
 const inventoryPage = await fetchNasInventory({
 cursor: nasCursor,
 limit: 100,
 query: deferredQuery.trim() || undefined,
 ...buildRegistryParams(inventoryFilters.registry),
 });
 const nextItems: NasRow[] = inventoryPage.items;
 setNasList(previous => [...previous, ...nextItems]);
 setNasCursor(inventoryPage.meta.next_cursor);
 setNasHasMore(inventoryPage.meta.has_more);
 void fetchNasSla(nextItems, { merge: true });
 } catch {
 showError('Failed to load the next NAS inventory page.');
 } finally {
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
 
 if (trends && trends.length > 0) {
        // [2026-08-18]
        // CHANGE : Harmonize historical accounting traffic sparkline curve with live instantaneous throughput domain.
        // REASON : Hourly accounting bytes previously created a 70x unit mismatch against live poller Mbps, causing a flat-zero line and vertical spike.
        // IMPACT : Network Traffic KPI sparkline visual consistency and continuous diurnal trend.
        // REF : NAS-OBSERVABILITY-SPARKLINE-SCALE
        const sortedTrends = [...trends].reverse();
        const rawSessions = sortedTrends.map(t => t.sessions || 0);

        const rawTraffic = sortedTrends.map(t => {
          if (typeof t.download_mbps === 'number' || typeof t.upload_mbps === 'number') {
            return (t.download_mbps || 0) + (t.upload_mbps || 0);
          }
          const vol = (t.download || 0) + (t.upload || 0);
          return (vol * 8) / 3_600_000_000;
        });
        
        // Backfill with the earliest known active sample rather than zero to eliminate artificial flat floors
        const firstTraffic = rawTraffic[0] || 0;
        const firstSessions = rawSessions[0] || 0;

        const paddedTraffic = rawTraffic.length >= 24
          ? rawTraffic.slice(-24)
          : [...Array(24 - rawTraffic.length).fill(firstTraffic), ...rawTraffic];

        const paddedSessions = rawSessions.length >= 24
          ? rawSessions.slice(-24)
          : [...Array(24 - rawSessions.length).fill(firstSessions), ...rawSessions];
        
        setBaseTelemetryTrend({
          traffic: paddedTraffic,
          sessions: paddedSessions,
        });
 } else {
 // Reset to clean zeroes if no recent telemetry exists in the 24h window
 setBaseTelemetryTrend({
 traffic: Array(24).fill(0),
 sessions: Array(24).fill(0),
 });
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
 // // =========================================================...
 // AbortController prevents stale fetch results from overwriting
 // fresh ones when deferredQuery changes rapidly.
 const nasAbortRef = useRef<AbortController | null>(null);
 const watermarksRef = useRef(new NasChannelWatermarks());
 const { isConnected } = useWebSocket({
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
 setNasList(prev => prev.map(nas =>
 (nas.id === data.nas_id || nas.id.toString() === data.nas_id?.toString())
 ? mergeNasRealtimeUpdate(nas, data, event.type)
 : nas,
 ));
 }
 }), [])
 });

 // [FALLBACK] Adaptive Polling Cadence (Scalable from Live Stream to 60s intervals)
 useEffect(() => {
 const ms = parseInt(refreshCadence, 10) * 1000;
 const interval = setInterval(() => {
 if (document.visibilityState === 'visible' && !isConnected) {
 void fetchNas({ silent: true, query: deferredQuery });
 }
 }, ms);
 return () => clearInterval(interval);
 }, [deferredQuery, fetchNas, refreshCadence, isConnected]);

 const liveTelemetrySnapshot = useMemo(() => {
 const fallbackTotals = deriveFreshLiveTotals(nasList);
 return {
 trafficMbps: deriveLiveTrafficMbps(nasList, telemetrySummary, isConnected),
 sessions: fallbackTotals.sessions,
 };
 }, [nasList, telemetrySummary, isConnected]);

 const liveTelemetrySnapshotRef = useRef(liveTelemetrySnapshot);

 useEffect(() => {
 liveTelemetrySnapshotRef.current = liveTelemetrySnapshot;
 }, [liveTelemetrySnapshot]);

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

 // [2026-08-18]
 // CHANGE : Dynamically scale the 24-hour historical traffic curve to match the live throughput domain.
 // REASON : Prevents unit scale mismatch between historical hourly averages and instantaneous live Mbps poller.
 // IMPACT : Network Traffic sparkline visual continuity and scale coherence.
 // REF : NAS-OBSERVABILITY-SPARKLINE-SCALE
 const telemetryTrend = useMemo(() => {
    const fallbackTotals = deriveFreshLiveTotals(nasList);
    const currentTrafficMbps = deriveLiveTrafficMbps(nasList, telemetrySummary, isConnected);
    const currentSessions = fallbackTotals.sessions;

    const baseTraffic = baseTelemetryTrend.traffic;
    const maxBase = Math.max(...baseTraffic, 0);

    let traffic: number[];
    if (currentTrafficMbps > 0 && maxBase > 0) {
      traffic = baseTraffic.map((v) => {
        const ratio = v / maxBase;
        return Math.max(0.05 * currentTrafficMbps, ratio * currentTrafficMbps);
      });
    } else {
      traffic = [...baseTraffic];
    }

    if (traffic.length === 0) {
      traffic.push(currentTrafficMbps);
    } else {
      traffic[traffic.length - 1] = currentTrafficMbps;
    }

    const sessions = [...baseTelemetryTrend.sessions];
    if (sessions.length === 0) {
      sessions.push(currentSessions);
    } else {
      sessions[sessions.length - 1] = currentSessions;
    }

    return {
      traffic: traffic.slice(-24),
      sessions: sessions.slice(-24),
    };
  }, [baseTelemetryTrend, nasList, telemetrySummary, isConnected]);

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

 const activeFilterCount = useMemo(() => {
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
 const liveSessions = safeNasList.reduce(
 (acc, n) => acc + (n.is_enabled ? (n.active_sessions || 0) : 0),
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
 availability: telemetrySummary.current_reachability_pct ?? telemetrySummary.availability_pct ?? ((telemetrySummary.monitored ?? (reachable + unreachable + unknown)) > 0 ? (reachable / (telemetrySummary.monitored ?? (reachable + unreachable + unknown))) * 100 : 100)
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
 availability: monitoredCount > 0 ? (reachableCount / monitoredCount) * 100 : 100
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
    try {
      await exportNasXlsx();
      showSuccess('Exported infrastructure registry.');
    } catch { showError('Failed to generate export.'); }
  };

  return (
    <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-sky-500/25 selection:text-sky-200 flex flex-col gap-0">
      <NasControlHeader 
        onAddNas={() => { setEditingNas(null); setIsModalOpen(true); }}
        onBatchImport={() => setIsImportModalOpen(true)}
        onRefresh={() => fetchNas({ silent: true, query: deferredQuery })}
        onExport={handleExport}
        isApiHealthy={isApiHealthy}
        lastSyncTime={lastSyncTime}
        isRefreshing={isRefreshing}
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

      <main className="flex-1 overflow-y-auto custom-scrollbar relative bg-zinc-950">
        <div className="flex flex-col min-h-full">
          
          <section className="bg-zinc-950 border-b border-zinc-800/50">
            <NasObservabilityGrid 
              stats={stats} 
              telemetryTrend={telemetryTrend} 
              trafficChange={trafficChange}
              sessionsChange={sessionsChange}
            />
          </section>

          <div className="flex-1 flex flex-col">
            <div className="flex flex-col bg-zinc-950">
              <div className="flex flex-col gap-3 border-b border-zinc-800 bg-zinc-950 px-3 py-2.5 sm:flex-row sm:items-center">
                <div className="hidden shrink-0 items-center lg:flex">
                  <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                    <span className="text-zinc-100 font-bold">{filteredNasList.length}</span> / {nasList.length} devices
                  </span>
                </div>

                <div className="relative flex-1 min-w-0 group">
                  <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 group-focus-within:text-sky-400 transition-colors" size={13} />
                  <input
                    id="nas-table-search"
                    type="search"
                    placeholder="Filter by IP, hostname, vendor, or site..."
                    className="h-9 w-full rounded border border-zinc-800 bg-zinc-900 pl-7 pr-3 text-[12px] text-zinc-200 transition-colors placeholder:text-zinc-500 focus:border-sky-500/70 focus:bg-zinc-900 focus:outline-none focus-visible:ring-1 focus-visible:ring-sky-500/30"
                    value={inventoryFilters.query}
                    onChange={(e) => setInventoryFilters({ ...inventoryFilters, query: e.target.value })}
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsFilterPanelOpen((open) => !open)}
                    className={cn(
                      "relative flex h-9 shrink-0 items-center gap-1.5 rounded border px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40",
                      isFilterPanelOpen
                        ? "bg-zinc-800 border-zinc-600 text-zinc-100"
                        : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
                    )}
                    title="Advanced filters"
                    aria-expanded={isFilterPanelOpen}
                  >
                    <FilterIcon size={13} />
                    <span>Filter</span>
                    {activeFilterCount > 0 && (
                      <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-sky-500 text-[8px] font-bold text-zinc-950 leading-none">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => setInventoryFilters(DEFAULT_NAS_INVENTORY_FILTERS)}
                      className="h-9 rounded border border-zinc-800 bg-zinc-950 px-3 text-[11px] font-semibold text-zinc-500 transition-colors hover:border-zinc-700 hover:text-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              <NasBulkActions
                selectedCount={selectedNas.length}
                onAction={handleBulkAction}
                onClear={() => setSelectedNas([])}
                loading={isRefreshing}
              />
              <div className="border-t border-zinc-800/30 overflow-x-auto">
                <NasTable
                  data={filteredNasList}
                  sites={sites}
                  loading={loading}
                  onEdit={(n) => { setEditingNas(n); setIsModalOpen(true); }}
                  onDelete={handleDelete}
                  onAnalytics={handleOpenNasDetail}
                  selectedNas={selectedNas}
                  onSelectionChange={setSelectedNas}
                  hidePagination={false}
                  onAddNas={() => { setEditingNas(null); setIsModalOpen(true); }}
                  onRefresh={() => fetchNas({ silent: true, query: deferredQuery })}
                  hasActiveFilters={hasActiveFilters}
                  onClearFilters={() => setInventoryFilters(DEFAULT_NAS_INVENTORY_FILTERS)}
                  nasSlaMap={nasSlaMap}
                />
              </div>
              {nasHasMore && (
                <div className="flex justify-center border-t border-zinc-800/30 bg-zinc-950 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void loadMoreNas()}
                    disabled={isLoadingMore || isRefreshing}
                    className="min-h-9 rounded border border-zinc-700 px-4 text-[11px] font-semibold text-zinc-300 hover:bg-zinc-900 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
                  >
                    {isLoadingMore ? "Loading..." : `Load more (${nasList.length}/${nasTotal ?? "—"})`}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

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
          initialData={editingNas || {
            nasname: '',
            shortname: '',
            type: 'mikrotik',
            ports: 1812,
            server: null,
            community: 'public',
            snmp_version: 'v2c',
            snmp_port: 161,
            zabbix_host_id: null,
            rack_id: null,
            room_id: null,
            is_monitored: true,
            is_enabled: true,
            description: '',
            comment: '',
            tags: [],
            extra_data: {},
            aliases: [],
            site_id: null,
            rack_position: null,
            rack_face: 'front',
            secret: '',
            snmp_security_name: null,
            snmp_auth_protocol: null,
            snmp_auth_password: null,
            snmp_priv_protocol: null,
            snmp_priv_password: null
          } as NasCreate}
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
