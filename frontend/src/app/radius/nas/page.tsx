// [2026-05-01] Antigravity
// CHANGE  : Purged 'AI Slop' (decorative blurs, flashy gradients) and standardized UI actions
// REASON  : Meet Enterprise Grade standards and avoid 'vibe coding' aesthetic
// IMPACT  : NasPage layout and visual hierarchy
// REF     : UI-UX-PROFESSIONALIZATION

'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { apiFetch } from '@/lib/api-client';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { NasInventoryControls } from '@/components/features/radius/NasInventoryControls';
import { NasStats } from '@/components/features/radius/nas/NasStats';
import { NasTable } from '@/components/features/radius/nas/NasTable';
import { NasBulkActions } from '@/components/features/radius/nas/NasBulkActions';
import { NasCreateModal } from '@/components/features/radius/nas/NasCreateModal';
import { NasImportModal } from '@/components/features/radius/nas/NasImportModal';
import { Modal } from '@/components/ui/Modal';
import { MetricCard } from '@/components/ui/MetricCard';
import { TrafficTrendChart } from '@/components/widgets/analytics/TrafficTrendChart';
import {
    DEFAULT_NAS_INVENTORY_FILTERS,
    type NasInventoryFilters,
    type SavedNasFilter,
    type NasRow,
    type NasHealthResult
} from '@/components/features/radius/nas-inventory.types';
import { 
    deriveStandardStatus,
    matchQuery,
    extractExtraData,
    deriveHealthBucket,
    deriveSeenBucket,
    deriveLatencyBucket,
    deriveTrafficBucket
} from '@/components/features/radius/nas/nas-inventory.utils';
import { 
    IconPlus as Plus, 
    IconRouter as Router, 
    IconDownload as Download,
    IconActivity as Activity,
    IconFileImport as FileImport
} from '@tabler/icons-react';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { motion } from 'framer-motion';
import type { NasCreate, Site } from '@/types';
import { exportToCsv } from '@/lib/export-utils';
import { TieredBreadcrumbs } from '@/components/features/monitoring/TieredBreadcrumbs';

const FILTER_STORAGE_KEY = 'nas-inventory-filters-v3';
const SAVED_FILTERS_KEY = 'nas-inventory-saved-filters-v3';
const RECENT_SEARCHES_KEY = 'nas-inventory-recent-searches-v3';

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
    } catch {}
}

