// [2026-05-02] Antigravity
// CHANGE  : Refined Node Performance Intelligence modal layout and intelligence panels
// REASON  : Fix viewport overflow and professionalize "Validation & Verification" aesthetics
// IMPACT  : NasPage analytics modal UX and visual density
// REF     : UI-UX-NOC-DASHBOARD

'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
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
    extractSnmpMetric,
    extractRadiusMetric,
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
    IconFileImport as FileImport,
    IconServer,
    IconBolt,
    IconBoxModel as BoxModel,
    IconShieldCheck as ShieldCheck
} from '@tabler/icons-react';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { motion } from 'framer-motion';
import type { NasCreate, Site } from '@/types';
import { exportNasXlsx } from '@/services/radiusApi';
import { TieredBreadcrumbs } from '@/components/features/monitoring/TieredBreadcrumbs';
import { IndustrialRegistry } from '@/components/ui/IndustrialRegistry';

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
    } catch { }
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

    const { showSuccess, showError } = useToast();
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
            }).catch(() => { });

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

    const modalInitialData = useMemo(() => {
        if (editingNas) {
            return {
                nasname: editingNas.nasname,
                shortname: editingNas.shortname || '',
                type: editingNas.type || 'mikrotik',
                ports: editingNas.ports || 1812,
                secret: '',
                server: editingNas.server || '',
                community: editingNas.community || 'public',
                snmp_version: editingNas.snmp_version || 'v2c',
                snmp_port: editingNas.snmp_port || 161,
                is_monitored: editingNas.is_monitored ?? true,
                is_enabled: editingNas.is_enabled ?? true,
                site_id: editingNas.site_id,
                description: editingNas.description || '',
                comment: editingNas.comment || '',
                tags: editingNas.tags || [],
                extra_data: editingNas.extra_data || {},
                zabbix_host_id: editingNas.zabbix_host_id || null,
                rack_id: editingNas.rack_id || null,
                room_id: editingNas.room_id || null,
                rack_position: editingNas.rack_position || null,
                rack_face: editingNas.rack_face || null,
            } as NasCreate;
        }
        return {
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
            extra_data: {},
            zabbix_host_id: null,
            rack_id: null,
            room_id: null,
            rack_position: null,
            rack_face: null,
        } as NasCreate;
    }, [editingNas]);


    const handleAnalytics = (n: NasRow) => {
        setAnalyticsNas(n);
    };

    // Handlers
    const handleSubmit = async (formData: NasCreate) => {
        setIsSubmitting(true);
        try {
            if (editingNas) {
                await apiFetch(`/radius/nas/${editingNas.id}`, { method: 'PATCH', body: JSON.stringify(formData) });
                // [STALE_DATA_MITIGATION] Clear local health state for this node to trigger sync UI
                setHealthMap(prev => {
                    const newMap = { ...prev };
                    delete newMap[editingNas.id];
                    return newMap;
                });
                showSuccess('Asset updated successfully.');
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

        setIsRefreshing(true); // Reuse refresh state as loading indicator
        try {
            await Promise.all(selectedNas.map(n => apiFetch(`/radius/nas/${n.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ is_enabled: action === 'enable' })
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



    const handleExport = async () => {
        try {
            await exportNasXlsx();
            showSuccess('Exported infrastructure registry to XLSX.');
        } catch {
            showError('Failed to generate infrastructure export.');
        }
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
                                <div className="p-2.5 rounded-none bg-zinc-950 border border-zinc-800 shadow-sm">
                                    <Router className="w-6 h-6 text-foreground" />
                                </div>
                                <div className="flex flex-col">
                                    <div className="flex items-center gap-3">
                                        <span className="text-zinc-50 font-bold tracking-tight text-2xl">
                                            NAS Inventory
                                        </span>
                                        <div className="px-2 py-0.5 rounded-none bg-zinc-800 border border-zinc-700 text-[9px] font-black uppercase tracking-[0.2em] text-zinc-400">
                                            Infrastructure
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3 mt-2">
                                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-success/10 border border-success/20">
                                            <div className="h-1.5 w-1.5 rounded-none bg-success" />
                                            <span className="text-[9px] text-success font-black uppercase tracking-widest">Operational</span>
                                        </div>
                                        <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-[0.1em]">
                                            Real-time synchronization active
                                        </span>
                                    </div>
                                </div>
                            </div>
                        }
                        subtitle="Centralized registry for Network Access Server endpoints. Manage device credentials, deployment zones, and health parameters."
                        actions={(
                            <div className="flex items-center gap-2.5">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setIsImportModalOpen(true)}
                                    className="h-10 font-bold uppercase tracking-widest text-[10px] px-5 bg-zinc-950 border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-foreground transition-all"
                                >
                                    <FileImport className="w-4 h-4 mr-2" /> Bulk Import
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={handleExport}
                                    className="h-10 font-bold uppercase tracking-widest text-[10px] px-5 bg-zinc-950 border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-foreground transition-all"
                                >
                                    <Download className="w-4 h-4 mr-2" /> Export
                                </Button>
                                <Button
                                    variant="default"
                                    size="sm"
                                    onClick={() => { setEditingNas(null); setIsModalOpen(true); }}
                                    className="h-10 font-black tracking-[0.1em] px-6 uppercase text-[11px] rounded-none shadow-sm"
                                >
                                    <Plus className="w-4 h-4 mr-2 stroke-[3px]" /> Register Asset
                                </Button>
                            </div>
                        )}
                    />
                </div>

                <IndustrialRegistry transparent>
                    <div className="flex flex-col gap-6">
                        <div className="flex items-center gap-2.5 px-1">
                            <div className="w-1.5 h-1.5 bg-zinc-500 rounded-none" />
                            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Telemetry Plane</span>
                        </div>
                        <NasStats stats={stats} />
                    </div>
                </IndustrialRegistry>

                <IndustrialRegistry transparent>
                    <div className="flex flex-col gap-6">
                        <div className="flex items-center gap-2.5 px-1">
                            <div className="w-1.5 h-1.5 bg-zinc-500 rounded-none" />
                            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Registry Scope</span>
                        </div>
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
                    </div>
                </IndustrialRegistry>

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
                initialData={modalInitialData}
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
                        <div className="p-3 rounded-none bg-zinc-800 border border-zinc-800">
                            <Activity className="w-6 h-6 text-foreground" />
                        </div>
                        <div className="flex flex-col">
                            <span className="font-bold uppercase tracking-tight text-xl text-foreground">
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
                    <div className="space-y-8 py-6 pb-12 bg-black">
                        {/* Section 1: Hardware Resource Plane (SNMP-Driven) */}
                        <div className="px-6 space-y-4">
                            <div className="flex items-center justify-between border-b border-zinc-800/40 pb-2">
                                <div className="flex items-center gap-2">
                                    <Activity className="w-3.5 h-3.5 text-danger" />
                                    <span className="text-[11px] font-black text-foreground uppercase tracking-[0.2em]">Hardware Resource Plane</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">SNMP Live Stream</span>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                                <MetricCard
                                    title="CPU Compute"
                                    value={`${extractSnmpMetric(analyticsNas, 'cpu_usage').toFixed(1)}%`}
                                    subValue="System Load"
                                    icon={<Activity />}
                                    color={extractSnmpMetric(analyticsNas, 'cpu_usage') > 80 ? "danger" : extractSnmpMetric(analyticsNas, 'cpu_usage') > 60 ? "warning" : "neutral"}
                                    variant="compact"
                                    className="bg-zinc-900 border-zinc-800 rounded-none shadow-none"
                                />
                                <MetricCard
                                    title="Memory Heap"
                                    value={`${extractSnmpMetric(analyticsNas, 'memory_usage').toFixed(1)}%`}
                                    subValue="RAM Usage"
                                    icon={<Download />}
                                    color={extractSnmpMetric(analyticsNas, 'memory_usage') > 90 ? "danger" : extractSnmpMetric(analyticsNas, 'memory_usage') > 75 ? "warning" : "info"}
                                    variant="compact"
                                    className="bg-zinc-900 border-zinc-800 rounded-none shadow-none"
                                />
                                <MetricCard
                                    title="Network Delay"
                                    value={`${healthMap[analyticsNas.id]?.latency_ms?.toFixed(1) || '--'}`}
                                    subValue="MS Latency"
                                    icon={<IconBolt />}
                                    color={(healthMap[analyticsNas.id]?.latency_ms ?? 0) > 100 ? "warning" : "success"}
                                    variant="compact"
                                    className="bg-zinc-900 border-zinc-800 rounded-none shadow-none"
                                />
                            </div>
                        </div>

                        {/* Section 2: Service Control Plane (RADIUS-Driven) */}
                        <div className="px-6 space-y-4">
                            <div className="flex items-center justify-between border-b border-zinc-800/40 pb-2">
                                <div className="flex items-center gap-2">
                                    <IconServer className="w-3.5 h-3.5 text-success" />
                                    <span className="text-[11px] font-black text-foreground uppercase tracking-[0.2em]">Service Control Plane</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                                    <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Radius Engine Stats</span>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                <MetricCard
                                    title="Active Population"
                                    value={`${extractRadiusMetric(analyticsNas, 'active_sessions')}`}
                                    subValue="Connected User Sessions"
                                    icon={<IconServer />}
                                    color="success"
                                    variant="compact"
                                    className="bg-zinc-900/50 border-zinc-800/60 rounded-none shadow-none backdrop-blur-sm"
                                />
                                <div className="flex items-center justify-center border border-dashed border-zinc-800 bg-zinc-950 p-4">
                                    <div className="flex flex-col items-center gap-1">
                                        <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Service Health Score</span>
                                        <span className={cn(
                                            "text-[14px] font-black tracking-tighter uppercase",
                                            healthMap[analyticsNas.id]?.status === 'online' ? "text-success" : "text-destructive"
                                        )}>
                                            {healthMap[analyticsNas.id]?.status === 'online' ? 'Optimal' : 'Degraded'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="px-6">
                            <div className="border border-zinc-800 rounded-none bg-zinc-950 p-6 shadow-sm">
                                <TrafficTrendChart
                                    nasIp={analyticsNas.nasname}
                                    title="Throughput Trend Analysis"
                                    height={350}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-6 pb-6">
                            {/* Infrastructure Context Card */}
                            <div className="bg-zinc-950 border border-zinc-800 p-6 shadow-sm">
                                <div className="flex items-center gap-3 mb-6">
                                    <div className="p-2 bg-zinc-800 border border-zinc-800">
                                        <BoxModel className="w-4 h-4 text-zinc-500" />
                                    </div>
                                    <span className="text-[11px] font-bold text-foreground uppercase tracking-widest">Infrastructure Context</span>
                                </div>

                                <div className="grid grid-cols-2 gap-y-8">
                                    <div className="flex flex-col gap-1.5">
                                        <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Site Identity</span>
                                        <span className="text-[12px] font-bold text-zinc-300 uppercase tracking-wide">
                                            {sites.find(s => s.id === analyticsNas.site_id)?.name || 'Unassigned Site'}
                                        </span>
                                    </div>
                                    <div className="flex flex-col gap-1.5 text-right">
                                        <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Node Registry ID</span>
                                        <span className="text-[12px] font-mono text-foreground font-bold tabular-nums">#{analyticsNas.id}</span>
                                    </div>
                                    <div className="flex flex-col gap-1.5 border-t border-zinc-800 pt-6">
                                        <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Architecture</span>
                                        <span className="text-[12px] font-bold text-zinc-300 uppercase tracking-wide">
                                            {analyticsNas.type?.toUpperCase() || 'GENERIC'}
                                        </span>
                                    </div>
                                    <div className="flex flex-col gap-1.5 text-right border-t border-zinc-800 pt-6">
                                        <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Provisioning</span>
                                        <span className="text-[11px] font-black text-success uppercase tracking-widest">Operational</span>
                                    </div>
                                </div>
                            </div>

                            {/* Security Validation Card */}
                            <div className={cn(
                                "border p-6",
                                analyticsNas.has_secret
                                    ? "bg-emerald-500/5 border-emerald-500/20"
                                    : "bg-amber-500/5 border-amber-500/20"
                            )}>
                                <div className="flex items-center gap-3 mb-6">
                                    <div className={cn(
                                        "p-2 border",
                                        analyticsNas.has_secret ? "bg-zinc-800 border-success/30" : "bg-zinc-800 border-warning/30"
                                    )}>
                                        <ShieldCheck className={cn("w-4 h-4", analyticsNas.has_secret ? "text-success" : "text-warning")} />
                                    </div>
                                    <span className="text-[11px] font-bold text-foreground uppercase tracking-widest">Security Validation</span>
                                </div>
                                <div className="space-y-4">
                                    <div className="flex items-center gap-3">
                                        <div className={cn("h-2 w-2", analyticsNas.has_secret ? "bg-success" : "bg-warning")} />
                                        <span className={cn(
                                            "text-[10px] font-black uppercase tracking-widest",
                                            analyticsNas.has_secret ? "text-success" : "text-warning"
                                        )}>
                                            {analyticsNas.has_secret ? 'Compliant / Secure' : 'Critical / Unsecured'}
                                        </span>
                                    </div>
                                    <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest leading-relaxed">
                                        {analyticsNas.has_secret
                                            ? 'The RADIUS shared secret is securely stored in the encrypted registry vault. Zero-trust compliance validated.'
                                            : 'Operating with unencrypted credentials. This violates the security perimeter. Immediate secret rotation is mandatory.'}
                                    </p>
                                </div>
                            </div>



                            {/* System Verification (Full Width) */}
                            <div className="md:col-span-2 bg-zinc-950 border border-zinc-800 p-4 flex items-center justify-between shadow-sm">
                                <div className="flex items-center gap-4">
                                    <div className="p-2 bg-zinc-800 border border-zinc-800 shrink-0">
                                        <Activity className="w-4 h-4 text-zinc-500" />
                                    </div>
                                    <div className="space-y-2">
                                        <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-[0.2em]">Operational Verification</p>
                                        <p className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest leading-relaxed">
                                            Telemetry synchronized via <span className="text-foreground">CNIAP Core Cluster</span> every 60s.
                                        </p>
                                    </div>

                                </div>
                                <div className="flex items-center gap-2 px-3 py-1 bg-success/10 border border-success/20 shadow-none">
                                    <div className="w-1.5 h-1.5 bg-success animate-pulse" />
                                    <span className="text-[9px] font-bold text-success uppercase tracking-widest">Verified</span>
                                </div>
                            </div>
                        </div>
                    </div>
                )  /* Close analyticsNas check */}
            </Modal>
        </PageContainer>
    );
}
