// [2026-05-09] Antigravity
// CHANGE  : Overhauled NasPage with 'Operational Workspace' design philosophy
// REASON  : Implement high-density NOC interface inspired by WinBox, UniFi, and Splunk
// IMPACT  : NAS operational interface UX
// REF     : NOC-OPERATIONAL-REDSIGN

'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { apiFetch } from '@/lib/api-client';
import { NasTable } from '@/components/features/radius/nas/NasTable';
import { NasBulkActions } from '@/components/features/radius/nas/NasBulkActions';
import { NasRegistrationModal } from '@/components/features/radius/nas/NasRegistrationModal';
import { NasImportModal } from '@/components/features/radius/nas/NasImportModal';
import { NasControlHeader } from '@/components/features/radius/nas/NasControlHeader';
import { extractCollection } from '@/lib/api-client';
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
    formatThroughput,
    readStoredJson,
    writeStoredJson
} from '@/components/features/radius/nas/nas-inventory.utils';
import { NasFilterPanel } from '@/components/features/radius/nas/NasFilterPanel';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { useWebSocket, type WSEvent } from '@/hooks/useWebSocket';
import type { NasCreate, Site } from '@/types';
import { exportNasXlsx, getAuthLogs, getNetworkUsageTrends } from '@/services/radius-api';

// [2026-05-14] Antigravity
// CHANGE  : Removed local redundant utility definitions (extractCollection, readStoredJson, writeStoredJson)
// REASON  : Consolidate into shared lib/utils to reduce technical debt (Rule 10)

const FILTER_STORAGE_KEY = 'nas-inventory-filters-v3';

