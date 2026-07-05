// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Tightened per-NAS SLA map typing and removed unsafe response unwrapping.
// REASON  : Frontend lint requires zero explicit any while preserving per-row SLA accuracy.
// IMPACT  : NasPage SLA query typing and NasTable prop contract.
// REF     : NAS-SLA-TYPE-SAFETY-2026-07-05

// [2026-05-17] engineer@sistem.id
// CHANGE  : Symmetrized margins of the metrics panel and cleaned up redundant borders.
// REASON  : Satisfy user request ("gap antara metric ke table iut sama besar nya dengan mteric ke header") to ensure balanced vertical spacing.
// IMPACT  : NAS operational view page layout.
// REF     : METRICS-MARGINS-SYMMETRY

// [2026-05-09] Antigravity
// CHANGE  : Overhauled NasPage with 'Operational Workspace' design philosophy
// REASON  : Implement high-density NOC interface inspired by WinBox, UniFi, and Splunk
// IMPACT  : NAS operational interface UX
// REF     : NOC-OPERATIONAL-REDSIGN

// [2026-05-18] engineer@sistem.id
// CHANGE  : Added URL query-param sync (?detail={id}) for NasDetailModal
// REASON  : Resolves deep-linking gap — NAS detail pages can now be bookmarked and shared via URL
//           without losing inventory list context. Follows Datadog/Grafana hybrid modal pattern.
// IMPACT  : NasPage URL state, NasDetailModal open/close handlers, browser Back/Forward history
// REF     : NAS-DETAIL-URL-SYNC

// [2026-05-18] engineer@sistem.id
// CHANGE  : Conditionally mounted NasRegistrationModal inside NasPage workspace based on isModalOpen boolean.
// REASON  : Eliminates initial double-render visual jitter / layout shaking (geter pas awal masuk) by ensuring states are clean and perfectly initialized from props on the very first mount.
// IMPACT  : NasPage layout, NAS registration modal instantiation lifecycle.
// REF     : NAS-MODAL-LIFE-CYCLE-JITTER

// [2026-05-25] engineer@sistem.id
// CHANGE  : Refined NAS workspace controls for enterprise NOC/Admin scanning and reduced repeated filter work.
// REASON  : Keep NAS inventory aligned with the enterprise sidebar philosophy: restrained visuals, clear controls, and faster route/workspace comprehension.
// IMPACT  : NAS page toolbar, filter count visibility, trend calculation placement, and client-side filtering performance.
// REF     : NAS-ENTERPRISE-WORKSPACE-2026-05-25

// [2026-05-25] Codex
// CHANGE  : Tightened the NAS toolbar into a more legible control strip with clearer counts and focus states.
// REASON  : Improve route-to-data scanning without adding extra chrome to the workspace.
// IMPACT  : NasPage search, filter, and registry count controls.
// REF     : NAS-PAGE-TOOLBAR-POLISH-2026-05-25

'use client';

import React, { useEffect, useState, useCallback, useMemo, startTransition } from 'react';
import { useQueries } from '@tanstack/react-query';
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
    type NasTelemetrySummary
} from '@/components/features/radius/nas-inventory.types';
import {
    deriveStandardStatus,
    formatThroughput,
    matchesNasInventoryFilters,
    normalizeNasInventoryFilters
} from '@/components/features/radius/nas/nas-inventory.utils';
import { NasFilterPanel } from '@/components/features/radius/nas/NasFilterPanel';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { useWebSocket, type WSEvent } from '@/hooks/useWebSocket';
import type { NasCreate, NasSlaResponse, Site } from '@/types';
// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized camelCase import of '@/services/radiusApi' to kebab-case '@/services/radius-api'.
// REASON  : Resolves compile failure due to standard filename casing in active repo.
// IMPACT  : NAS Inventory page compile stability.
// REF     : none
import { exportNasXlsx, getAuthLogs, getNetworkUsageTrends, getNasTelemetrySummary } from '@/services/radius-api';
import { getNasSla } from '@/services/nas-outage-api';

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
// CHANGE  : Hardened the trend calculation against cold-start baselines and sub-unit noise.
// REASON  : The previous logic divided by the most recent single non-zero point, so a tiny historical
//           sample (e.g. a sub-Mbps cold-start value while the live point was already hundreds of Mbps)
//           produced nonsensical swings such as "+11004.1%". A short above-noise baseline average plus a
//           clamp keeps the badge meaningful for NOC scanning.
// IMPACT  : Network Traffic and Active Sessions trend badges on the observability grid.
// REF     : NAS-TREND-STABILITY
function calcTrendChange(values: number[], noiseFloor = 0.1): string {
    if (values.length < 2) return '0.0';

    const current = values[values.length - 1];
    const normalizedCurrent = current < noiseFloor ? 0 : current;

    // Baseline = mean of the most recent meaningful (above-noise) historical points, excluding the
    // current sample. Averaging dampens sensitivity to a single tiny cold-start value.
    const history = values.slice(0, -1).filter((value) => value >= noiseFloor).slice(-3);
    if (history.length === 0) {
        return normalizedCurrent > 0 ? '100.0' : '0.0';
    }

    const baseline = history.reduce((acc, value) => acc + value, 0) / history.length;
    if (baseline < noiseFloor) {
        return normalizedCurrent > 0 ? '100.0' : '0.0';
    }

    const pct = ((normalizedCurrent - baseline) / baseline) * 100;
    // Clamp to a sane operational range so cold-start ramps never render as absurd percentages.
    const clamped = Math.max(-999, Math.min(999, pct));
    return clamped.toFixed(1);
}

