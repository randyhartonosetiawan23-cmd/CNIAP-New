// [2026-05-19] randyhartonosetiawan23@mhs.politala.ac.id
// CHANGE  : Cleaned up unused React hooks and Carbon icons, defined PortalConfig interface.
// REASON  : User requirement to ensure zero linter errors and implement proper types for portalConfig state.
// IMPACT  : Vouchers Hub page layout and linter checks.
// REF     : none

'use client';

import React, { useEffect, useState, useCallback } from "react";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { DataTable } from "@/components/ui/DataTable";
import type { Column } from "@/components/ui/DataTable";
import { useToast } from "@/context/ToastContext";
import { apiFetch, apiPost, apiPut } from "@/lib/api-client";
import { Switch } from "@/components/ui/Switch";
import { getRadiusProfiles } from "@/services/radius-api";
import type { RadiusProfile } from "@/services/radius-api";
import { Modal } from "@/components/ui/Modal";
import { formatDistanceToNow } from "date-fns";
import { 
    Renew, 
    Time, 
    Ticket,
    Catalog,
    SettingsAdjust,
    Calendar,
    Layers,
    Printer,
    ChevronRight,
    Add,
    Tag
} from '@carbon/icons-react';
import { motion, AnimatePresence } from "framer-motion";

type HubTab = 'vouchers' | 'templates';

interface VoucherBatch {
    id: string;
    batch_id: string;
    template_name: string;
    count: number;
    created_at: string;
}

interface VoucherTemplate {
    id: number;
    name: string;
    description: string;
    session_timeout_minutes: number;
    simultaneous_use: number;
    price: number;
    radius_profile_id: number | null;
    radius_profile?: {
        name: string;
    };
}

interface PortalConfig {
    campus_name: string;
    welcome_message: string;
    logo_url: string;
    background_url: string;
    primary_color: string;
    terms_title: string;
    terms_content: string;
    terms_version: string;
    enable_voucher: boolean;
    enable_google_oauth: boolean;
    google_oauth_domain: string;
    enable_self_register: boolean;
    session_timeout_hours: number;
    enable_guest_access: boolean;
    guest_profile_group: string;
    guest_password: string;
    guest_bandwidth_limit_kbps: number | null;
    guest_upload_limit_kbps: number | null;
    guest_data_quota_mb: number | null;
    guest_time_quota_hours: number | null;
    enable_guest_cleanup: boolean;
    guest_retention_days: number;
}