export default function NasPage() {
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
            const trends = await getNetworkUsageTrends({ granularity: 'hour', limit: 15 });
            if (trends && trends.length > 0) {
                // [2026-05-16] Antigravity
                // CHANGE  : Added .reverse() to both traffic and sessions arrays
                // REASON  : API returns data ORDER BY time DESC (newest first),
                //           but sparkline charts need ASC (oldest→newest left→right).
                //           Without reverse(), the graph renders time backwards.
                // IMPACT  : NasObservabilityGrid sparklines (traffic, sessions)
                // REF     : Bug: graph rendered backwards, -100% trend badge
                setTelemetryTrend({
                    traffic: trends.map(t => (t.download_mbps || 0) + (t.upload_mbps || 0)).reverse(),
                    sessions: trends.map(t => t.sessions || 0).reverse(),
                });
            }
        } catch { }
    }, []);

    // Removed destructive updateLiveTrend function that caused data races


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
                        // [2026-05-12] engineer@sistem.id
                        // CHANGE: Reconciled backend 'status' string mapping to frontend 'is_online' property.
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
                            last_seen: data.timestamp || nas.last_seen
                        };
                    }
                    return nas;
                }));
            }
        }, [])
    });

    // [FALLBACK] Adaptive Polling Cadence
    useEffect(() => {
        const ms = parseInt(refreshCadence, 10) * 1000;
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                void fetchNas({ silent: true });
            }
        }, ms);
        return () => clearInterval(interval);
    }, [fetchNas, refreshCadence]);

    // [STABLE TREND] 15m Interval to re-sync historical data from API
    useEffect(() => {
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                void fetchTrendData();
            }
        }, 15 * 60 * 1000); 
        return () => clearInterval(interval);
    }, [fetchTrendData]);

    // Derive activeNas synchronized with live inventory updates declaratively
    const liveActiveNas = useMemo(() => {
        if (!activeNas) return null;
        const updated = nasList.find(n => n.id === activeNas.id);
        if (!updated) return activeNas;
        
        let uptimeHuman = updated.uptime_human;
        if (!uptimeHuman && updated.uptime_seconds) {
            const secs = updated.uptime_seconds;
            const days = Math.floor(secs / 86400);
            const hours = Math.floor((secs % 86400) / 3600);
            const mins = Math.floor((secs % 3600) / 60);
            if (days > 0) uptimeHuman = `${days}d ${hours}h`;
            else if (hours > 0) uptimeHuman = `${hours}h ${mins}m`;
            else uptimeHuman = `${mins}m`;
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
                <div className="flex flex-col min-h-full gap-2">
                    
                    {/* 1. Observability Grid (Minimalist Stats) */}
                    <section className="bg-[#111113] border-b border-zinc-800/30">
                        {(() => {
                            /**
                             * Hardened NOC Trend Calculation
                             * @param liveValue Current instantaneous snapshot
                             * @param historicalArr Hourly aggregate array
                             * @param noiseFloor Threshold below which data is treated as 0
                             */
                            const calcTrend = (liveValue: number, historicalArr: number[], noiseFloor: number) => {
                                if (historicalArr.length < 3) return 0;
                                
                                // 1. Baseline Averaging (3-hour window)
                                // Use points Hour-3, Hour-2, and Hour-1 for a stable reference
                                const baselinePoints = historicalArr.slice(-4, -1);
                                const avgBaseline = baselinePoints.reduce((a, b) => a + b, 0) / baselinePoints.length;

                                // 2. Noise Floor Filtering
                                const normalizedLive = liveValue < noiseFloor ? 0 : liveValue;
                                const normalizedBaseline = avgBaseline < noiseFloor ? 0 : avgBaseline;

                                // 3. Deterministic Comparison
                                if (normalizedBaseline === 0) return normalizedLive > 0 ? 100 : 0;
                                return ((normalizedLive - normalizedBaseline) / normalizedBaseline) * 100;
                            };

                            // [2026-05-16] Antigravity
                            // CHANGE  : calcTrendFromHistory - derive trend purely from historical array
                            // REASON  : stats.sessions comes from WebSocket/Redis (often 0 on fresh load),
                            //           mixing it with historical API data (telemetryTrend.sessions) caused
                            //           spurious -100% readings. Comparing last historical point vs 3-point
                            //           baseline is self-consistent and avoids source-mismatch artifacts.
                            // IMPACT  : RADIUS Sessions trend badge in NasObservabilityGrid
                            // REF     : Bug: -100% trend on NAS page stats bar
                            const calcTrendFromHistory = (arr: number[], noiseFloor: number): number => {
                                if (arr.length < 4) return 0;
                                const baselinePoints = arr.slice(-4, -1);
                                const avgBaseline = baselinePoints.reduce((a, b) => a + b, 0) / baselinePoints.length;
                                const lastPoint = arr[arr.length - 1];
                                const normalizedLast = lastPoint < noiseFloor ? 0 : lastPoint;
                                const normalizedBaseline = avgBaseline < noiseFloor ? 0 : avgBaseline;
                                if (normalizedBaseline === 0) return normalizedLast > 0 ? 100 : 0;
                                return ((normalizedLast - normalizedBaseline) / normalizedBaseline) * 100;
                            };

                            // Convert live Bps to Mbps to match historical API unit
                            const totalBps = nasList.reduce((acc, n) => acc + (n.traffic_in_bps || 0) + (n.traffic_out_bps || 0), 0);
                            const liveTrafficMbps = totalBps / 1000000;

                            // HYBRID TREND: Append the current live snapshot as the last point for visual movement
                            const liveTelemetryTrend = {
                                traffic: [...telemetryTrend.traffic, liveTrafficMbps].slice(-15),
                                sessions: [...telemetryTrend.sessions, stats.sessions].slice(-15)
                            };

                            return (
                                <NasObservabilityGrid 
                                    stats={stats} 
                                    telemetryTrend={liveTelemetryTrend} 
                                    trafficChange={calcTrend(liveTrafficMbps, telemetryTrend.traffic, 0.1).toFixed(1)}
                                    sessionsChange={calcTrendFromHistory(telemetryTrend.sessions, 1).toFixed(1)}
                                />
                            );
                        })()}
                    </section>

                    {/* 2. Main Workspace */}
                    <div className="flex-1 flex flex-col">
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
                                    onAnalytics={(n) => setActiveNas(n)}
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
                onClose={() => setActiveNas(null)} 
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
                    snmp_security_name: null,
                    snmp_auth_protocol: null,
                    snmp_auth_password: null,
                    snmp_priv_protocol: null,
                    snmp_priv_password: null,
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
                    secret: ''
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