function deriveFreshLiveTotals(nasList: NasRow[]): { trafficMbps: number; sessions: number } {
    let totalBps = 0;
    let totalSessions = 0;

    for (const nas of nasList) {
        const flowState = nas.telemetry_channels?.flow?.state;

        if (flowState === 'healthy' || flowState === 'stale') {
            totalBps += (nas.traffic_in_bps || 0) + (nas.traffic_out_bps || 0);
        }
        // [2026-06-29] Kiro: count sessions exactly like the table renders them (every enabled NAS),
        // not gated by RADIUS channel freshness — long-lived sessions with no recent accounting packet
        // are still active and must not be dropped from the KPI total.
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
}

// [2026-05-31] Codex
// CHANGE  : Centralized NAS real-time merge logic so websocket updates remain additive and preserve canonical backend state.
// REASON  : Live payloads are partial and do not always carry telemetry_channels, so direct inline merges risk overwriting fresher backend-owned fields with incomplete data.
// IMPACT  : NAS live inventory updates, modal state continuity, and backend/frontend contract stability.
// REF     : docs/architecture/inter_service_contracts.md, backend/app/domains/observability/services/nats_telemetry_consumer.py
function mergeNasRealtimeUpdate(nas: NasRow, data: NasRealtimeUpdate, eventType: string): NasRow {
    const statusFromPayload = typeof data.status === 'string' ? data.status.toLowerCase() : null;
    const hasExplicitStatus = statusFromPayload !== null || typeof data.is_online === 'boolean';
    const nextIsOnline = statusFromPayload
        ? statusFromPayload === 'online' || statusFromPayload === 'degraded'
        : typeof data.is_online === 'boolean'
            ? data.is_online
            : nas.is_online;

    const mergedTelemetryChannels = data.telemetry_channels
        ? {
            ...nas.telemetry_channels,
            ...data.telemetry_channels,
        }
        : nas.telemetry_channels;

    return {
        ...nas,
        is_online: hasExplicitStatus ? nextIsOnline : nas.is_online,
        traffic_in_bps: typeof data.traffic_in_bps === 'number' ? data.traffic_in_bps : nas.traffic_in_bps,
        traffic_out_bps: typeof data.traffic_out_bps === 'number' ? data.traffic_out_bps : nas.traffic_out_bps,
        cpu_percent: typeof data.cpu_percent === 'number' ? data.cpu_percent : nas.cpu_percent,
        memory_percent: typeof data.memory_percent === 'number' ? data.memory_percent : nas.memory_percent,
        active_sessions: typeof data.active_sessions === 'number' ? data.active_sessions : nas.active_sessions,
        latency_ms: eventType === 'host.status_change' && typeof data.latency_ms === 'number' ? data.latency_ms : nas.latency_ms,
        interfaces: Array.isArray(data.interfaces) ? data.interfaces : nas.interfaces,
        uptime_seconds: typeof data.uptime_seconds === 'number' ? data.uptime_seconds : nas.uptime_seconds,
        uptime_human: typeof data.uptime_seconds === 'number' ? null : nas.uptime_human,
        telemetry_channels: mergedTelemetryChannels,
        last_seen: data.timestamp || nas.last_seen,
    };
}

export default function NasPage() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const [nasList, setNasList] = useState<NasRow[]>([]);
    const [telemetrySummary, setTelemetrySummary] = useState<NasTelemetrySummary | null>(null);
    const [sites, setSites] = useState<Site[]>([]);
    const [racks, setRacks] = useState<unknown[]>([]);
    const [rooms, setRooms] = useState<unknown[]>([]);
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [editingNas, setEditingNas] = useState<NasRow | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selectedNas, setSelectedNas] = useState<NasRow[]>([]);
    // [2026-05-18] engineer@sistem.id
    // CHANGE  : Replaced activeNas useState with derived useMemo from URL query parameter, and replaced telemetryTrend useState with baseTelemetryTrend to use derived memo.
    // REASON  : Resolve react-hooks/set-state-in-effect ESLint warnings, completely eliminating cascading renders and synchronizing state declaratively.
    // IMPACT  : page.tsx, telemetryTrend, activeNas modal synchronization
    // REF     : none
    const detailId = searchParams.get('detail');
    const activeNas = useMemo(() => {
        if (!detailId || nasList.length === 0) return null;
        const byId = nasList.find(n => n.id.toString() === detailId);
        if (byId) return byId;
        const lowerQuery = detailId.toLowerCase();
        return nasList.find(n => n.nasname.toLowerCase() === lowerQuery || (n.shortname && n.shortname.toLowerCase() === lowerQuery)) || null;
    }, [detailId, nasList]);

    const [statsState, setStatsState] = useState(() => ({ failedAuth: 0 }));
    // [2026-07-04] OpenCode
    // CHANGE  : Fetch per-NAS SLA for each monitored device instead of using aggregate summary.
    // REASON  : The aggregate SLA summary applies the same uptime percentage to every row.
    //           Per-NAS SLA provides individual device uptime for accurate per-row rendering.
    // IMPACT  : NasPage, NasTable per-row SLA badge accuracy.
    // REF     : NAS-PER-ROW-SLA-FIX
    const nasSlaQueries = useQueries({
        queries: (nasList ?? []).map((nas) => ({
            queryKey: ['nas-sla', nas.id] as const,
            queryFn: () => getNasSla(nas.id),
            staleTime: 30_000,
            retry: 1,
        })),
    });

    const nasSlaMap = useMemo(() => {
        const map = new Map<number, NasSlaResponse>();
        nasSlaQueries.forEach((q, i) => {
            if (q.data && nasList?.[i]) {
                map.set(nasList[i].id, q.data);
            }
        });
        return map;
    }, [nasSlaQueries, nasList]);

    const [isApiHealthy, setIsApiHealthy] = useState(true);
    const [lastSyncTime, setLastSyncTime] = useState<string>('Never');
    const [inventoryFilters, setInventoryFilters] = useState<NasInventoryFilters>(() =>
        normalizeNasInventoryFilters(readStoredJson(FILTER_STORAGE_KEY, DEFAULT_NAS_INVENTORY_FILTERS)),
    );
    const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
    const [baseTelemetryTrend, setBaseTelemetryTrend] = useState({
        traffic: Array(24).fill(0),
        sessions: Array(24).fill(0),
    });
    const [refreshCadence, setRefreshCadence] = useState<'30' | '45' | '60'>('30');

    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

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

    const fetchInfrastructure = useCallback(async () => {
        try {
            const [sitesData, racksData, roomsData] = await Promise.all([
                apiFetch<unknown>('/topology/sites', {}).catch(() => []),
                apiFetch<unknown>('/topology/racks', {}).catch(() => []),
                apiFetch<unknown>('/topology/rooms', {}).catch(() => [])
            ]);
            setSites(extractCollection<Site>(sitesData));
            setRacks(extractCollection<unknown>(racksData));
            setRooms(extractCollection<unknown>(roomsData));
        } catch { }
    }, []);

    const fetchNas = useCallback(async (options?: { silent?: boolean }) => {
        const silent = options?.silent ?? false;
        if (!silent) setLoading(true);
        else setIsRefreshing(true);

        try {
            // [2026-05-18] engineer@sistem.id
            // CHANGE  : Fetch both NAS list (increasing default limit to 1000) and live telemetry summary concurrently.
            // REASON  : Prevent data truncation (backend limit 100) and offload summary aggregates to high-performance Redis Pipeline.
            // IMPACT  : fetchNas, table records rendering, telemetry dashboard cards
            // REF     : none
            const [nasData, summary] = await Promise.all([
                apiFetch<unknown>('/radius/nas?limit=1000', {}),
                getNasTelemetrySummary().catch(() => null)
            ]);
            const list = extractCollection<NasRow>(nasData);
            setNasList(list);
            if (summary) {
                setTelemetrySummary(summary);
            }
            
            setIsApiHealthy(true);
            const now = new Date();
            const timeStr = [now.getHours(), now.getMinutes(), now.getSeconds()]
                .map(n => n.toString().padStart(2, '0'))
                .join(':');
            setLastSyncTime(timeStr);

            // Fetch Auth Logs occasionally or on demand
            getAuthLogs({ limit: 100, start_date: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() })
                .then(res => {
                    const failedCount = (res.items || []).filter((entry) => !entry.is_success).length;
                    setStatsState(prev => ({ ...prev, failedAuth: failedCount }));
                })
                .catch(() => { });
        } catch {
            showError('Failed to synchronize infrastructure registry.');
            setIsApiHealthy(false);
        } finally {
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [showError]);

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
                // [2026-05-18] engineer@sistem.id
                // CHANGE  : Reverse trends list to restore correct chronological order (oldest to newest), convert bytes to Mbps, and expand timeline to a 24-hour cycle.
                // REASON  : Aligning with standard NOC dashboard cycles where a full 24-hour window (1 day) is required to see peak and off-peak patterns.
                // IMPACT  : page.tsx, telemetryTrend, calcChange, NasObservabilityGrid
                // REF     : none
                const sortedTrends = [...trends].reverse();
                const rawTraffic = sortedTrends.map(t => {
                    const downloadMb = t.download_mbps || ((t.download || 0) * 8) / 3600000000;
                    const uploadMb = t.upload_mbps || ((t.upload || 0) * 8) / 3600000000;
                    return downloadMb + uploadMb;
                });
                const rawSessions = sortedTrends.map(t => t.sessions || 0);
                
                // Pad with leading zeroes to ensure we always have exactly 24 data points representing a full consistent 24h timeline
                const paddedTraffic = [...Array(Math.max(0, 24 - rawTraffic.length)).fill(0), ...rawTraffic].slice(-24);
                const paddedSessions = [...Array(Math.max(0, 24 - rawSessions.length)).fill(0), ...rawSessions].slice(-24);
                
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
                fetchNas(),
                fetchTrendData()
            ]);
        };
        void init();
    }, [fetchInfrastructure, fetchNas, fetchTrendData]);

    // [2026-05-25] Codex
    // CHANGE  : Only accept latency updates from the ICMP-backed host.status_change event.
    // REASON  : Generic metric streams can carry SNMP poll timings, which should not replace the user-facing RTT field.
    // IMPACT  : NAS live list latency updates and detail modal refreshes.
    // REF     : NAS-ICMP-LATENCY-SOURCE-OF-TRUTH
    // [REAL-TIME] WebSocket Integration
    // [2026-05-10] engineer@sistem.id
    // CHANGE  : Added WebSocket listener for NAS live telemetry events
    // REASON  : Eliminate 5s UI latency for status/traffic updates
    // [2026-06-29] Kiro
    // CHANGE  : Simplified the WebSocket handler to only patch the canonical NasRow; the Active Sessions
    //           KPI is now derived from nasList (single source of truth).
    // REASON  : Because the KPI strip reads its aggregates from nasList via useMemo, the previous approach
    //           of delta-patching telemetrySummary.sessions — with stale-ref reads and multi-room frame
    //           de-duplication — is no longer needed. mergeNasRealtimeUpdate writes absolute row values, so
    //           the same event delivered to both the 'monitoring' and 'dashboard' rooms is idempotent.
    // IMPACT  : NAS live updates; Active Sessions KPI stays accurate and consistent with the table.
    // REF     : NAS-SESSION-COUNT-GAP
    const { isConnected } = useWebSocket({
        rooms: ['monitoring', 'dashboard'],
        onEvent: useCallback((event: WSEvent) => startTransition(() => {
            if (event.type === 'host.status_change' || event.type === 'metric.update') {
                const data = event.data as unknown as NasRealtimeUpdate;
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
                void fetchNas({ silent: true });
            }
        }, ms);
        return () => clearInterval(interval);
    }, [fetchNas, refreshCadence, isConnected]);

    // [STABLE TREND] 1h Interval to push new data points
    useEffect(() => {
        const interval = setInterval(() => {
            setBaseTelemetryTrend(prev => ({
                traffic: [...prev.traffic, prev.traffic[prev.traffic.length - 1] || 0].slice(-24),
                sessions: [...prev.sessions, prev.sessions[prev.sessions.length - 1] || 0].slice(-24)
            }));
        }, 60 * 60 * 1000); 
        return () => clearInterval(interval);
    }, []);

    // [2026-05-18] engineer@sistem.id
    // CHANGE  : Added periodic polling interval for fetchTrendData to pull fresh trend statistics from DB.
    // REASON  : Prevents telemetry trends from becoming stale when the browser tab is left open for extended periods.
    // IMPACT  : page.tsx, telemetryTrend, NasObservabilityGrid
    // REF     : none
    useEffect(() => {
        const trendInterval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                void fetchTrendData();
            }
        }, 5 * 60 * 1000); // Poll every 5 minutes
        return () => clearInterval(trendInterval);
    }, [fetchTrendData]);

    // [2026-06-01] Codex
    // CHANGE  : Reset stale sparkline tails by synchronizing the latest point with the current fresh summary value.
    // REASON  : Appending raw live values let old spikes survive at the edge even when the headline KPI was already zero or no-sample.
    // IMPACT  : NAS traffic/session cards, sparkline honesty, and current-versus-history coherence.
    // REF     : docs/architecture/inter_service_contracts.md
    const telemetryTrend = useMemo(() => {
        const fallbackTotals = deriveFreshLiveTotals(nasList);
        const currentTrafficMbps = telemetrySummary
            ? ((telemetrySummary.traffic_in_bps ?? 0) + (telemetrySummary.traffic_out_bps ?? 0)) / 1_000_000
            : fallbackTotals.trafficMbps;
        const currentSessions = fallbackTotals.sessions;

        const traffic = [...baseTelemetryTrend.traffic];
        const sessions = [...baseTelemetryTrend.sessions];

        if (traffic.length === 0) {
            traffic.push(currentTrafficMbps);
        } else {
            traffic[traffic.length - 1] = currentTrafficMbps;
        }

        if (sessions.length === 0) {
            sessions.push(currentSessions);
        } else {
            sessions[sessions.length - 1] = currentSessions;
        }

        return {
            traffic: traffic.slice(-24),
            sessions: sessions.slice(-24),
        };
    }, [baseTelemetryTrend, nasList, telemetrySummary]);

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
        return new Map(sites.map((site) => [site.id, site.name]));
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

    const filteredNasList = useMemo(() => {
        return nasList.filter((nas) => {
            const siteName = nas.site_id ? siteNameById.get(nas.site_id) ?? null : null;
            return matchesNasInventoryFilters(nas, siteName, inventoryFilters);
        });
    }, [nasList, siteNameById, inventoryFilters]);

    const trafficChange = useMemo(() => calcTrendChange(telemetryTrend.traffic), [telemetryTrend.traffic]);
    const sessionsChange = useMemo(() => calcTrendChange(telemetryTrend.sessions), [telemetryTrend.sessions]);

    const stats = useMemo(() => {
        // [2026-06-29] Kiro
        // CHANGE  : Derive the Active Sessions total from nasList (single source of truth) in BOTH the
        //           summary and fallback paths, so the KPI always equals the sum the table shows.
        // REASON  : The backend summary gates sessions by RADIUS channel freshness, which undercounts
        //           long-lived sessions and disagreed with the per-row Sessions column.
        // IMPACT  : Active Sessions KPI accuracy + table consistency; live updates flow through nasList.
        // REF     : NAS-SESSION-COUNT-GAP
        const liveSessions = nasList.reduce(
            (acc, n) => acc + (n.is_enabled ? (n.active_sessions || 0) : 0),
            0,
        );

        // [2026-05-18] engineer@sistem.id
        // CHANGE  : Use backend-aggregated live telemetry summary when available, falling back to client-side reduce.
        // REASON  : Optimize CPU consumption, eliminate client-side estimation latency, and ensure statistics reflect 100% of devices.
        // IMPACT  : stats, metrics dashboard widgets
        // REF     : none
        // [2026-06-01] Codex
        // CHANGE  : Prefer explicit reachability buckets from the backend summary and mirror them in the client-side fallback.
        // REASON  : The NAS KPI strip must stop treating unreachable, unknown, and degraded as the same operational state.
        // IMPACT  : NAS summary card semantics and fallback accuracy when the summary endpoint is unavailable.
        // REF     : docs/architecture/inter_service_contracts.md
        if (telemetrySummary) {
            const total = telemetrySummary.total ?? nasList.length;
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

        for (const n of nasList) {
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
            if (flowState === 'healthy' || flowState === 'stale') {
                totalBps += (n.traffic_in_bps || 0) + (n.traffic_out_bps || 0);
            }
        }

        return {
            total: nasList.length,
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
                // CHANGE  : Strip masked/unchanged credentials from the PATCH body on edit.
                // REASON  : NasRead returns secrets as the masked sentinel "********". Re-sending that
                //           value on update overwrote the real RADIUS shared secret and SNMPv3 auth/priv
                //           passwords with literal asterisks, because the backend only skips an EMPTY
                //           secret, not the masked sentinel. Omitting unchanged credential fields lets the
                //           backend's exclude_unset path preserve the stored values.
                // IMPACT  : NAS edit no longer corrupts stored RADIUS/SNMPv3 credentials.
                // REF     : backend/app/domains/radius/schemas/nas.py (NasRead masking), nas_service.update
                const MASKED_SECRET = '********';
                const body: Record<string, unknown> = { ...formData };
                for (const key of ['secret', 'snmp_auth_password', 'snmp_priv_password']) {
                    const value = body[key];
                    if (value === undefined || value === null || value === '' || value === MASKED_SECRET) {
                        delete body[key];
                    }
                }
                await apiFetch(`/radius/nas/${editingNas.id}`, { method: 'PATCH', body: JSON.stringify(body) });
                showSuccess('Asset updated.');
            } else {
                await apiFetch('/radius/nas', { method: 'POST', body: JSON.stringify(formData) });
                showSuccess('New asset registered.');
            }
            setIsModalOpen(false);
            void fetchNas();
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
                void fetchNas();
            } catch { showError('Failed to remove asset.'); }
        });
    };

    const handleBulkAction = async (action: 'enable' | 'disable' | 'delete') => {
        if (action === 'delete') {
            confirmDelete(`${selectedNas.length} Assets`, async () => {
                try {
                    await Promise.all(selectedNas.map(n => apiFetch(`/radius/nas/${n.id}`, { method: 'DELETE' })));
                    showSuccess('Batch decommission complete.');
                    setSelectedNas([]);
                    void fetchNas();
                } catch { showError('Some operations failed.'); }
            });
            return;
        }

        setIsRefreshing(true);
        try {
            await Promise.all(selectedNas.map(n => apiFetch(`/radius/nas/${n.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ is_enabled: action === 'enable' })
            })));
            showSuccess(`Batch ${action} complete.`);
            setSelectedNas([]);
            void fetchNas();
        } catch { showError('Orchestration failed.'); } finally { setIsRefreshing(false); }
    };

    const handleExport = async () => {
        try {
            await exportNasXlsx();
            showSuccess('Exported infrastructure registry.');
        } catch { showError('Failed to generate export.'); }
    };

    return (
        <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col gap-2">
            {/* [2026-05-18] engineer@sistem.id
                CHANGE  : Removed search/filter props from NasControlHeader — header is now identity + utility only.
                REASON  : Search/filter moved to table toolbar for contextual proximity.
                IMPACT  : NasControlHeader props, NasPage layout.
                REF     : NAS-SEARCH-CONTEXTUAL-PLACEMENT */}
            <NasControlHeader 
                onAddNas={() => { setEditingNas(null); setIsModalOpen(true); }}
                onBatchImport={() => setIsImportModalOpen(true)}
                onRefresh={() => fetchNas({ silent: true })}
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
                    
                    {/* 1. Observability Grid (Minimalist Stats) */}
                    <section className="bg-zinc-950 border-b border-zinc-800/50">
                        <NasObservabilityGrid 
                            stats={stats} 
                            telemetryTrend={telemetryTrend} 
                            trafficChange={trafficChange}
                            sessionsChange={sessionsChange}
                        />
                    </section>

                    {/* 2. Main Workspace */}
                    <div className="flex-1 flex flex-col">
                        <div className="flex flex-col bg-zinc-950">
                            {/* [2026-05-18] engineer@sistem.id
                                CHANGE  : Added table toolbar with search + filter above NasTable.
                                REASON  : Contextual placement — search/filter should be adjacent to the data they affect (proximity principle).
                                IMPACT  : NAS inventory UX, mobile responsiveness.
                                REF     : NAS-SEARCH-CONTEXTUAL-PLACEMENT */}
                            {/* [2026-05-18] engineer@sistem.id
                                CHANGE  : Toolbar visibility improved — bg-zinc-950, stronger border, higher contrast input/filter.
                                REASON  : Toolbar was invisible against bg-[#111113] background. User reported search area not visible.
                                IMPACT  : NAS table toolbar aesthetics and usability.
                                REF     : NAS-TOOLBAR-VISIBILITY */}
                            <div className="flex flex-col gap-3 border-b border-zinc-800 bg-zinc-950/95 px-3 py-2.5 backdrop-blur-sm sm:flex-row sm:items-center">
                                <div className="hidden w-44 shrink-0 flex-col lg:flex">
                                    <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-zinc-500">Registry controls</span>
                                    <span className="text-[10px] text-zinc-600 tabular-nums">{filteredNasList.length}/{nasList.length} devices visible</span>
                                </div>

                                <div className="relative flex-1 min-w-0 group">
                                    <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 group-focus-within:text-zinc-300 transition-colors" size={13} />
                                    <input
                                        id="nas-table-search"
                                        type="search"
                                        placeholder="Search IP, identity, vendor, or site"
                                        className="h-9 w-full rounded border border-zinc-800 bg-zinc-900 pl-7 pr-3 text-[12px] text-zinc-200 transition-colors placeholder:text-zinc-600 focus:border-zinc-600 focus:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
                                        value={inventoryFilters.query}
                                        onChange={(e) => setInventoryFilters({ ...inventoryFilters, query: e.target.value })}
                                    />
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => setIsFilterPanelOpen((open) => !open)}
                                        className={cn(
                                            "relative flex h-9 shrink-0 items-center gap-1.5 rounded border px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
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
                                            <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-emerald-500 text-[8px] font-bold text-zinc-950 leading-none">
                                                {activeFilterCount}
                                            </span>
                                        )}
                                    </button>

                                    {hasActiveFilters && (
                                        <button
                                            type="button"
                                            onClick={() => setInventoryFilters(DEFAULT_NAS_INVENTORY_FILTERS)}
                                            className="h-9 rounded border border-zinc-800 bg-zinc-950 px-3 text-[11px] font-semibold text-zinc-500 transition-colors hover:border-zinc-700 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
                                        >
                                            Reset
                                        </button>
                                    )}

                                    <span className="hidden whitespace-nowrap text-[10px] font-bold tabular-nums text-zinc-500 sm:inline">
                                        {filteredNasList.length} device{filteredNasList.length !== 1 ? 's' : ''}
                                    </span>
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
                                    hidePagination={true}
                                    onAddNas={() => { setEditingNas(null); setIsModalOpen(true); }}
                                    onRefresh={() => fetchNas({ silent: true })}
                                    hasActiveFilters={hasActiveFilters}
                                    onClearFilters={() => setInventoryFilters(DEFAULT_NAS_INVENTORY_FILTERS)}
                                    nasSlaMap={nasSlaMap}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Administrative Command Overlays */}
            <NasDetailModal 
                key={liveActiveNas?.id ?? 'nas-detail-empty'}
                nas={liveActiveNas} 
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
                        // [2026-05-17] engineer@sistem.id
                        // CHANGE  : Satisfied required SNMP v3 fields on NasCreate fallback object.
                        // REASON  : Prevents TypeScript compilation errors for the NAS inventory registration modal.
                        // IMPACT  : NAS Inventory page compile stability.
                        // REF     : none
                        snmp_security_name: null,
                        snmp_auth_protocol: null,
                        snmp_auth_password: null,
                        snmp_priv_protocol: null,
                        snmp_priv_password: null
                    } as NasCreate}
                    isEditing={!!editingNas}
                    sites={sites}
                    racks={racks as never[]}
                    rooms={rooms as never[]}
                    isSubmitting={isSubmitting}
                />
            )}

            <NasImportModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                onSuccess={fetchNas}
            />
        </div>
    );
}
