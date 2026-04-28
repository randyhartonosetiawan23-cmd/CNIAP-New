'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - NAS Device Management
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Network Access Server (NAS) device registry with:
 * - Device registration and configuration
 * - SNMP monitoring integration
 * - Zabbix host linking
 * - Multi-vendor support (MikroTik, Cisco, Ubiquiti)
 * 
 * @module pages/nas
 * @author CNIAP Team
 */

import React, { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import type { Column } from '@/components/ui/DataTable';
import { DataTable } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { Checkbox } from "@/components/ui/Checkbox";
import { 
    Plus, Activity, Settings, Trash2, 
    Edit2, Cpu, Server, Router, 
    ShieldCheck, ShieldAlert, Layers, Shield,
    Zap, AlertCircle, Power, PowerOff, BarChart2
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { MetricCard } from '@/components/ui/MetricCard';
import { motion, AnimatePresence } from 'framer-motion';
import { TrafficTrendChart } from '@/components/widgets/analytics/TrafficTrendChart';
import type { Nas, NasCreate, NasUpdate, NasHealthResult } from '@/types';
import { TieredBreadcrumbs } from '@/components/features/monitoring/TieredBreadcrumbs';

/** API may include optional flags not yet on core `Nas` type */
type NasRow = Nas & { is_enabled?: boolean };

type NasListResponse = NasRow[] | { items: NasRow[] } | { data: NasRow[] };

interface NasHealthApiResponse {
    results?: NasHealthResult[];
}

// Enum-like options
const NAS_TYPES = [
    { label: 'MikroTik RouterOS', value: 'mikrotik' },
    { label: 'Cisco IOS', value: 'cisco' },
    { label: 'Ubiquiti UniFi', value: 'ubiquiti' },
    { label: 'Other/Generic', value: 'other' }
];

const SNMP_VERSIONS = [
    { label: 'v1', value: 'v1' },
    { label: 'v2c', value: 'v2c' },
    { label: 'v3', value: 'v3' }
];

export default function NasPage() {
    const [nasList, setNasList] = useState<NasRow[]>([]);
    const [healthMap, setHealthMap] = useState<Record<number, NasHealthResult>>({});
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingNas, setEditingNas] = useState<NasRow | null>(null);
    const [filterVendor, setFilterVendor] = useState<string>('all');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [checkingHealth, setCheckingHealth] = useState<number | null>(null);
    const [analyticsNas, setAnalyticsNas] = useState<NasRow | null>(null);
    const { showSuccess, showError, showInfo } = useToast();
    const { confirmDelete } = useConfirmAction();

    // Stats Calculation
    const stats = {
        total: nasList.length,
        monitored: nasList.filter(n => n.is_monitored).length,
        mikrotik: nasList.filter(n => n.type === 'mikrotik').length,
        security: nasList.length > 0 
            ? Math.round((nasList.filter(n => (n.secret || '').length >= 16).length / nasList.length) * 100)
            : 100
    };

    const filteredNasList = nasList.filter(n => filterVendor === 'all' || n.type === filterVendor);

    // Mock sparkline data for visual polish
    const mockSparkline = [35, 45, 38, 52, 48, 65, 60];

    // Form
    const initialForm: NasCreate = {
        nasname: '', shortname: '', type: 'mikrotik', secret: '',
        is_monitored: true, snmp_version: 'v2c', snmp_port: 161,
        ports: null, server: null, community: 'public', zabbix_host_id: null,
        description: null, comment: null, tags: [], extra_data: {},
        site_id: null, rack_id: null, room_id: null, rack_position: null, rack_face: 'front'
    };
    const [formData, setFormData] = useState<NasCreate>(initialForm);
    const [formError, setFormError] = useState<string>('');

    const isValidIpOrHostname = (value: string): boolean => {
        const v = value.trim();
        if (!v) return false;
        const ipv4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
        const hostname = /^(?=.{1,253}$)(?!-)[a-zA-Z0-9-]{1,63}(\.(?!-)[a-zA-Z0-9-]{1,63})*$/;
        return ipv4.test(v) || hostname.test(v);
    };

    const validateNasForm = (): string | null => {
        if (!isValidIpOrHostname(formData.nasname)) {
            return 'IP address/hostname NAS tidak valid.';
        }

        if (!editingNas && (!formData.secret || formData.secret.trim().length < 12)) {
            return 'RADIUS secret minimal 12 karakter untuk keamanan.';
        }

        if (editingNas && formData.secret && formData.secret.trim().length > 0 && formData.secret.trim().length < 12) {
            return 'RADIUS secret baru minimal 12 karakter.';
        }

        if (!Number.isInteger(formData.snmp_port) || formData.snmp_port < 1 || formData.snmp_port > 65535) {
            return 'SNMP port harus di rentang 1-65535.';
        }

        if (formData.is_monitored && (!formData.community || formData.community.trim().length === 0)) {
            return 'SNMP community wajib diisi saat monitoring diaktifkan.';
        }

        return null;
    };

    const fetchNas = useCallback(async () => {
        setLoading(true);
        try {
            const data = await apiFetch<NasListResponse>('/radius/nas');

            // Defensive handling for NAS list
            if (Array.isArray(data)) {
                setNasList(data);
            } else if (data && typeof data === 'object' && 'items' in data && Array.isArray(data.items)) {
                setNasList(data.items);
            } else if (data && typeof data === 'object' && 'data' in data && Array.isArray(data.data)) {
                setNasList(data.data);
            } else {
                setNasList([]);
            }

            // Background fetch health
            void apiFetch<NasHealthResult[] | NasHealthApiResponse>('/radius/nas/health')
                .then((res) => {
                    const healthData =
                        res && typeof res === 'object' && 'results' in res && Array.isArray(res.results)
                            ? res.results
                            : Array.isArray(res)
                              ? res
                              : [];
                    if (Array.isArray(healthData)) {
                        const map: Record<number, NasHealthResult> = {};
                        healthData.forEach((r) => {
                            if (r && typeof r === 'object' && 'nas_id' in r) {
                                map[r.nas_id] = r;
                            }
                        });
                        setHealthMap(map);
                    }
                })
                .catch(err => console.warn("Health poll failed", err));

        } catch {
            showError("Load Failed", "Could not fetch NAS list.");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchNas();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchNas]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSubmitting) return;

        const validationError = validateNasForm();
        if (validationError) {
            setFormError(validationError);
            showError('Validation Failed', validationError);
            return;
        }

        setFormError('');
        setIsSubmitting(true);
        try {
            if (editingNas) {
                // Sanitize payload: only include fields allowed by NasUpdate schema
                const allowedFields: (keyof NasUpdate)[] = [
                    'nasname', 'shortname', 'type', 'secret', 'ports', 'server', 
                    'community', 'snmp_version', 'snmp_port', 'zabbix_host_id', 
                    'is_monitored', 'description', 'comment', 'tags', 'extra_data', 
                    'site_id', 'rack_id', 'room_id', 'rack_position', 'rack_face'
                ];
                
                const payload: Partial<NasUpdate> = {};
                allowedFields.forEach(field => {
                    const value = formData[field as keyof NasCreate];
                    // IMPORTANT: If secret is masked (********), don't send it. 
                    // This is the most common cause of 422 errors during update.
                    if (field === 'secret') {
                        if (typeof value === 'string' && value !== '********' && value.length >= 8) {
                            payload.secret = value;
                        }
                    } else if (value !== undefined) {
                        (payload as Record<string, unknown>)[field] = value;
                    }
                });

                await apiFetch(`/radius/nas/${editingNas.id}`, { 
                    method: 'PATCH', 
                    body: JSON.stringify(payload) 
                });
                showSuccess("Updated", `NAS ${formData.shortname || formData.nasname} updated.`);
            } else {
                await apiFetch('/radius/nas', { method: 'POST', body: JSON.stringify(formData) });
                showSuccess("Registered", `NAS ${formData.shortname} created.`);
            }
            setIsModalOpen(false);
            void fetchNas();
        } catch (error) {
            const msg = (error as Error).message;
            showError("Operation Failed", msg);
            setFormError(msg);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = (nas: NasRow) => {
        confirmDelete(
            `NAS ${nas.nasname}`,
            async () => {
                showInfo("Deleting Asset", `Attempting to remove ${nas.nasname}...`);
                try {
                    await apiFetch(`/radius/nas/${nas.id}`, { method: 'DELETE' });
                    showSuccess('Deleted', `NAS ${nas.shortname || nas.nasname} has been successfully removed.`);
                    void fetchNas();
                } catch (error) {
                    const msg = (error as Error).message;
                    showError('Delete Failed', `Could not remove NAS: ${msg}`);
                }
            }
        );
    };

    const handleToggleEnable = async (nas: NasRow) => {
        try {
            // Note: nas.is_enabled is not in the type definition yet if we didn't update types.ts,
            // but we can pass it via PATCH. Wait, the API returns it now because we added it to NasRead.
            // Let's assume nas.is_enabled exists or default to true.
            const currentState = nas.is_enabled ?? true;
            await apiFetch(`/radius/nas/${nas.id}`, { 
                method: 'PATCH', 
                body: JSON.stringify({ is_enabled: !currentState }) 
            });
            showSuccess(currentState ? "NAS Disabled" : "NAS Enabled", `NAS ${nas.shortname || nas.nasname} has been ${currentState ? 'disabled' : 'enabled'}.`);
            void fetchNas();
        } catch (error) {
            const msg = (error as Error).message;
            showError('Toggle Failed', `Could not update NAS status: ${msg}`);
        }
    };


    const handleCheckHealth = async (nasId: number) => {
        setCheckingHealth(nasId);
        try {
            const result = await apiFetch<NasHealthResult>(`/radius/nas/${nasId}/health`);
            setHealthMap(prev => ({ ...prev, [nasId]: result }));
            if (result.status === 'online') {
                showSuccess("Asset Online", `${result.shortname || result.nasname} is reachable (${result.latency_ms?.toFixed(1)}ms)`);
            } else {
                showError("Asset Offline", `${result.shortname || result.nasname} is unreachable.`);
            }
        } catch {
            showError("Check Failed", "Could not reach device diagnostics.");
        } finally {
            setCheckingHealth(null);
        }
    };

    const openEdit = (nas: NasRow) => {
        setEditingNas(nas);
        setFormData({ ...nas, secret: '' }); // Don't show existing secret
        setFormError('');
        setIsModalOpen(true);
    };

    const VENDOR_ICONS: Record<string, React.ReactNode> = {
        mikrotik: <div className="p-2 rounded-lg bg-orange-500/10 border border-orange-500/20 shadow-[0_0_10px_rgba(249,115,22,0.1)]"><Activity className="w-4 h-4 text-orange-500" /></div>,
        cisco: <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/20 shadow-[0_0_10px_rgba(59,130,246,0.1)]"><ShieldCheck className="w-4 h-4 text-blue-500" /></div>,
        ubiquiti: <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20 shadow-[0_0_10px_rgba(6,182,212,0.1)]"><Layers className="w-4 h-4 text-cyan-500" /></div>,
        other: <div className="p-2 rounded-lg bg-slate-500/10 border border-slate-500/20"><Router className="w-4 h-4 text-slate-400" /></div>
    };

    const columns: Column<NasRow>[] = [
        {
            header: 'Device Identity',
            cell: (n) => (
                <div className="flex items-center gap-5 group py-1">
                    <div className="relative">
                        <div className="transition-transform duration-500 group-hover:scale-110 group-hover:rotate-3">
                            {VENDOR_ICONS[n.type] || VENDOR_ICONS.other}
                        </div>
                        {n.is_monitored && (
                            <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                                <span
                                    className={`relative inline-flex rounded-full h-3.5 w-3.5 border-2 border-[#0B0F1A] cniap-shadow-glow ${n.is_enabled === false ? 'bg-red-500' : 'bg-emerald-500'}`}
                                    style={{ ["--cniap-glow" as never]: n.is_enabled === false ? "239 68 68" : "16 185 129" }}
                                />
                            </span>
                        )}
                    </div>
                    <div className="space-y-1">
                        <div className="font-black text-foreground/90 group-hover:text-primary transition-colors tracking-tight">{n.shortname || n.nasname}</div>
                        <div className="flex items-center gap-2">
                            <span className="text-[9px] text-muted-foreground/40 font-black uppercase tracking-widest bg-white/5 px-1.5 py-0.5 rounded border border-white/5 group-hover:border-primary/20 group-hover:text-primary/60 transition-all">
                                {n.nasname}
                            </span>
                        </div>
                    </div>
                </div>
            )
        },
        { 
            header: 'Vendor / Type', 
            accessorKey: 'type', 
            cell: (n) => (
                <div className="flex flex-col">
                    <span className="capitalize text-sm font-medium text-foreground">{n.type}</span>
                    <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Infrastructure</span>
                </div>
            )
        },
        {
            header: 'Health & Telemetry',
            cell: (n) => (
                <div className="flex flex-col gap-1.5">
                    {n.is_monitored ? (
                        healthMap[n.id] ? (
                            <>
                                <div className="flex flex-col">
                                    <div className="flex items-center gap-2">
                                        <div
                                            className={cn(
                                                "w-2.5 h-2.5 rounded-full cniap-shadow-glow",
                                                healthMap[n.id].status === 'online' ? "bg-emerald-500" : "bg-red-500"
                                            )}
                                            style={{ ["--cniap-glow" as never]: healthMap[n.id].status === 'online' ? "16 185 129" : "239 68 68" }}
                                        />
                                        <span className={cn(
                                            "text-[10px] font-black uppercase tracking-widest",
                                            healthMap[n.id].status === 'online' ? "text-emerald-400" : "text-red-400"
                                        )}>
                                            {healthMap[n.id].status === 'online' ? 'System Live' : 'System Down'}
                                        </span>
                                    </div>
                                    <div className="flex flex-col gap-0.5 mt-1">
                                        {healthMap[n.id].status === 'online' ? (
                                            <div className="flex items-center gap-2 text-[9px] text-white/30 font-bold uppercase tracking-tighter">
                                                <Zap className="w-2.5 h-2.5 text-amber-500/50" />
                                                <span>{healthMap[n.id].latency_ms?.toFixed(1)}ms Latency</span>
                                                <span className="w-1 h-1 rounded-full bg-white/10" />
                                                <span>SNMP {n.snmp_version.toUpperCase()}</span>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col gap-1">
                                                <div className="flex items-center gap-2 text-[9px] text-red-400/50 font-bold uppercase tracking-tighter">
                                                    <AlertCircle className="w-2.5 h-2.5" />
                                                    <span>Connection Failed</span>
                                                </div>
                                                {healthMap[n.id].error && (
                                                    <div className="text-[8px] text-white/20 font-medium italic max-w-[150px] leading-tight truncate hover:whitespace-normal hover:overflow-visible hover:bg-black/40 hover:p-1 hover:rounded transition-all" title={healthMap[n.id].error || undefined}>
                                                        {healthMap[n.id].error}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-blue-500/50 cniap-shadow-glow" style={{ ["--cniap-glow" as never]: "59 130 246" }} />
                                <span className="text-[10px] font-bold text-white/20 uppercase tracking-wider italic">Probing...</span>
                            </div>
                        )
                    ) : (
                        <div className="flex items-center gap-2 opacity-40">
                            <div className="w-2 h-2 rounded-full bg-white/20" />
                            <span className="text-[10px] font-bold text-white/40 uppercase tracking-wider">Mon. Disabled</span>
                        </div>
                    )}
                </div>
            )
        },
        { 
            header: 'Community', 
            accessorKey: 'community', 
            cell: (n) => (
                <div className="flex items-center gap-2">
                    <div className="px-3 py-1 bg-white/5 rounded-lg border border-white/5 flex items-center gap-2 group/secret hover:bg-white/10 transition-colors cursor-default">
                        <Shield className="w-3 h-3 text-muted-foreground/40" />
                        <span className="font-black text-[10px] text-foreground/70 uppercase tracking-widest">{n.community}</span>
                    </div>
                </div>
            )
        },
        {
            header: 'Site / Location',
            cell: (n) => (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary/40" />
                    <span>{n.site_id ? `Site-${n.site_id}` : 'Default Site'}</span>
                </div>
            )
        }
    ];

    return (
        <PageContainer className="relative overflow-hidden">
            {/* Background Decorative Elements */}
            <div className="absolute top-[-10%] right-[-10%] w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
            <div className="absolute bottom-[-10%] left-[-10%] w-[400px] h-[400px] bg-indigo-500/5 rounded-full blur-[100px] pointer-events-none" />

            <div className="flex flex-col gap-2 mb-4">
                <TieredBreadcrumbs currentTier="global" />
                <PageHeader
                title={
                    <div className="flex items-center gap-3">
                        <span className="bg-clip-text text-transparent bg-linear-to-r from-white via-white to-primary/60 font-black tracking-tight drop-shadow-sm">
                            NAS Inventory
                        </span>
                        <div className="px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                            Registry
                        </div>
                    </div>
                }
                subtitle={
                    <div className="flex flex-col gap-1.5">
                        <span className="max-w-3xl">High-performance Network Access Server registry for RADIUS authentication and edge security.</span>
                        <div className="flex items-center gap-2">
                             <span className="relative flex h-1.5 w-1.5 mr-1.5">
                                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500 cniap-shadow-glow" style={{ ["--cniap-glow" as never]: "16 185 129" }} />
                            </span>
                             <span className="text-[9px] text-emerald-500/70 font-black uppercase tracking-[0.25em]">Orchestration Engine Active</span>
                        </div>
                    </div>
                }
                icon={Server}
                actions={
                    <Button 
                        variant="default" 
                        className="bg-linear-to-r from-cyan-500 via-primary to-indigo-600 border-none shadow-[0_0_20px_rgba(6,182,212,0.3)] hover:shadow-[0_0_35px_rgba(6,182,212,0.5)] hover:scale-[1.05] active:scale-[0.98] transition-all duration-300 font-bold tracking-wide rounded-xl px-6" 
                        onClick={() => { setEditingNas(null); setFormData(initialForm); setFormError(''); setIsModalOpen(true); }}
                    >
                        <Plus className="w-5 h-5 mr-2 stroke-[3px]" /> REGISTER DEVICE
                    </Button>
                }
            />
            </div>

            {/* Quick Stats Dashboard */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <MetricCard 
                    title="Total Devices" 
                    value={stats.total} 
                    icon={<Server />} 
                    color="primary"
                    variant="compact"
                    loading={loading}
                    sparklineData={mockSparkline}
                />
                <MetricCard 
                    title="Active Polling" 
                    value={stats.monitored} 
                    subValue={`${Math.round((stats.monitored / (stats.total || 1)) * 100)}% coverage`}
                    icon={<Activity />} 
                    color="success"
                    variant="compact"
                    loading={loading}
                    sparklineData={[20, 30, 25, 40, 35, 50, 45]}
                />
                <MetricCard 
                    title="MikroTik Nodes" 
                    value={stats.mikrotik} 
                    icon={<Cpu />} 
                    color="info"
                    variant="compact"
                    loading={loading}
                    sparklineData={[10, 15, 12, 20, 18, 25, 22]}
                />
                <MetricCard 
                    title="Security Health" 
                    value={`${stats.security}%`} 
                    subValue="Secret Entropy"
                    icon={<ShieldCheck />} 
                    color={stats.security > 80 ? "success" : stats.security > 50 ? "warning" : "danger"}
                    variant="compact"
                    loading={loading}
                    sparklineData={[90, 95, 92, 98, 96, 100, 100]}
                />
            </div>

            <div className="mb-8" />

            <Card className="p-0 overflow-hidden border border-white/[0.03] bg-surface-0/40 backdrop-blur-3xl shadow-2xl rounded-2xl ring-1 ring-white/5">
                <div className="px-8 py-5 border-b border-white/5 flex items-center justify-between bg-surface-1/30 backdrop-blur-md relative">
                    <div className="flex items-center gap-8">
                        <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 shadow-glow-sm shadow-emerald-500/5 transition-all hover:bg-emerald-500/15 group cursor-default">
                            <span className="relative flex h-1.5 w-1.5 mr-1.5">
                                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500 cniap-shadow-glow" style={{ ["--cniap-glow" as never]: "16 185 129" }} />
                            </span>
                            <span className="text-[10px] font-black text-emerald-500 uppercase tracking-[0.2em] group-hover:tracking-[0.25em] transition-all">Orchestration Active</span>
                        </div>
                        
                        <div className="h-6 w-px bg-white/10" />
                        
                        <div className="flex items-center gap-1.5 bg-black/20 p-1.5 rounded-2xl border border-white/5 shadow-inner">
                            {['all', 'mikrotik', 'cisco', 'ubiquiti'].map(v => (
                                <button
                                    key={v}
                                    onClick={() => setFilterVendor(v)}
                                    className={`px-5 py-2 text-[10px] font-black uppercase tracking-[0.15em] rounded-xl transition-all duration-500 ${filterVendor === v ? 'bg-primary text-primary-foreground shadow-glow-primary scale-[1.05]' : 'text-muted-foreground/40 hover:text-foreground hover:bg-white/5'}`}
                                >
                                    {v}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <AnimatePresence mode="wait">
                    <motion.div
                        key={filterVendor}
                        initial={{ opacity: 0, x: -15 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 15 }}
                        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                        className="p-6"
                    >
                        <DataTable
                            title={<div className="flex items-center gap-3 text-lg font-black tracking-tight"><Activity className="w-5 h-5 text-primary drop-shadow-[0_0_8px_rgba(6,182,212,0.4)]" /> Infrastructure Vault</div>}
                            data={filteredNasList}
                            columns={columns}
                            loading={loading}
                            onRefresh={fetchNas}
                            enableSearch
                            searchPlaceholder="Enter device IP, identity or community string..."
                            actions={(n: NasRow) => (
                                <div className="flex items-center gap-1">
                                    <button 
                                        onClick={() => handleCheckHealth(n.id)}
                                        disabled={checkingHealth === n.id}
                                        className={cn(
                                            "p-2 hover:bg-white/10 rounded-lg transition-all text-white/40 hover:text-blue-400",
                                            checkingHealth === n.id && "animate-spin text-blue-400 bg-white/10"
                                        )}
                                        title="Check Health"
                                    >
                                        <Activity size={14} />
                                    </button>
                                    <button 
                                        onClick={() => setAnalyticsNas(n)}
                                        className="p-2 hover:bg-white/10 rounded-lg transition-all text-white/40 hover:text-indigo-400"
                                        title="Traffic Analytics"
                                    >
                                        <BarChart2 size={14} />
                                    </button>
                                    <button 
                                        onClick={() => handleToggleEnable(n)}
                                        className={cn("p-2 hover:bg-white/10 rounded-lg transition-all text-white/40", n.is_enabled === false ? "hover:text-emerald-500" : "hover:text-amber-500")}
                                        title={n.is_enabled === false ? "Enable Asset" : "Disable Asset"}
                                    >
                                        {n.is_enabled === false ? <Power size={14} /> : <PowerOff size={14} />}
                                    </button>
                                    <button 
                                        onClick={() => openEdit(n)}
                                        className="p-2 hover:bg-white/10 rounded-lg transition-all text-white/40 hover:text-primary"
                                        title="Edit Asset"
                                    >
                                        <Edit2 size={14} />
                                    </button>
                                    <button 
                                        onClick={() => handleDelete(n)}
                                        className="p-2 hover:bg-red-500/10 rounded-lg transition-all text-white/40 hover:text-red-500"
                                        title="Remove Asset"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            )}
                            emptyIcon={<Server className="w-20 h-20 opacity-10 mb-4" />}
                            emptyTitle="No Infrastructure Detected"
                            emptyDescription="The orchestration layer has no active NAS registrations. Add your first device to begin monitoring."
                        />
                    </motion.div>
                </AnimatePresence>
            </Card>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingNas ? 'Modify Infrastructure Asset' : 'Register New NAS Device'}
                subtitle="Configure Network Access Server parameters for secure RADIUS orchestration."
                size="lg"
            >
                <form onSubmit={handleSubmit} className="space-y-6 max-h-[70vh] overflow-y-auto px-2 pb-2">
                    {formError && (
                        <motion.div 
                            initial={{ opacity: 0, height: 0 }} 
                            animate={{ opacity: 1, height: 'auto' }} 
                            className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-xs font-black uppercase tracking-widest text-danger shadow-[0_0_15px_rgba(239,68,68,0.2)] flex items-center gap-3"
                        >
                            <ShieldAlert className="w-5 h-5 shrink-0" />
                            {formError}
                        </motion.div>
                    )}

                    {/* Section: Identity */}
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2 mb-2">
                            <Router className="w-3.5 h-3.5" /> Asset Identity
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">IP Address / Endpoint</label>
                                <Input
                                    value={formData.nasname}
                                    onChange={(e) => setFormData({ ...formData, nasname: e.target.value })}
                                    placeholder="e.g. 10.0.0.1"
                                    required
                                    className={cn("bg-black/20 h-11 text-sm font-bold tracking-tight", !formData.nasname || isValidIpOrHostname(formData.nasname) ? 'border-white/5' : 'border-danger/60 shadow-[0_0_10px_rgba(239,68,68,0.2)]')}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Short Alias</label>
                                <Input
                                    value={formData.shortname || ''}
                                    onChange={(e) => setFormData({ ...formData, shortname: e.target.value })}
                                    placeholder="e.g. edge-r01"
                                    className="bg-black/20 border-white/5 h-11 text-sm font-bold tracking-tight"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Section: Security */}
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-500 flex items-center gap-2 mb-2">
                            <ShieldCheck className="w-3.5 h-3.5" /> Security Protocol
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2.5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Infrastructure Vendor</label>
                                <div className="grid grid-cols-2 gap-2">
                                    {NAS_TYPES.map(t => {
                                        const Icon = t.value === 'mikrotik' ? Activity : t.value === 'cisco' ? ShieldCheck : t.value === 'ubiquiti' ? Layers : Router;
                                        return (
                                            <button
                                                type="button"
                                                key={t.value}
                                                onClick={() => setFormData({ ...formData, type: t.value })}
                                                className={cn(
                                                    "flex items-center gap-2 px-3 py-2.5 text-[10px] font-black uppercase tracking-widest rounded-xl border transition-all duration-300",
                                                    formData.type === t.value 
                                                        ? 'bg-primary/20 border-primary/40 text-primary shadow-glow-sm shadow-primary/20' 
                                                        : 'bg-black/20 border-white/5 text-slate-500 hover:border-white/10 hover:text-slate-300'
                                                )}
                                            >
                                                <Icon className="w-3.5 h-3.5" />
                                                {t.label.split(' ')[0]}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">RADIUS Shared Secret</label>
                                <Input
                                    type="password"
                                    value={formData.secret || ''}
                                    onChange={(e) => setFormData({ ...formData, secret: e.target.value })}
                                    placeholder={editingNas ? "••••••••••••" : "Min 12 characters"}
                                    required={!editingNas}
                                    className={cn("bg-black/20 h-11 text-sm font-bold tracking-tight", formData.secret && formData.secret.length < 12 ? 'border-danger/60 shadow-[0_0_10px_rgba(239,68,68,0.2)]' : 'border-white/5')}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Section: Telemetry */}
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4 relative overflow-hidden group/telemetry">
                        <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none group-hover/telemetry:opacity-10 transition-opacity">
                            <Settings className="w-16 h-16 text-primary" />
                        </div>
                        <div className="flex items-center justify-between relative z-10">
                            <h4 className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-info">
                                <Settings className="w-3.5 h-3.5" /> Telemetry &amp; SNMP
                            </h4>
                            <div className="flex items-center gap-3">
                                <Checkbox
                                    id="monitor"
                                    checked={formData.is_monitored}
                                    onCheckedChange={(c) => setFormData({ ...formData, is_monitored: c as boolean })}
                                    className="border-white/20 data-[state=checked]:bg-info data-[state=checked]:border-info"
                                />
                                <label htmlFor="monitor" className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter cursor-pointer select-none">Enable Polling</label>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 relative z-10">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Community</label>
                                <Input
                                    value={formData.community || ''}
                                    onChange={(e) => setFormData({ ...formData, community: e.target.value })}
                                    placeholder="e.g. public"
                                    className="bg-black/20 border-white/5 h-10 text-xs font-mono"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Port</label>
                                <Input
                                    type="number"
                                    value={formData.snmp_port}
                                    onChange={(e) => {
                                        const port = parseInt(e.target.value, 10);
                                        setFormData({ ...formData, snmp_port: isNaN(port) ? 0 : port });
                                    }}
                                    className="bg-black/20 border-white/5 h-10 text-xs font-mono"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Version</label>
                                <Select value={formData.snmp_version} onValueChange={(val) => setFormData({ ...formData, snmp_version: val })}>
                                    <SelectTrigger className="bg-black/20 border-white/5 h-10 text-xs">
                                        <SelectValue placeholder="Select" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-slate-900 border-white/10">
                                        {SNMP_VERSIONS.map(v => <SelectItem key={v.value} value={v.value}>{v.label}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-white/5">
                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                            <Checkbox
                                id="monitor"
                                checked={formData.is_monitored}
                                onCheckedChange={(c) => setFormData({ ...formData, is_monitored: c as boolean })}
                                className="border-white/20 data-[state=checked]:bg-info data-[state=checked]:border-info"
                            />
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Enable SNMP Polling</span>
                        </label>
                        <div className="flex items-center gap-3">
                            <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)} disabled={isSubmitting}
                                className="h-9 px-5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-white">
                                Discard
                            </Button>
                            <Button 
                                type="submit" 
                                className="h-9 px-6 bg-linear-to-r from-cyan-500 to-indigo-600 border-none text-white font-black text-[10px] tracking-[0.15em] uppercase rounded-lg hover:opacity-90 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-[0_0_20px_rgba(6,182,212,0.25)]" 
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? (
                                    <div className="flex items-center gap-2">
                                        <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                                        <span>Syncing...</span>
                                    </div>
                                ) : (
                                    editingNas ? 'Update Asset' : 'Commit Config'
                                )}
                            </Button>
                        </div>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={!!analyticsNas}
                onClose={() => setAnalyticsNas(null)}
                title={analyticsNas ? `Traffic Analytics: ${analyticsNas.shortname || analyticsNas.nasname}` : 'Analytics'}
                subtitle="Historical traffic consumption and active sessions."
                size="xl"
            >
                {analyticsNas && (
                    <div className="p-4 h-[500px]">
                        <TrafficTrendChart 
                            nasIp={analyticsNas.nasname} 
                            title="NAS Network Traffic"
                            height={350} 
                        />
                    </div>
                )}
            </Modal>
        </PageContainer>
    );
}