export default function NasPage() {
    // State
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
    const [analyticsNas, setAnalyticsNas] = useState<NasRow | null>(null);
    const [inventoryFilters, setInventoryFilters] = useState<NasInventoryFilters>(() => readStoredJson(FILTER_STORAGE_KEY, DEFAULT_NAS_INVENTORY_FILTERS));
    const [savedFilters, setSavedFilters] = useState<SavedNasFilter[]>(() => readStoredJson(SAVED_FILTERS_KEY, []));
    const [recentSearches, setRecentSearches] = useState<string[]>(() => readStoredJson(RECENT_SEARCHES_KEY, []));
    const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
    const [_currentPage, _setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(8);
    const [presetName, setPresetName] = useState('');

    const { showSuccess, showError, showInfo } = useToast();
    const { confirmDelete } = useConfirmAction();

    // Persist Settings
    useEffect(() => { writeStoredJson(FILTER_STORAGE_KEY, inventoryFilters); }, [inventoryFilters]);
    useEffect(() => { writeStoredJson(SAVED_FILTERS_KEY, savedFilters); }, [savedFilters]);
    useEffect(() => { writeStoredJson(RECENT_SEARCHES_KEY, recentSearches.slice(0, 8)); }, [recentSearches]);

    // Data Fetching
    const fetchNas = useCallback(async (options?: { silent?: boolean }) => {
        const silent = options?.silent ?? false;
        if (!silent) setLoading(true);
        else setIsRefreshing(true);

        try {
            const [nasData, sitesData] = await Promise.all([
                apiFetch<unknown>('/radius/nas', {}),
                apiFetch<unknown>('/topology/sites', {}).catch(() => [])
            ]);

            const list = (Array.isArray(nasData) ? nasData : ((nasData as { items?: NasRow[]; data?: NasRow[] })?.items || (nasData as { items?: NasRow[]; data?: NasRow[] })?.data || [])) as NasRow[];
            setNasList(list);

            const siteList = (Array.isArray(sitesData) ? sitesData : ((sitesData as { items?: Site[] })?.items || [])) as Site[];
            setSites(siteList);

            // Fetch Health separately
            apiFetch<unknown>('/radius/nas/health', {}).then(res => {
                const results = Array.isArray(res) ? res : ((res as { results?: NasHealthResult[] })?.results || []);
                const map: Record<number, NasHealthResult> = {};
                results.forEach((h) => { map[h.nas_id] = h; });
                setHealthMap(map);
            }).catch(() => {});

        } catch {
            showError('Failed to synchronize infrastructure registry.');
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

    // Auto Refresh
    useEffect(() => {
        const interval = setInterval(() => fetchNas({ silent: true }), 60000);
        return () => clearInterval(interval);
    }, [fetchNas]);

    // Filtering Logic
    const filteredNasList = useMemo(() => {
        return nasList.filter(nas => {
            const health = healthMap[nas.id];
            const site = sites.find(s => s.id === nas.site_id);

            const matchesStatus = inventoryFilters.statuses.length === 0 || inventoryFilters.statuses.includes(deriveStandardStatus(nas, health));
            const matchesVendor = inventoryFilters.vendors.length === 0 || inventoryFilters.vendors.includes(nas.type || 'other');
            const matchesZone = inventoryFilters.zones.length === 0 || inventoryFilters.zones.includes(site?.name || 'Core Infrastructure');
            
            // Advanced Filters
            const matchesHealth = inventoryFilters.healthStates.length === 0 || inventoryFilters.healthStates.includes(deriveHealthBucket(nas, health));
            const matchesPolling = inventoryFilters.pollingStates.length === 0 || inventoryFilters.pollingStates.includes(deriveSeenBucket(health));
            const matchesLatency = inventoryFilters.latencyBuckets.length === 0 || inventoryFilters.latencyBuckets.includes(deriveLatencyBucket(health));
            const matchesTraffic = inventoryFilters.trafficBuckets.length === 0 || inventoryFilters.trafficBuckets.includes(deriveTrafficBucket(nas));

            return matchQuery(nas, site?.name || null, inventoryFilters.query) && 
                   matchesStatus && matchesVendor && matchesZone && 
                   matchesHealth && matchesPolling && matchesLatency && matchesTraffic;
        });
    }, [nasList, healthMap, sites, inventoryFilters]);

    // Stats
    const stats = useMemo(() => {
        const monitored = nasList.filter(n => n.is_monitored);
        return {
            total: nasList.length,
            monitored: monitored.length,
            online: monitored.filter(n => healthMap[n.id]?.status === 'online').length,
            offline: monitored.filter(n => healthMap[n.id]?.status === 'offline').length,
            degraded: monitored.filter(n => healthMap[n.id]?.status === 'online' && (healthMap[n.id]?.latency_ms || 0) > 100).length,
            mikrotik: nasList.filter(n => n.type === 'mikrotik').length,
            coverage: nasList.length > 0 ? Math.round((monitored.length / nasList.length) * 100) : 0,
            reliability: monitored.length > 0 ? Math.round((monitored.filter(n => healthMap[n.id]?.status === 'online').length / monitored.length) * 100) : 100,
            security: nasList.length > 0 ? Math.round((nasList.filter(n => n.has_secret).length / nasList.length) * 100) : 100,
            unmanaged: nasList.filter(n => !n.is_monitored).length,
            vendors: new Set(nasList.map(n => n.type || 'other')).size
        };
    }, [nasList, healthMap]);

    const activeFiltersCount = useMemo(() => {
        const groups = [
            inventoryFilters.vendors,
            inventoryFilters.statuses,
            inventoryFilters.zones,
            inventoryFilters.healthStates,
            inventoryFilters.pollingStates,
            inventoryFilters.authStates,
            inventoryFilters.latencyBuckets,
            inventoryFilters.trafficBuckets,
            inventoryFilters.lastSeenBuckets,
        ];
        return groups.reduce((count, group) => count + (group?.length || 0), 0);
    }, [inventoryFilters]);

    const searchSuggestions = useMemo(() => {
        const suggestions = new Set<string>();
        nasList.forEach(n => {
            if (n.shortname) suggestions.add(n.shortname);
            suggestions.add(n.nasname);
            if (n.type) suggestions.add(n.type);
        });
        return Array.from(suggestions).slice(0, 10);
    }, [nasList]);


    const handleAnalytics = (n: NasRow) => {
        setAnalyticsNas(n);
    };

    // Handlers
    const handleSubmit = async (formData: NasCreate) => {
        setIsSubmitting(true);
        try {
            if (editingNas) {
                await apiFetch(`/radius/nas/${editingNas.id}`, { method: 'PATCH', body: JSON.stringify(formData) });
                showSuccess('Asset updated successfully.');
            } else {
                await apiFetch('/radius/nas', { method: 'POST', body: JSON.stringify(formData) });
                showSuccess('New asset registered.');
            }
            setIsModalOpen(false);
            fetchNas();
        } catch (err) {
            throw err;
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

        setIsRefreshing(true); // Reuse refresh state as loading indicator
        try {
            await Promise.all(selectedNas.map(n => apiFetch(`/radius/nas/${n.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ is_monitored: action === 'enable' })
            })));
            showSuccess(`Bulk ${action} complete.`);
            setSelectedNas([]);
            fetchNas();
        } catch { 
            showError('Bulk update failed.'); 
        } finally {
            setIsRefreshing(false);
        }
    };

    const handleToggleEnable = async (n: NasRow) => {
        try {
            await apiFetch(`/radius/nas/${n.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ is_monitored: !n.is_monitored })
            });
            showSuccess(`${n.shortname || n.nasname} ${n.is_monitored ? 'unmanaged' : 'managed'}.`);
            fetchNas();
        } catch {
            showError('Status transition failed.');
        }
    };

    const handleExport = () => {
        exportToCsv(filteredNasList, `nas-inventory-${new Date().toISOString().split('T')[0]}.csv`);
        showInfo('Exported inventory records.');
    };

    return (
        <PageContainer>
            <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-8 pb-20"
            >
                <div className="flex flex-col gap-1">
                    <TieredBreadcrumbs currentTier="global" />
                    <PageHeader
                        title={
                            <div className="flex items-center gap-4">
                                <div className="p-2.5 rounded-none bg-zinc-900 border border-zinc-800 shadow-sm">
                                    <Router className="w-6 h-6 text-zinc-100" />
                                </div>
                                <div className="flex flex-col">
                                    <div className="flex items-center gap-3">
                                        <span className="text-zinc-100 font-bold tracking-tight text-2xl">
                                            NAS Inventory
                                        </span>
                                        <div className="px-2 py-0.5 rounded-md bg-zinc-800 border border-zinc-700 text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                                            Infrastructure
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 mt-1">
                                         <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-emerald-500/10 border border-emerald-500/20">
                                             <div className="h-1.5 w-1.5 rounded-none bg-emerald-500" />
                                             <span className="text-[9px] text-emerald-500 font-bold uppercase tracking-wider">Operational</span>
                                         </div>
                                         <span className="text-[10px] text-zinc-500 font-medium tracking-tight ml-1">
                                             Real-time synchronization active
                                         </span>
                                    </div>
                                </div>
                            </div>
                        }
                        subtitle="Centralized registry for Network Access Server endpoints. Manage device credentials, deployment zones, and health parameters."
                        actions={(
                            <div className="flex items-center gap-3">
                                <Button 
                                    variant="outline" 
                                    size="sm" 
                                    onClick={() => setIsImportModalOpen(true)}
                                    className="h-10 font-bold uppercase tracking-widest text-[10px] px-5 bg-zinc-800/40 border-zinc-700 text-zinc-200 hover:bg-zinc-800 hover:text-white transition-all"
                                >
                                    <FileImport className="w-4 h-4 mr-2" /> Bulk Import
                                </Button>
                                <Button 
                                    variant="outline" 
                                    size="sm" 
                                    onClick={handleExport} 
                                    className="h-10 font-bold uppercase tracking-widest text-[10px] px-5 bg-zinc-800/40 border-zinc-700 text-zinc-200 hover:bg-zinc-800 hover:text-white transition-all"
                                >
                                    <Download className="w-4 h-4 mr-2" /> Export
                                </Button>
                                <Button 
                                    variant="default" 
                                    size="sm" 
                                    onClick={() => { setEditingNas(null); setIsModalOpen(true); }} 
                                    className="h-10 font-bold tracking-wider px-6 uppercase text-[11px]"
                                >
                                    <Plus className="w-4 h-4 mr-2 stroke-[3px]" /> Register Asset
                                </Button>
                            </div>
                        )}
                    />
                </div>

                <NasStats stats={stats} />

                <NasInventoryControls
                    filters={inventoryFilters}
                    setFilters={setInventoryFilters}
                    savedFilters={savedFilters}
                    setSavedFilters={setSavedFilters}
                    presetName={presetName}
                    setPresetName={setPresetName}
                    recentSearches={recentSearches}
                    setRecentSearches={setRecentSearches}
                    searchSuggestions={searchSuggestions}
                    vendorOptions={Array.from(new Set(nasList.map(n => n.type || 'other')))}
                    zoneOptions={Array.from(new Set(['Core Infrastructure', ...sites.map(s => s.name)]))}
                    isFilterPanelOpen={isFilterPanelOpen}
                    setIsFilterPanelOpen={setIsFilterPanelOpen}
                    isRefreshing={isRefreshing}
                    onRefresh={() => fetchNas({ silent: true })}
                    onClearFilters={() => setInventoryFilters(DEFAULT_NAS_INVENTORY_FILTERS)}
                    activeFiltersCount={activeFiltersCount}
                    pageSize={pageSize}
                    setPageSize={setPageSize}
                    currentPage={_currentPage}
                    totalPages={Math.ceil(filteredNasList.length / pageSize) || 1}
                    filteredCount={filteredNasList.length}
                    totalCount={nasList.length}
                />

                <NasBulkActions 
                    selectedCount={selectedNas.length} 
                    onAction={handleBulkAction} 
                    onClear={() => setSelectedNas([])} 
                    loading={isRefreshing}
                />

                <NasTable 
                    data={filteredNasList}
                    healthMap={healthMap}
                    sites={sites}
                    loading={loading}
                    onEdit={(n) => { setEditingNas(n); setIsModalOpen(true); }}
                    onDelete={handleDelete}
                    onCheckHealth={() => fetchNas({ silent: true })}
                    onToggleEnable={handleToggleEnable}
                    onAnalytics={handleAnalytics}
                    selectedNas={selectedNas}
                    onSelectionChange={setSelectedNas}
                    onRefresh={() => fetchNas({ silent: true })}
                />
            </motion.div>

            <NasCreateModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSubmit={handleSubmit}
                initialData={editingNas ? {
                    nasname: editingNas.nasname,
                    shortname: editingNas.shortname,
                    type: editingNas.type,
                    ports: editingNas.ports,
                    secret: '********',
                    server: editingNas.server,
                    community: editingNas.community,
                    snmp_version: editingNas.snmp_version,
                    snmp_port: editingNas.snmp_port,
                    is_monitored: editingNas.is_monitored,
                    site_id: editingNas.site_id,
                    description: editingNas.description,
                    comment: editingNas.comment,
                    tags: editingNas.tags || [],
                    extra_data: (editingNas as { extra_data?: Record<string, unknown> }).extra_data || {},
                } as unknown as NasCreate : {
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
                    site_id: null,
                    tags: [],
                    extra_data: {}
                } as unknown as NasCreate}
                isEditing={!!editingNas}
                sites={sites}
                isSubmitting={isSubmitting}
            />

            <NasImportModal 
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                onSuccess={fetchNas}
            />

            <Modal
                isOpen={!!analyticsNas}
                onClose={() => setAnalyticsNas(null)}
                title={
                    <div className="flex items-center gap-4">
                        <div className="p-3 rounded-none bg-zinc-900 border border-zinc-800">
                            <Activity className="w-6 h-6 text-zinc-100" />
                        </div>
                        <div className="flex flex-col">
                            <span className="font-bold uppercase tracking-tight text-xl text-zinc-100">
                                Node Performance Intelligence
                            </span>
                            <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-widest mt-1">
                                Real-time operational analysis for {analyticsNas?.shortname || analyticsNas?.nasname}
                            </span>
                        </div>
                    </div>
                }
                size="xl"
            >
                {analyticsNas && (
                    <div className="p-6 space-y-6">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                            <MetricCard
                                title="Throughput"
                                value={`${(extractExtraData(analyticsNas).current_bandwidth_mbps as number || 0).toFixed(1)}`}
                                subValue="Mbps"
                                icon={<Activity className="w-4 h-4" />}
                                color="primary"
                                variant="compact"
                                className="bg-zinc-900 border-zinc-800"
                            />
                            <MetricCard
                                title="Active Load"
                                value={`${extractExtraData(analyticsNas).active_sessions || 0}`}
                                subValue="Sessions"
                                icon={<Router className="w-4 h-4" />}
                                color="success"
                                variant="compact"
                                className="bg-zinc-900 border-zinc-800"
                            />
                            <MetricCard
                                title="Latency"
                                value={`${healthMap[analyticsNas.id]?.latency_ms?.toFixed(0) || '--'}`}
                                subValue="ms Response"
                                icon={<Plus className="w-4 h-4" />}
                                color="warning"
                                variant="compact"
                                className="bg-zinc-900 border-zinc-800"
                            />
                            <MetricCard
                                title="Resources"
                                value={`${extractExtraData(analyticsNas).cpu_usage || 0}%`}
                                subValue={`RAM: ${extractExtraData(analyticsNas).memory_usage || 0}%`}
                                icon={<Download className="w-4 h-4" />}
                                color="info"
                                variant="compact"
                                className="bg-zinc-900 border-zinc-800"
                            />
                        </div>

                        <div className="h-[400px] border border-zinc-800 rounded-none bg-zinc-950 p-4">
                            <TrafficTrendChart 
                                nasIp={analyticsNas.nasname} 
                                title="Throughput Trend Analysis"
                                height={350} 
                            />
                        </div>

                        <div className="p-4 rounded-none bg-zinc-950 border border-zinc-800 flex items-start gap-3">
                            <div className="p-2 rounded-none bg-zinc-900 border border-zinc-800">
                                <Activity className="w-4 h-4 text-zinc-400" />
                            </div>
                            <div className="space-y-1">
                                <p className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider">Telemetry Context</p>
                                <p className="text-[10px] text-zinc-500 leading-relaxed font-medium uppercase tracking-tight">
                                    Performance metrics are synchronized via SNMP and REST API every 60 seconds. 
                                    Historical trends reflect data processed in the <span className="text-zinc-300 font-bold">CNIAP Core Telemetry Engine</span>.
                                </p>
                            </div>
                        </div>
                    </div>
                )}
            </Modal>
        </PageContainer>
    );
}
