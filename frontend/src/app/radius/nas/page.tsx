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
import { NasCreateDrawer } from '@/components/features/radius/nas/NasCreateDrawer';
import { NasImportDrawer } from '@/components/features/radius/nas/NasImportDrawer';
import { NasControlHeader } from '@/components/features/radius/nas/NasControlHeader';
import { NasObservabilityGrid } from '@/components/features/radius/nas/NasObservabilityGrid';
import { NasDetailPanel } from '@/components/features/radius/nas/NasDetailPanel';
import { IndustrialRegistry } from '@/components/ui/IndustrialRegistry';
import {
    DEFAULT_NAS_INVENTORY_FILTERS,
    type NasInventoryFilters,
    type NasRow,
    type NasHealthResult
} from '@/components/features/radius/nas-inventory.types';
import {
    deriveStandardStatus,
    matchQuery,
    formatThroughput
} from '@/components/features/radius/nas/nas-inventory.utils';
import { NasOperationalEvents } from '@/components/features/radius/nas/NasOperationalEvents';
import { NasFilterPanel } from '@/components/features/radius/nas/NasFilterPanel';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { motion, AnimatePresence } from 'framer-motion';
import type { NasCreate, Site } from '@/types';
import { exportNasXlsx, getAuthLogs } from '@/services/radiusApi';
import { IconActivity as Activity } from '@tabler/icons-react';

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
    const [nasList, setNasList] = useState<NasRow[]>([]);
    const [sites, setSites] = useState<Site[]>([]);
    const [racks, setRacks] = useState<any[]>([]);
    const [rooms, setRooms] = useState<any[]>([]);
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
        // Initial seeds representing roughly 12-24 hours of data (30-60 min intervals)
        traffic: [120, 150, 180, 140, 160, 210, 190, 250, 230, 280, 310, 290, 320, 350, 380],
        sessions: [400, 450, 420, 500, 550, 600, 580, 650, 700, 750, 820, 800, 850, 900, 920],
    });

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
            setRacks(extractCollection<any>(racksData));
            setRooms(extractCollection<any>(roomsData));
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
            if (!silent) {
                getAuthLogs({ limit: 100, start_date: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() })
                    .then(res => {
                        const failedCount = (res.items || []).filter((entry) => entry.reply.toLowerCase() !== 'accept').length;
                        setStatsState(prev => ({ ...prev, failedAuth: failedCount }));
                    })
                    .catch(() => { });
            }
        } catch {
            showError('Failed to synchronize infrastructure registry.');
            setIsApiHealthy(false);
        } finally {
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [showError]);

    // Initial fetch
    useEffect(() => {
        void fetchInfrastructure();
        void fetchNas();
    }, [fetchInfrastructure, fetchNas]);

    // [REAL-TIME] 5s High-frequency Telemetry Sync (Optimized: NAS only)
    useEffect(() => {
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                void fetchNas({ silent: true });
            }
        }, 5000);
        return () => clearInterval(interval);
    }, [fetchNas]);

    // [STABLE TREND] 30m Interval for Sparkline Data Points
    useEffect(() => {
        const interval = setInterval(() => {
            setTelemetryTrend(prev => {
                const totalBps = nasList.reduce((acc, n) => acc + (n.traffic_in_bps || 0) + (n.traffic_out_bps || 0), 0);
                const totalSessions = nasList.reduce((acc, n) => acc + (n.active_sessions || 0), 0);
                
                return {
                    traffic: [...prev.traffic, totalBps / 1000000].slice(-15),
                    sessions: [...prev.sessions, totalSessions].slice(-15)
                };
            });
        }, 30 * 60 * 1000); // 30 Minutes
        return () => clearInterval(interval);
    }, [nasList]);

    const filteredNasList = useMemo(() => {
        return nasList.filter(nas => {
            const site = sites.find(s => s.id === nas.site_id);
            const matchesStatus = inventoryFilters.statuses.length === 0 || inventoryFilters.statuses.includes(deriveStandardStatus(nas));
            const matchesVendor = inventoryFilters.vendors.length === 0 || inventoryFilters.vendors.includes(nas.type || 'other');
            return matchQuery(nas, site?.name || null, inventoryFilters.query) && matchesStatus && matchesVendor;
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
                    showSuccess('Bulk decommission complete.');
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
            showSuccess(`Bulk ${action} complete.`);
            setSelectedNas([]);
            fetchNas();
        } catch { showError('Bulk update failed.'); } finally { setIsRefreshing(false); }
    };

    const handleExport = async () => {
        try {
            await exportNasXlsx();
            showSuccess('Exported infrastructure registry.');
        } catch { showError('Failed to generate export.'); }
    };

    return (
        <div className="min-h-screen bg-zinc-950 text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col gap-2 overflow-hidden">
            <NasControlHeader 
                stats={stats}
                query={inventoryFilters.query}
                onQueryChange={(q) => setInventoryFilters({ ...inventoryFilters, query: q })}
                onAddNas={() => { setEditingNas(null); setIsModalOpen(true); }}
                onBatchImport={() => setIsImportModalOpen(true)}
                onRefresh={() => fetchNas({ silent: true })}
                onExport={handleExport}
                onFilterToggle={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
                isApiHealthy={isApiHealthy}
                lastSyncTime={lastSyncTime}
            />

            <NasFilterPanel 
                isOpen={isFilterPanelOpen}
                onClose={() => setIsFilterPanelOpen(false)}
                filters={inventoryFilters}
                onFiltersChange={setInventoryFilters}
                sites={sites}
            />

            <main className="flex-1 overflow-y-auto custom-scrollbar relative bg-zinc-950">
                <div className="flex flex-col min-h-full gap-2">
                    
                    {/* 1. Observability Grid (Minimalist Stats) */}
                    <section className="bg-zinc-900 border-b border-zinc-800">
                        <NasObservabilityGrid stats={stats} telemetryTrend={telemetryTrend} />
                    </section>

                    {/* 2. Main Workspace */}
                    <div className="flex-1 flex flex-col">
                        <div className="flex flex-col bg-zinc-900 shadow-xl shadow-black/40">
                            <NasBulkActions
                                selectedCount={selectedNas.length}
                                onAction={handleBulkAction}
                                onClear={() => setSelectedNas([])}
                                loading={isRefreshing}
                            />
                            <div className="border-t border-zinc-800">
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
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Operational Detail Panel (Centered - No Animation) */}
            {activeNas && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-2xl">
                        <NasDetailPanel 
                            nas={activeNas} 
                            onClose={() => setActiveNas(null)} 
                        />
                    </div>
                </div>
            )}

            {/* Registration Modal (Centered - No Animation) */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-800 shadow-2xl">
                        <NasCreateDrawer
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
                                secret: ''
                            } as NasCreate}
                            isEditing={!!editingNas}
                            sites={sites}
                            racks={racks}
                            rooms={rooms}
                            isSubmitting={isSubmitting}
                        />
                    </div>
                </div>
            )}

            <NasImportDrawer
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                onSuccess={fetchNas}
            />
        </div>
    );
}
