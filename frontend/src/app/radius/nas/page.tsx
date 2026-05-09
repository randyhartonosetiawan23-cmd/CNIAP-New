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
    matchQuery
} from '@/components/features/radius/nas/nas-inventory.utils';
import { NasOperationalEvents } from '@/components/features/radius/nas/NasOperationalEvents';
import { NasFilterPanel } from '@/components/features/radius/nas/NasFilterPanel';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { AnimatePresence } from 'framer-motion';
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
    const [healthMap, setHealthMap] = useState<Record<number, NasHealthResult>>({});
    const [sites, setSites] = useState<Site[]>([]);
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [editingNas, setEditingNas] = useState<NasRow | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selectedNas, setSelectedNas] = useState<NasRow[]>([]);
    const [activeNas, setActiveNas] = useState<NasRow | null>(null);
    const [statsState, setStatsState] = useState(() => ({ failedAuth: 0 }));
    const [inventoryFilters, setInventoryFilters] = useState<NasInventoryFilters>(() => readStoredJson(FILTER_STORAGE_KEY, DEFAULT_NAS_INVENTORY_FILTERS));
    const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);

    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

    useEffect(() => { writeStoredJson(FILTER_STORAGE_KEY, inventoryFilters); }, [inventoryFilters]);

    const fetchNas = useCallback(async (options?: { silent?: boolean }) => {
        const silent = options?.silent ?? false;
        if (!silent) setLoading(true);
        else setIsRefreshing(true);

        try {
            const [nasData, sitesData] = await Promise.all([
                apiFetch<unknown>('/radius/nas', {}),
                apiFetch<unknown>('/topology/sites', {}).catch(() => [])
            ]);

            // [ROBUSTNESS] Multi-layered extraction to handle various envelope states
            const list = extractCollection<NasRow>(nasData);
            setNasList(list);

            const siteList = extractCollection<Site>(sitesData);
            setSites(siteList);

            getAuthLogs({ limit: 100, start_date: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() })
                .then(res => {
                    const failedCount = (res.items || []).filter((entry) => entry.reply.toLowerCase() !== 'accept').length;
                    setStatsState(prev => ({ ...prev, failedAuth: failedCount }));
                })
                .catch(() => { /* keep registry stable if auth log sync fails */ });

            // Fetch health in background
            apiFetch<unknown>('/radius/nas/health/', {}).then(res => {
                const results = extractCollection<NasHealthResult>(res);
                const map: Record<number, NasHealthResult> = {};
                results.forEach((h) => { if (h.nas_id) map[h.nas_id] = h; });
                setHealthMap(map);
            }).catch(() => { /* keep registry stable if health sync fails */ });

        } catch {
            showError('Failed to synchronize infrastructure registry.');
            setNasList([]);
        } finally {
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchNas();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchNas]);

    const filteredNasList = useMemo(() => {
        return nasList.filter(nas => {
            const health = healthMap[nas.id];
            const site = sites.find(s => s.id === nas.site_id);
            const matchesStatus = inventoryFilters.statuses.length === 0 || inventoryFilters.statuses.includes(deriveStandardStatus(nas, health));
            const matchesVendor = inventoryFilters.vendors.length === 0 || inventoryFilters.vendors.includes(nas.type || 'other');
            return matchQuery(nas, site?.name || null, inventoryFilters.query) && matchesStatus && matchesVendor;
        });
    }, [nasList, healthMap, sites, inventoryFilters]);

    const stats = useMemo(() => {
        const monitored = nasList.filter(n => n.is_monitored);
        const onlineCount = monitored.filter(n => healthMap[n.id]?.status === 'online').length;
        return {
            total: nasList.length,
            online: onlineCount,
            offline: monitored.length - onlineCount,
            degraded: monitored.filter(n => (healthMap[n.id]?.latency_ms || 0) > 100).length,
            sessions: nasList.reduce((acc, n) => acc + (n.active_sessions || 0), 0),
            throughput: ((nasList.reduce((acc, n) => acc + (n.traffic_in_bps || 0) + (n.traffic_out_bps || 0), 0)) / 1000000).toFixed(1),
            failedAuth: statsState.failedAuth,
            availability: monitored.length > 0 ? Math.round((onlineCount / monitored.length) * 100) : 100
        };
    }, [nasList, healthMap, statsState.failedAuth]);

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
        <div className="min-h-screen bg-zinc-950 text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col overflow-hidden">
            <NasControlHeader 
                stats={stats}
                query={inventoryFilters.query}
                onQueryChange={(q) => setInventoryFilters({ ...inventoryFilters, query: q })}
                onAddNas={() => { setEditingNas(null); setIsModalOpen(true); }}
                onBatchImport={() => setIsImportModalOpen(true)}
                onRefresh={() => fetchNas({ silent: true })}
                onExport={handleExport}
                onFilterToggle={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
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
                        <NasObservabilityGrid stats={stats} />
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
                                    healthMap={healthMap}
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

            {/* Operational Detail Panel (UniFi style) */}
            <AnimatePresence>
                {activeNas && (
                    <NasDetailPanel 
                        nas={activeNas} 
                        onClose={() => setActiveNas(null)} 
                    />
                )}
            </AnimatePresence>

            <NasCreateDrawer
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSubmit={handleSubmit}
                initialData={editingNas ? {
                    nasname: editingNas.nasname,
                    shortname: editingNas.shortname || '',
                    type: editingNas.type || 'mikrotik',
                    ports: editingNas.ports || 1812,
                    secret: '',
                    server: editingNas.server || '',
                    community: 'public',
                    snmp_version: 'v2c',
                    snmp_port: 161,
                    is_monitored: editingNas.is_monitored ?? true,
                    is_enabled: editingNas.is_enabled ?? true,
                    site_id: editingNas.site_id,
                    description: editingNas.description || '',
                    comment: editingNas.comment || '',
                    tags: editingNas.tags || [],
                    extra_data: editingNas.extra_data || {},
                } as NasCreate : {
                    nasname: '',
                    shortname: '',
                    type: 'mikrotik',
                    ports: 1812,
                    secret: '',
                    server: '',
                    community: 'public',
                    snmp_version: 'v2c',
                    snmp_port: 161,
                    is_monitored: true,
                    is_enabled: true,
                    site_id: null,
                    description: '',
                    comment: '',
                    tags: [],
                    aliases: [],
                    extra_data: {},
                    zabbix_host_id: null,
                    rack_id: null,
                    room_id: null,
                    rack_position: null,
                    rack_face: null,
                } as NasCreate}
                isEditing={!!editingNas}
                sites={sites}
                isSubmitting={isSubmitting}
            />

            <NasImportDrawer
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                onSuccess={fetchNas}
            />
        </div>
    );
}
