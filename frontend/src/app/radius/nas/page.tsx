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

'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api-client';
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
    type NasRow
} from '@/components/features/radius/nas-inventory.types';
import {
    deriveStandardStatus,
    matchQuery,
    formatThroughput
} from '@/components/features/radius/nas/nas-inventory.utils';
import { NasFilterPanel } from '@/components/features/radius/nas/NasFilterPanel';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { useWebSocket, type WSEvent } from '@/hooks/useWebSocket';
import type { NasCreate, Site } from '@/types';
// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized camelCase import of '@/services/radiusApi' to kebab-case '@/services/radius-api'.
// REASON  : Resolves compile failure due to standard filename casing in active repo.
// IMPACT  : NAS Inventory page compile stability.
// REF     : none
import { exportNasXlsx, getAuthLogs, getNetworkUsageTrends } from '@/services/radius-api';

const FILTER_STORAGE_KEY = 'nas-inventory-filters-v3';

function readStoredJson<T>(key: string, fallback: T): T {
    if (typeof window === 'undefined') return fallback;
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) as T : fallback;
    } catch {
        return fallback;
    }
}

function writeStoredJson(key: string, value: unknown) {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch { }
}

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

export default function NasPage() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const [nasList, setNasList] = useState<NasRow[]>([]);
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
    const [activeNas, setActiveNas] = useState<NasRow | null>(null);
    const [statsState, setStatsState] = useState(() => ({ failedAuth: 0 }));
    const [isApiHealthy, setIsApiHealthy] = useState(true);
    const [lastSyncTime, setLastSyncTime] = useState<string>('Never');
    const [inventoryFilters, setInventoryFilters] = useState<NasInventoryFilters>(() => readStoredJson(FILTER_STORAGE_KEY, DEFAULT_NAS_INVENTORY_FILTERS));
    const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
    const [telemetryTrend, setTelemetryTrend] = useState({
        traffic: Array(15).fill(0),
        sessions: Array(15).fill(0),
    });
    const [refreshCadence, setRefreshCadence] = useState<'30' | '45' | '60'>('30');

    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

    // [2026-05-18] engineer@sistem.id
    // CHANGE  : URL-sync handlers for NasDetailModal — open sets ?detail={id}, close clears it
    // REASON  : Enables deep-linking, bookmarking, and browser Back/Forward for NAS detail views
    // IMPACT  : NasDetailModal open/close UX, browser history stack
    // REF     : NAS-DETAIL-URL-SYNC
    const handleOpenNasDetail = useCallback((nas: NasRow) => {
        setActiveNas(nas);
        router.push(`/radius/nas?detail=${nas.id}`, { scroll: false });
    }, [router]);

    const handleCloseNasDetail = useCallback(() => {
        setActiveNas(null);
        router.push('/radius/nas', { scroll: false });
    }, [router]);

    // Restore modal state from URL on mount or when nasList is populated
    useEffect(() => {
        const detailId = searchParams.get('detail');
        if (!detailId || nasList.length === 0) return;
        const target = nasList.find(n => n.id.toString() === detailId);
        if (target && (!activeNas || activeNas.id.toString() !== detailId)) {
            setActiveNas(target);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams, nasList]);

    useEffect(() => { writeStoredJson(FILTER_STORAGE_KEY, inventoryFilters); }, [inventoryFilters]);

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
            const nasData = await apiFetch<unknown>('/radius/nas', {});
            const list = extractCollection<NasRow>(nasData);
            setNasList(list);
            
            setIsApiHealthy(true);
            const now = new Date();
            const timeStr = [now.getHours(), now.getMinutes(), now.getSeconds()]
                .map(n => n.toString().padStart(2, '0'))
                .join(':');
            setLastSyncTime(timeStr);

            // Fetch Auth Logs occasionally or on demand
            getAuthLogs({ limit: 100, start_date: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() })
                .then(res => {
                    const failedCount = (res.items || []).filter((entry) => entry.reply.toLowerCase() !== 'accept').length;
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
            // Constrain search to the last 15 hours to ensure we query actual recent telemetry, not old seeded seeds
            const startDate = new Date(Date.now() - 15 * 60 * 60 * 1000).toISOString();
            const trends = await getNetworkUsageTrends({ 
                granularity: 'hour', 
                limit: 15,
                start_date: startDate
            });
            
            if (trends && trends.length > 0) {
                const rawTraffic = trends.map(t => (t.download_mbps || 0) + (t.upload_mbps || 0));
                const rawSessions = trends.map(t => t.sessions || 0);
                
                // Pad with leading zeroes to ensure we always have exactly 15 data points representing a full consistent 15h timeline
                const paddedTraffic = [...Array(Math.max(0, 15 - rawTraffic.length)).fill(0), ...rawTraffic].slice(-15);
                const paddedSessions = [...Array(Math.max(0, 15 - rawSessions.length)).fill(0), ...rawSessions].slice(-15);
                
                setTelemetryTrend({
                    traffic: paddedTraffic,
                    sessions: paddedSessions,
                });
            } else {
                // Reset to clean zeroes if no recent telemetry exists in the 15h window
                setTelemetryTrend({
                    traffic: Array(15).fill(0),
                    sessions: Array(15).fill(0),
                });
            }
        } catch { }
    }, []);

    const updateLiveTrend = useCallback(() => {
        setTelemetryTrend(prev => {
            const totalBps = nasList.reduce((acc, n) => acc + (n.traffic_in_bps || 0) + (n.traffic_out_bps || 0), 0);
            const totalSessions = nasList.reduce((acc, n) => acc + (n.active_sessions || 0), 0);
            
            const traffic = [...prev.traffic];
            const sessions = [...prev.sessions];
            
            // Update the LAST point with current live data
            if (traffic.length > 0) traffic[traffic.length - 1] = totalBps / 1000000;
            if (sessions.length > 0) sessions[sessions.length - 1] = totalSessions;
            
            return { traffic, sessions };
        });
    }, [nasList]);

    // Sync live data into the last trend point whenever nasList changes (covers initial fetch immediately)
    useEffect(() => {
        if (nasList.length > 0) {
            updateLiveTrend();
        }
    }, [nasList, updateLiveTrend]);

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

    // [REAL-TIME] WebSocket Integration
    // [2026-05-10] engineer@sistem.id
    // CHANGE  : Added WebSocket listener for NasStatusChange events
    // REASON  : Eliminate 5s UI latency for status/traffic updates
    useWebSocket({
        rooms: ['monitoring', 'dashboard'],
        onEvent: useCallback((event: WSEvent) => {
            if (event.type === 'NasStatusChange' || event.type === 'host.status_change' || event.type === 'metric.update') {
                interface NasStatusData {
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
                    interfaces?: Array<{
                        name: string;
                        index: number;
                        status: string;
                        speed_bps: number;
                        traffic_in_bps: number;
                        traffic_out_bps: number;
                        packets_in?: number;
                        packets_out?: number;
                    }>;
                    timestamp: string;
                }
                const data = event.data as unknown as NasStatusData;
                setNasList(prev => prev.map(nas => {
                    if (nas.id === data.nas_id || nas.id.toString() === data.nas_id?.toString()) {
                        // [2026-05-17] engineer@sistem.id
                        // CHANGE: Reconciled backend 'status' string mapping to frontend 'is_online' property, and integrated real-time uptime_seconds.
                        // REASON: Closes the telemetry gap so device uptime changes propagate to the frontend.
                        // IMPACT: frontend/src/app/radius/nas/page.tsx
                        // REF: none
                        const isOnline = data.status ? (data.status === 'online' || data.status === 'degraded') : (data.is_online ?? nas.is_online);
                        return {
                            ...nas,
                            is_online: isOnline,
                            traffic_in_bps: data.traffic_in_bps ?? nas.traffic_in_bps,
                            traffic_out_bps: data.traffic_out_bps ?? nas.traffic_out_bps,
                            cpu_percent: data.cpu_percent ?? nas.cpu_percent,
                            memory_percent: data.memory_percent ?? nas.memory_percent,
                            active_sessions: data.active_sessions ?? nas.active_sessions,
                            latency_ms: data.latency_ms ?? nas.latency_ms,
                            interfaces: data.interfaces ?? nas.interfaces,
                            uptime_seconds: data.uptime_seconds ?? nas.uptime_seconds,
                            uptime_human: data.uptime_seconds ? null : nas.uptime_human, // Trigger dynamic uptime_human recalculation from the new seconds
                            last_seen: data.timestamp || nas.last_seen
                        };
                    }
                    return nas;
                }));
            }
        }, [])
    });

    // [FALLBACK] Adaptive Polling Cadence (Scalable from Live Stream to 60s intervals)
    useEffect(() => {
        const ms = parseInt(refreshCadence, 10) * 1000;
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                void fetchNas({ silent: true });
                updateLiveTrend();
            }
        }, ms);
        return () => clearInterval(interval);
    }, [fetchNas, updateLiveTrend, refreshCadence]);

    // [STABLE TREND] 1h Interval to push new data points
    useEffect(() => {
        const interval = setInterval(() => {
            setTelemetryTrend(prev => ({
                traffic: [...prev.traffic, prev.traffic[prev.traffic.length - 1] || 0].slice(-15),
                sessions: [...prev.sessions, prev.sessions[prev.sessions.length - 1] || 0].slice(-15)
            }));
        }, 60 * 60 * 1000); 
        return () => clearInterval(interval);
    }, []);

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

    const filteredNasList = useMemo(() => {
        return nasList.filter(nas => {
            const site = sites.find(s => s.id === nas.site_id);
            const matchesStatus = inventoryFilters.statuses.length === 0 || inventoryFilters.statuses.includes(deriveStandardStatus(nas));
            const matchesVendor = inventoryFilters.vendors.length === 0 || inventoryFilters.vendors.includes(nas.type || 'other');
            const matchesZone = inventoryFilters.zones.length === 0 || (nas.site_id && inventoryFilters.zones.includes(nas.site_id.toString()));
            return matchQuery(nas, site?.name || null, inventoryFilters.query) && matchesStatus && matchesVendor && matchesZone;
        });
    }, [nasList, sites, inventoryFilters]);

    const stats = useMemo(() => {
        let onlineCount = 0;
        let degradedCount = 0;
        let totalSessions = 0;
        let totalBps = 0;
        let monitoredCount = 0;

        for (const n of nasList) {
            if (n.is_monitored) {
                monitoredCount++;
                if (n.is_online) onlineCount++;
                if ((n.latency_ms || 0) > 100) degradedCount++;
            }
            totalSessions += (n.active_sessions || 0);
            totalBps += (n.traffic_in_bps || 0) + (n.traffic_out_bps || 0);
        }
        
        return {
            total: nasList.length,
            online: onlineCount,
            offline: monitoredCount - onlineCount,
            degraded: degradedCount,
            sessions: totalSessions,
            throughput: formatThroughput(totalBps),
            failedAuth: statsState.failedAuth,
            availability: monitoredCount > 0 ? (onlineCount / monitoredCount) * 100 : 100
        };
    }, [nasList, statsState.failedAuth]);

    const handleSubmit = async (formData: NasCreate) => {
        setIsSubmitting(true);
        try {
            if (editingNas) {
                await apiFetch(`/radius/nas/${editingNas.id}`, { method: 'PATCH', body: JSON.stringify(formData) });
                showSuccess('Asset updated.');
            } else {
                await apiFetch('/radius/nas', { method: 'POST', body: JSON.stringify(formData) });
                showSuccess('New asset registered.');
            }
            setIsModalOpen(false);
            fetchNas();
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
                fetchNas();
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
                    fetchNas();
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
            fetchNas();
        } catch { showError('Orchestration failed.'); } finally { setIsRefreshing(false); }
    };

    const handleExport = async () => {
        try {
            await exportNasXlsx();
            showSuccess('Exported infrastructure registry.');
        } catch { showError('Failed to generate export.'); }
    };

    return (
        <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col gap-2 overflow-hidden">
            <NasControlHeader 
                query={inventoryFilters.query}
                onQueryChange={(q) => setInventoryFilters({ ...inventoryFilters, query: q })}
                onAddNas={() => { setEditingNas(null); setIsModalOpen(true); }}
                onBatchImport={() => setIsImportModalOpen(true)}
                onRefresh={() => fetchNas({ silent: true })}
                onExport={handleExport}
                onFilterToggle={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
                isApiHealthy={isApiHealthy}
                lastSyncTime={lastSyncTime}
                isRefreshing={isRefreshing}
                activeFilterCount={
                    (inventoryFilters.statuses.length > 0 ? 1 : 0) +
                    (inventoryFilters.vendors.length > 0 ? 1 : 0) +
                    (inventoryFilters.zones.length > 0 ? 1 : 0) +
                    (inventoryFilters.query.trim().length > 0 ? 1 : 0)
                }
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

            <main className="flex-1 overflow-y-auto custom-scrollbar relative bg-[#0c0c0e]">
                <div className="flex flex-col min-h-full">
                    
                    {/* 1. Observability Grid (Minimalist Stats) */}
                    <section className="bg-[#0c0c0e]">
                        {(() => {
                            const calcChange = (arr: number[]) => {
                                if (arr.length < 2) return 0;
                                const current = arr[arr.length - 1];
                                const previous = arr[arr.length - 2];
                                if (previous === 0) return current > 0 ? 100 : 0;
                                return ((current - previous) / previous) * 100;
                            };

                            return (
                                <NasObservabilityGrid 
                                    stats={stats} 
                                    telemetryTrend={telemetryTrend} 
                                    trafficChange={calcChange(telemetryTrend.traffic).toFixed(1)}
                                    sessionsChange={calcChange(telemetryTrend.sessions).toFixed(1)}
                                />
                            );
                        })()}
                    </section>

                    {/* 2. Main Workspace */}
                    <div className="flex-1 flex flex-col mt-2">
                        <div className="flex flex-col bg-[#111113] shadow-xl shadow-black/40">
                            <NasBulkActions
                                selectedCount={selectedNas.length}
                                onAction={handleBulkAction}
                                onClear={() => setSelectedNas([])}
                                loading={isRefreshing}
                            />
                            <div className="border-t border-zinc-800/30">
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
                                    hasActiveFilters={
                                        inventoryFilters.statuses.length > 0 ||
                                        inventoryFilters.vendors.length > 0 ||
                                        inventoryFilters.zones.length > 0 ||
                                        inventoryFilters.query.trim().length > 0
                                    }
                                    onClearFilters={() => setInventoryFilters(DEFAULT_NAS_INVENTORY_FILTERS)}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Administrative Command Overlays */}
            <NasDetailModal 
                nas={liveActiveNas} 
                onClose={handleCloseNasDetail} 
            />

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

            <NasImportModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                onSuccess={fetchNas}
            />
        </div>
    );
}