export default function VouchersHubPage() {
    const { showSuccess, showError } = useToast();
    const [activeTab, setActiveTab] = useState<HubTab>('vouchers');
    const [isLoading, setIsLoading] = useState(true);

    // Vouchers State
    const [batches, setBatches] = useState<VoucherBatch[]>([]);
    const [templates, setTemplates] = useState<VoucherTemplate[]>([]);
    const [selectedTemplate, setSelectedTemplate] = useState<string>("");
    const [count, setCount] = useState<number>(10);
    const [isGenerating, setIsGenerating] = useState(false);
    const [portalConfig, setPortalConfig] = useState<PortalConfig | null>(null);
    const [isUpdatingConfig, setIsUpdatingConfig] = useState(false);

    // Templates State
    const [profiles, setProfiles] = useState<RadiusProfile[]>([]);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Create Template Form State
    const [newPlan, setNewPlan] = useState({
        name: "",
        description: "",
        price: 0,
        hours: 24,
        devices: 1,
        radius_profile_id: "none"
    });

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [batchRes, tplRes, profRes, portalConfigRes] = await Promise.all([
                apiFetch<VoucherBatch[]>('/hotspot/vouchers/batches'),
                apiFetch<VoucherTemplate[]>('/hotspot/templates'),
                getRadiusProfiles().catch(() => []),
                apiFetch<PortalConfig>('/hotspot/portal/config').catch(() => null)
            ]);
            const batchesWithId = (batchRes || []).map(b => ({ ...b, id: b.batch_id }));
            setBatches(batchesWithId);
            setTemplates(tplRes);
            setProfiles(profRes);
            if (portalConfigRes) {
                setPortalConfig(portalConfigRes);
            }
        } catch {
            showError("Sync Failed", "Could not synchronize voucher metadata with hotspot engine.");
        } finally {
            setIsLoading(false);
        }
    }, [showError]);

    const handleToggleVoucherAuth = async (enabled: boolean) => {
        if (!portalConfig) return;
        setIsUpdatingConfig(true);
        try {
            const updated = { ...portalConfig, enable_voucher: enabled };
            await apiPut('/hotspot/portal/config', updated);
            setPortalConfig(updated);
            showSuccess("Settings Synchronized", `Voucher authentication is now ${enabled ? 'enabled' : 'disabled'} globally.`);
        } catch {
            showError("Update Failed", "Could not sync voucher status changes with core engine.");
        } finally {
            setIsUpdatingConfig(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchData]);

    // ─── Voucher Generation Handlers ───────────────────────────────────────

    const handleGenerate = async () => {
        if (!selectedTemplate) {
            showError("Requirement Error", "A plan template must be selected.");
            return;
        }
        setIsGenerating(true);
        try {
            await apiPost('/hotspot/vouchers/generate', {
                template_id: parseInt(selectedTemplate),
                count: count
            });
            showSuccess("Orchestration Success", `Successfully generated ${count} access vouchers.`);
            void fetchData();
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Orchestration failed';
            showError("System Error", errorMessage);
        } finally {
            setIsGenerating(false);
        }
    };

    const handleDownload = (batchId: string) => {
        window.open(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/v1/hotspot/vouchers/batch/${batchId}/pdf`, '_blank');
    };

    // ─── Voucher Template Handlers ──────────────────────────────────────────

    const handleCreatePlan = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await apiPost('/hotspot/templates', {
                name: newPlan.name,
                description: newPlan.description,
                price: Number(newPlan.price),
                session_timeout_minutes: Number(newPlan.hours) * 60,
                simultaneous_use: Number(newPlan.devices),
                radius_profile_id: newPlan.radius_profile_id === 'none' ? null : parseInt(newPlan.radius_profile_id)
            });
            showSuccess("Provisioned", `New access plan '${newPlan.name}' has been activated.`);
            setIsCreateModalOpen(false);
            setNewPlan({
                name: "",
                description: "",
                price: 0,
                hours: 24,
                devices: 1,
                radius_profile_id: "none"
            });
            void fetchData();
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "Orchestration failed";
            showError("Creation Error", msg);
        } finally {
            setIsSaving(false);
        }
    };

    // ─── Vouchers History Table Columns ──────────────────────────────────────

    const voucherColumns: Column<VoucherBatch>[] = [
        {
            header: 'Generation Date',
            cell: (b) => (
                <div className="flex items-center gap-2">
                    <Calendar size={14} className="text-zinc-500" />
                    <span className="font-semibold text-zinc-300">{formatDistanceToNow(new Date(b.created_at), { addSuffix: true })}</span>
                </div>
            )
        },
        {
            header: 'Plan Template',
            cell: (b) => (
                <div className="flex items-center gap-2">
                    <Layers size={14} className="text-cyan-400" />
                    <span className="font-bold text-zinc-100">{b.template_name}</span>
                </div>
            )
        },
        {
            header: 'Quantity',
            cell: (b) => (
                <div className="flex items-center gap-2">
                    <Tag size={14} className="text-amber-400" />
                    <span className="font-bold text-zinc-300 font-mono">{b.count} Codes</span>
                </div>
            )
        },
        {
            header: 'Batch UUID',
            cell: (b) => (
                <code className="text-[10px] font-mono bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 rounded text-zinc-500">
                    {b.batch_id.substring(0, 13)}...
                </code>
            )
        },
        {
            header: 'Actions',
            cell: (b) => (
                <Button variant="secondary" size="sm" className="h-8 text-xs gap-2 rounded border border-zinc-800" onClick={() => handleDownload(b.batch_id)}>
                    <Printer size={14} /> Print PDF
                </Button>
            )
        }
    ];

    return (
        <PageContainer>
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-4"
            >
                {/* Unified Hotspot Header */}
                <PageHeader
                    title="Voucher Management Hub"
                    subtitle="Generate batch access codes, export printable PDF ticket slips, and define monetary pricing rules."
                    icon={Ticket}
                    actions={
                        <div className="flex gap-2">
                            {activeTab === 'templates' && (
                                <Button size="sm" className="h-8 text-[11px] font-bold rounded" onClick={() => setIsCreateModalOpen(true)}>
                                    <Add size={14} className="mr-1.5" /> Create Template
                                </Button>
                            )}
                            <Button 
                                variant="default" 
                                size="sm" 
                                className="h-8 text-[11px] font-bold rounded"
                                onClick={fetchData} 
                                isLoading={isLoading}
                            >
                                <Renew size={14} className="mr-1.5" /> Sync Data
                            </Button>
                        </div>
                    }
                />

                {/* Symmetrical Dark Tabs */}
                <div className="flex border-b border-zinc-800/60 bg-[#111113] p-1 rounded gap-1">
                    <button
                        onClick={() => setActiveTab('vouchers')}
                        className={`flex-1 py-2 text-xs font-black tracking-wider uppercase rounded transition-all flex items-center justify-center gap-2 ${
                            activeTab === 'vouchers' 
                                ? 'bg-zinc-800 text-white shadow-md' 
                                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/20'
                        }`}
                    >
                        <Ticket size={14} /> Batch Access Vouchers
                    </button>
                    <button
                        onClick={() => setActiveTab('templates')}
                        className={`flex-1 py-2 text-xs font-black tracking-wider uppercase rounded transition-all flex items-center justify-center gap-2 ${
                            activeTab === 'templates' 
                                ? 'bg-zinc-800 text-white shadow-md' 
                                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/20'
                        }`}
                    >
                        <Layers size={14} /> Voucher Templates
                    </button>
                </div>

                {/* Tab 1: Access Vouchers Dashboard */}
                {activeTab === 'vouchers' && (
                    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                        
                        {/* Generation Panel */}
                        <Card className="lg:col-span-1 h-fit p-6 bg-surface-1 border-zinc-800/50 rounded">
                            <div className="space-y-6">
                                <div>
                                    <h3 className="text-md font-bold flex items-center gap-2 text-zinc-100">
                                        <Ticket size={16} className="text-cyan-400" /> Generate Batch
                                    </h3>
                                    <p className="text-[11px] text-zinc-500 mt-1 leading-relaxed">Issue new random access tickets based on predefined billing rules.</p>
                                </div>

                                {portalConfig && (
                                    <div className="py-3 border-t border-b border-zinc-800/60 flex items-center justify-between">
                                        <div>
                                            <Label className="text-xs font-bold text-zinc-300">Voucher Portal Auth</Label>
                                            <p className="text-[9px] text-zinc-500">Allow login using voucher codes</p>
                                        </div>
                                        <Switch
                                            checked={portalConfig.enable_voucher}
                                            onCheckedChange={handleToggleVoucherAuth}
                                            disabled={isUpdatingConfig}
                                        />
                                    </div>
                                )}

                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <Label className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Plan Template</Label>
                                        <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
                                            <SelectTrigger className="bg-zinc-900 border-zinc-800 rounded text-zinc-200">
                                                <SelectValue placeholder="Select a plan..." />
                                            </SelectTrigger>
                                            <SelectContent className="bg-[#111113] border-zinc-800 rounded">
                                                {templates.map(t => (
                                                    <SelectItem key={t.id} value={String(t.id)} className="text-zinc-300 focus:bg-zinc-800">{t.name}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="space-y-2">
                                        <Label className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Quantity</Label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={500}
                                            value={count}
                                            className="bg-zinc-900 border-zinc-800 rounded font-mono text-zinc-200"
                                            onChange={(e) => setCount(parseInt(e.target.value))}
                                        />
                                        <p className="text-[9px] text-zinc-500 italic">Recommended limit 500 codes per generation batch.</p>
                                    </div>

                                    <Button 
                                        className="w-full font-bold rounded shadow-lg shadow-cyan-500/10" 
                                        onClick={handleGenerate} 
                                        isLoading={isGenerating}
                                    >
                                        Execute Batch Generation
                                    </Button>
                                </div>
                            </div>
                        </Card>

                        {/* Batch History Table */}
                        <div className="lg:col-span-3">
                            <Card className="p-0 overflow-hidden relative border border-zinc-800/50 bg-[#111113] rounded">
                                <DataTable
                                    title="Voucher Batch Catalog"
                                    data={batches}
                                    columns={voucherColumns}
                                    loading={isLoading}
                                    onRefresh={fetchData}
                                    emptyTitle="No generated voucher batches detected in this gateway."
                                />
                            </Card>
                        </div>
                    </div>
                )}

                {/* Tab 2: Voucher Templates Grid */}
                {activeTab === 'templates' && (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <AnimatePresence>
                                {templates.map((plan, index) => (
                                    <motion.div
                                        key={plan.id}
                                        initial={{ opacity: 0, y: 15 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: index * 0.04 }}
                                    >
                                        <Card className="relative group p-6 h-full flex flex-col bg-surface-1 border-zinc-800/60 hover:border-cyan-500/30 rounded transition-all">
                                            <div className="flex justify-between items-start mb-6">
                                                <div className="p-2 bg-cyan-500/5 rounded border border-cyan-500/10">
                                                    <Layers size={20} className="text-cyan-400" />
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-[9px] font-black text-zinc-500 uppercase tracking-widest mb-1">Pricing Rule</p>
                                                    <span className="text-lg font-black text-white">
                                                        {plan.price > 0 ? `Rp ${plan.price.toLocaleString()}` : 'FREE TRIAL'}
                                                    </span>
                                                </div>
                                            </div>

                                            <h3 className="text-sm font-bold text-zinc-100 mb-1">{plan.name}</h3>
                                            <p className="text-[11px] text-zinc-500 mb-5 line-clamp-2 min-h-[32px]">
                                                {plan.description || "Standard access rule template with hardware limit controls."}
                                            </p>

                                            <div className="space-y-2 mb-6 flex-1 text-[11px] font-mono">
                                                <div className="flex justify-between items-center p-2.5 rounded bg-zinc-900/60 border border-zinc-800/40">
                                                    <span className="flex items-center gap-1.5 text-zinc-500"><Time size={12} className="text-emerald-500" /> Validity Limit</span>
                                                    <span className="font-bold text-zinc-300">{plan.session_timeout_minutes} Mins</span>
                                                </div>
                                                <div className="flex justify-between items-center p-2.5 rounded bg-zinc-900/60 border border-zinc-800/40">
                                                    <span className="flex items-center gap-1.5 text-zinc-500"><Catalog size={12} className="text-cyan-500" /> Concurrency</span>
                                                    <span className="font-bold text-zinc-300">{plan.simultaneous_use} Device(s)</span>
                                                </div>
                                                <div className="flex justify-between items-center p-2.5 rounded bg-zinc-900/60 border border-zinc-800/40">
                                                    <span className="flex items-center gap-1.5 text-zinc-500"><SettingsAdjust size={12} className="text-purple-500" /> QoS Profile</span>
                                                    <span className="font-bold text-cyan-400 truncate max-w-[120px]">
                                                        {plan.radius_profile?.name || "Standard Profile"}
                                                    </span>
                                                </div>
                                            </div>

                                            <Button className="w-full text-xs font-bold rounded group/btn" variant="secondary">
                                                Active Policy <ChevronRight size={14} className="ml-1 group-hover/btn:translate-x-1 transition-transform" />
                                            </Button>
                                        </Card>
                                    </motion.div>
                                ))}
                            </AnimatePresence>
                        </div>

                        {!isLoading && templates.length === 0 && (
                            <div className="flex flex-col items-center justify-center h-64 border border-dashed border-zinc-800 rounded bg-zinc-900/10">
                                <Layers size={36} className="text-zinc-700 mb-3 opacity-20" />
                                <p className="text-zinc-500 text-xs font-semibold">No voucher templates detected in hotspot database.</p>
                                <Button variant="link" onClick={() => setIsCreateModalOpen(true)} className="mt-2 text-xs">Create your first template</Button>
                            </div>
                        )}
                    </div>
                )}

                {/* Create Template Modal */}
                <Modal
                    open={isCreateModalOpen}
                    onOpenChange={setIsCreateModalOpen}
                    title="Orchestrate New Voucher Template"
                    size="md"
                >
                    <form onSubmit={handleCreatePlan} className="space-y-4 pt-2">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Plan Identifier</Label>
                                <Input 
                                    placeholder="e.g. Voucher-5Hours" 
                                    value={newPlan.name}
                                    className="bg-zinc-900 border-zinc-800 rounded text-zinc-200"
                                    onChange={e => setNewPlan({...newPlan, name: e.target.value})}
                                    required 
                                />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Price Point (IDR)</Label>
                                <Input 
                                    type="number" 
                                    placeholder="5000" 
                                    value={newPlan.price}
                                    className="bg-zinc-900 border-zinc-800 rounded font-mono text-zinc-200"
                                    onChange={e => setNewPlan({...newPlan, price: parseInt(e.target.value)})}
                                    required 
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Validity Period (Hours)</Label>
                                <Input 
                                    type="number" 
                                    placeholder="5" 
                                    value={newPlan.hours}
                                    className="bg-zinc-900 border-zinc-800 rounded font-mono text-zinc-200"
                                    onChange={e => setNewPlan({...newPlan, hours: parseInt(e.target.value)})}
                                    required 
                                />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Simultaneous Devices</Label>
                                <Input 
                                    type="number" 
                                    value={newPlan.devices}
                                    className="bg-zinc-900 border-zinc-800 rounded font-mono text-zinc-200"
                                    onChange={e => setNewPlan({...newPlan, devices: parseInt(e.target.value)})}
                                    defaultValue={1} 
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-wider text-zinc-500">RADIUS QoS Group Policy</Label>
                            <Select 
                                value={newPlan.radius_profile_id} 
                                onValueChange={val => setNewPlan({...newPlan, radius_profile_id: val})}
                            >
                                <SelectTrigger className="bg-zinc-900 border-zinc-800 rounded text-zinc-200">
                                    <SelectValue placeholder="No Profile (Standard Best-Effort)" />
                                </SelectTrigger>
                                <SelectContent className="bg-[#111113] border-zinc-800 rounded">
                                    <SelectItem value="none" className="text-zinc-300 focus:bg-zinc-800">No Profile (Standard)</SelectItem>
                                    {profiles.map(p => (
                                        <SelectItem key={p.id} value={p.id.toString()} className="text-zinc-300 focus:bg-zinc-800">{p.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Description</Label>
                            <Input 
                                placeholder="Optional description for accounting tags..." 
                                value={newPlan.description}
                                className="bg-zinc-900 border-zinc-800 rounded text-zinc-200"
                                onChange={e => setNewPlan({...newPlan, description: e.target.value})}
                            />
                        </div>

                        <div className="flex gap-3 pt-4">
                            <Button type="button" variant="ghost" className="flex-1 rounded" onClick={() => setIsCreateModalOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" className="flex-1 rounded shadow-lg shadow-cyan-500/10" isLoading={isSaving}>
                                Orchestrate Plan
                            </Button>
                        </div>
                    </form>
                </Modal>

            </motion.div>
        </PageContainer>
    );
}
