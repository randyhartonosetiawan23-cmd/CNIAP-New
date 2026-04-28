'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - RADIUS Profile Management (Groups)
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Comprehensive management for RADIUS groups with:
 * - Bandwidth profile linking (MikroTik QoS)
 * - Device limits (Simultaneous-Use)
 * - Access scheduling (Login-Time)
 * - MikroTik extensions (Address lists, groups)
 * 
 * @module pages/radius-profiles
 * @author CNIAP Team
 */

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable } from '@/components/ui/DataTable';
import type { Column } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { Checkbox } from "@/components/ui/Checkbox";
import { MetricCard } from '@/components/ui/MetricCard';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { 
    getRadiusProfiles, 
    createRadiusProfile, 
    updateRadiusProfile, 
    deleteRadiusProfile 
} from '@/services/radiusApi';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/Card';
import { 
    Shield, 
    Plus, 
    Clock, 
    Activity, 
    Layers, 
    Cpu,
    Globe,
    Zap,
    Info
} from 'lucide-react';
import { motion } from 'framer-motion';
import type { RadiusProfile, RadiusProfileCreate, RadiusProfileUpdate, BandwidthProfile } from '@/types';
import { TieredBreadcrumbs } from '@/components/features/monitoring/TieredBreadcrumbs';

export default function RadiusProfilesPage() {
    const [profiles, setProfiles] = useState<RadiusProfile[]>([]);
    const [bwProfiles, setBwProfiles] = useState<BandwidthProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingProfile, setEditingProfile] = useState<RadiusProfile | null>(null);
    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

    // Form State
    const initialForm: RadiusProfileCreate = {
        name: '',
        description: '',
        tracking_mode: 'coarse',
        is_active: true,
        simultaneous_use: 1,
        session_timeout: null,
        schedule_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        schedule_start_time: '00:00',
        schedule_end_time: '23:59',
        mikrotik_address_list: null,
        mikrotik_group: null,
        bandwidth_profile_id: null,
        attributes: []
    };
    const [formData, setFormData] = useState<RadiusProfileCreate>(initialForm);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [pList, bList] = await Promise.all([
                getRadiusProfiles(),
                apiFetch<BandwidthProfile[] | { data: BandwidthProfile[] } | { items: BandwidthProfile[] }>(
                    '/billing/bandwidth-profiles'
                )
            ]);
            
            // Defensive handling for profile list
            if (Array.isArray(pList)) {
                setProfiles(pList);
            } else if (pList && typeof pList === 'object' && 'items' in pList) {
                setProfiles(
                    Array.isArray((pList as { items?: RadiusProfile[] }).items)
                        ? (pList as { items: RadiusProfile[] }).items
                        : []
                );
            } else {
                setProfiles([]);
            }

            // Defensive handling for bandwidth profiles
            const bwData = bList && typeof bList === 'object' && 'data' in bList ? bList.data : bList;
            setBwProfiles(Array.isArray(bwData) ? bwData : []);

        } catch (error) {
            console.error(error);
            showError("Fetch Failed", "Could not synchronize with core services.");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchData]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingProfile) {
                await updateRadiusProfile(editingProfile.id, formData as RadiusProfileUpdate);
                showSuccess("Profile Updated", `${formData.name} is now synchronized.`);
            } else {
                await createRadiusProfile(formData);
                showSuccess("Profile Created", `${formData.name} has been added to RADIUS.`);
            }
            setIsModalOpen(false);
            fetchData();
        } catch (error) {
            showError("Transaction Failed", (error as Error).message);
        }
    };

    const handleDelete = (profile: RadiusProfile) => {
        confirmDelete(
            profile.name,
            async () => {
                try {
                    await deleteRadiusProfile(profile.id);
                    showSuccess('Profile Removed', 'The group has been purged from radius tables.');
                    void fetchData();
                } catch (error) {
                    showError('Purge Failed', (error as Error).message);
                }
            },
            'This action will affect all assigned users and cannot be undone.'
        );
    };

    const openEdit = (profile: RadiusProfile) => {
        setEditingProfile(profile);
        setFormData({ ...profile });
        setIsModalOpen(true);
    };

    const metrics = useMemo(() => ({
        total: profiles.length,
        active: profiles.filter(p => p.is_active).length,
        withQos: profiles.filter(p => p.bandwidth_profile_id).length
    }), [profiles]);

    const columns: Column<RadiusProfile>[] = [
        {
            header: 'Profile Identity',
            cell: (p) => (
                <div className="flex items-center gap-4 group/item">
                    <div className="p-2.5 rounded-2xl bg-primary/10 border border-primary/20 text-primary group-hover/item:bg-primary/20 transition-all duration-300">
                        <Shield className="w-5 h-5 cniap-drop-glow" style={{ ["--cniap-glow" as never]: "6 182 212" }} />
                    </div>
                    <div>
                        <div className="font-black text-foreground group-hover/item:text-primary transition-colors tracking-tight uppercase text-xs">{p.name}</div>
                        <div className="text-[10px] text-muted-foreground/60 italic line-clamp-1 mt-0.5">{p.description || 'No system metadata provided'}</div>
                    </div>
                </div>
            )
        },
        {
            header: 'QoS Strategy',
            cell: (p) => {
                const bw = bwProfiles.find(b => b.id === p.bandwidth_profile_id);
                return bw ? (
                    <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-info/10 border border-info/20 w-fit">
                            <Zap className="w-3 h-3 text-info" />
                            <span className="text-[10px] font-black text-info uppercase tracking-widest">{bw.name}</span>
                        </div>
                        <span className="text-[9px] text-muted-foreground/50 font-mono tracking-tighter">
                            DL: {bw.download_limit_kbps}K / UL: {bw.upload_limit_kbps}K
                        </span>
                    </div>
                ) : (
                    <div className="flex items-center gap-1.5 text-muted-foreground/40 italic text-[10px]">
                        <Info className="w-3 h-3" />
                        <span>Best Effort (No Shaper)</span>
                    </div>
                );
            }
        },
        {
            header: 'Access Policy',
            cell: (p) => (
                <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 text-[10px] font-bold text-foreground/80">
                        <div className="p-1 rounded-md bg-warning/10 border border-warning/20">
                            <Layers className="w-3 h-3 text-warning" />
                        </div>
                        <span>{p.simultaneous_use || '∞'} Device Limit</span>
                    </div>
                    {p.schedule_start_time && (
                        <div className="flex items-center gap-2 text-[9px] text-muted-foreground/50 font-mono uppercase tracking-tight">
                            <Clock className="w-3 h-3" />
                            <span>{p.schedule_start_time} - {p.schedule_end_time}</span>
                        </div>
                    )}
                </div>
            )
        },
        {
            header: 'Vendor Extensions',
            cell: (p) => (
                <div className="flex flex-wrap gap-1.5">
                    {p.mikrotik_address_list && (
                        <div className="px-2 py-0.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[9px] font-black uppercase tracking-widest">
                            AL: {p.mikrotik_address_list}
                        </div>
                    )}
                    {p.mikrotik_group && (
                        <div className="px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-[9px] font-black uppercase tracking-widest">
                            GRP: {p.mikrotik_group}
                        </div>
                    )}
                    {!p.mikrotik_address_list && !p.mikrotik_group && <span className="text-[10px] text-muted-foreground/30 font-mono">- Standard Radius -</span>}
                </div>
            )
        },
        {
            header: 'Status',
            cell: (p) => (
                <div className="flex items-center gap-2">
                    <div
                        className={cn(
                            "w-1.5 h-1.5 rounded-full cniap-shadow-glow",
                            p.is_active ? "bg-emerald-500" : "bg-red-500"
                        )}
                        style={{ ["--cniap-glow" as never]: p.is_active ? "16 185 129" : "239 68 68" }}
                    />
                    <span className={cn(
                        "text-[10px] font-black uppercase tracking-widest",
                        p.is_active ? "text-emerald-500" : "text-red-500"
                    )}>
                        {p.is_active ? 'Active' : 'Disabled'}
                    </span>
                </div>
            )
        }
    ];

    const toggleDay = (day: string) => {
        const days = formData.schedule_days || [];
        if (days.includes(day)) {
            setFormData({ ...formData, schedule_days: days.filter(d => d !== day) });
        } else {
            setFormData({ ...formData, schedule_days: [...days, day] });
        }
    };

    const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const policyPreview = useMemo(() => {
        const attrs: Array<{ key: string; value: string }> = [];
        if (formData.simultaneous_use) attrs.push({ key: "Simultaneous-Use", value: String(formData.simultaneous_use) });
        if (formData.session_timeout) attrs.push({ key: "Session-Timeout", value: String(formData.session_timeout) });
        if (formData.mikrotik_group) attrs.push({ key: "Mikrotik-Group", value: formData.mikrotik_group });
        if (formData.mikrotik_address_list) attrs.push({ key: "Mikrotik-Address-List", value: formData.mikrotik_address_list });
        return attrs;
    }, [formData]);

    return (
        <PageContainer className="relative overflow-hidden">
            {/* Background Decorative Elements */}
            <div className="absolute top-[-10%] right-[-10%] w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
            <div className="absolute bottom-[-10%] left-[-10%] w-[400px] h-[400px] bg-indigo-500/5 rounded-full blur-[100px] pointer-events-none" />

            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="space-y-6"
            >
                <div className="flex flex-col gap-2 mb-4">
                    <TieredBreadcrumbs currentTier="global" />
                    <PageHeader
                    title={
                        <div className="flex items-center gap-3">
                            <span className="bg-clip-text text-transparent bg-linear-to-r from-white via-white to-primary/60 font-black tracking-tight drop-shadow-sm">
                                RADIUS Profiles
                            </span>
                            <div className="px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                                Policies
                            </div>
                        </div>
                    }
                    subtitle="Enterprise user groups with integrated QoS, security policies, and vendor-specific attributes."
                    icon={Layers}
                    breadcrumbs={[{ label: 'RADIUS' }, { label: 'Profiles' }]}
                    actions={
                        <Button 
                            variant="default" 
                            size="sm"
                            onClick={() => { setEditingProfile(null); setFormData(initialForm); setIsModalOpen(true); }}
                            className="bg-linear-to-r from-cyan-500 via-primary to-indigo-600 border-none shadow-[0_0_20px_rgba(6,182,212,0.3)] hover:shadow-[0_0_35px_rgba(6,182,212,0.5)] hover:scale-[1.05] active:scale-[0.98] transition-all duration-300 font-bold tracking-wide rounded-xl px-6"
                        >
                            <Plus className="w-5 h-5 mr-2 stroke-[3px]" /> NEW PROFILE
                        </Button>
                    }
                />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1, duration: 0.5 }}
                    >
                        <MetricCard 
                            title="Total Groups" 
                            value={metrics.total.toString()} 
                            icon={<Layers className="w-5 h-5" />} 
                            color="primary"
                            variant="compact"
                            loading={loading}
                        />
                    </motion.div>
                    <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2, duration: 0.5 }}
                    >
                        <MetricCard 
                            title="Policy Active" 
                            value={metrics.active.toString()} 
                            icon={<Activity className="w-5 h-5" />} 
                            color="success"
                            variant="compact"
                            loading={loading}
                        />
                    </motion.div>
                    <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3, duration: 0.5 }}
                    >
                        <MetricCard 
                            title="QoS Integrated" 
                            value={`${Math.round((metrics.withQos / (metrics.total || 1)) * 100)}%`} 
                            icon={<Zap className="w-5 h-5" />} 
                            color="warning"
                            variant="compact"
                            loading={loading}
                        />
                    </motion.div>
                </div>

                <Card className="p-0 overflow-hidden border border-white/[0.03] bg-surface-0/40 backdrop-blur-3xl shadow-2xl rounded-2xl ring-1 ring-white/5">
                    <div className="px-8 py-5 border-b border-white/5 flex items-center justify-between bg-surface-1/30 backdrop-blur-md relative">
                        <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-primary/10 border border-primary/20 shadow-glow-sm shadow-primary/5 transition-all hover:bg-primary/15 group cursor-default">
                             <span className="relative flex h-2.5 w-2.5">
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary shadow-[0_0_10px_rgba(34,211,238,0.4)]"></span>
                            </span>
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em] group-hover:tracking-[0.25em] transition-all">Policy Directory Active</span>
                        </div>
                    </div>

                    <div className="p-6">
                        <DataTable
                            title={<div className="flex items-center gap-3 text-lg font-black tracking-tight"><Shield className="w-5 h-5 text-primary cniap-drop-glow" style={{ ["--cniap-glow" as never]: "6 182 212" }} /> Profile Vault <span className="text-xs bg-white/10 px-2 py-1 rounded text-white/50">{profiles.length} RECORDS</span></div>}
                            data={profiles}
                            columns={columns}
                            loading={loading}
                            onRefresh={fetchData}
                            enableSearch
                            searchPlaceholder="Search by name or description..."
                            onEdit={openEdit}
                            onDelete={handleDelete}
                            density="normal"
                        />
                    </div>
                </Card>
            </motion.div>

            <Modal
                open={isModalOpen}
                onOpenChange={setIsModalOpen}
                title={editingProfile ? 'Edit RADIUS Profile' : 'Configure New Profile'}
                size="lg"
            >
                <form onSubmit={handleSubmit} className="space-y-6 max-h-[75vh] overflow-y-auto px-1 py-2">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                        <div className="space-y-6">
                            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-5">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2 mb-2">
                                    <Globe className="w-3.5 h-3.5" /> Identity & Scope
                                </h4>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Profile Name (Groupname)</label>
                                    <Input 
                                        required
                                        value={formData.name} 
                                        onChange={e => setFormData({...formData, name: e.target.value})} 
                                        placeholder="e.g. Students_Gold_20M"
                                        disabled={!!editingProfile}
                                        className="bg-black/20 border-white/5 h-10 text-sm font-bold tracking-tight px-4"
                                    />
                                    <p className="text-[9px] text-slate-500 italic ml-1">System identifier for RADIUS group mapping.</p>
                                </div>
                                <div className="space-y-2 pt-1">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Description</label>
                                    <Textarea 
                                        value={formData.description || ''} 
                                        onChange={e => setFormData({...formData, description: e.target.value})} 
                                        placeholder="Brief purpose of this profile..."
                                        rows={3}
                                        className="bg-black/20 border-white/5 text-xs p-3 leading-relaxed"
                                    />
                                </div>
                            </div>
                            
                            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-info flex items-center gap-2">
                                    <Zap className="w-3.5 h-3.5" /> QoS Policy
                                </h4>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Bandwidth Template</label>
                                    <Select 
                                        value={formData.bandwidth_profile_id?.toString() || 'none'} 
                                        onValueChange={v => setFormData({...formData, bandwidth_profile_id: v === 'none' ? null : parseInt(v)})}
                                    >
                                        <SelectTrigger className="bg-black/20 border-white/5 h-10 px-4">
                                            <SelectValue placeholder="Select a template..." />
                                        </SelectTrigger>
                                        <SelectContent className="bg-slate-900 border-white/10">
                                            <SelectItem value="none">Best Effort (Direct Access)</SelectItem>
                                            {bwProfiles.map(bw => (
                                                <SelectItem key={bw.id} value={bw.id.toString()}>
                                                    {bw.name} ({bw.download_limit_kbps}k / {bw.upload_limit_kbps}k)
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-6">
                            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-warning flex items-center gap-2">
                                    <Clock className="w-3.5 h-3.5" /> Access Control
                                </h4>

                                {/* Device Limit + Timeout */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Device Limit</label>
                                        <Input 
                                            type="number" 
                                            value={formData.simultaneous_use || ''} 
                                            onChange={e => setFormData({...formData, simultaneous_use: parseInt(e.target.value) || null})} 
                                            placeholder="∞"
                                            className="bg-black/20 border-white/5 h-9 text-center font-mono text-sm"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Timeout (s)</label>
                                        <Input 
                                            type="number" 
                                            value={formData.session_timeout || ''} 
                                            onChange={e => setFormData({...formData, session_timeout: parseInt(e.target.value) || null})} 
                                            placeholder="∞"
                                            className="bg-black/20 border-white/5 h-9 text-center font-mono text-sm"
                                        />
                                    </div>
                                </div>

                                {/* Allowed Days — forced single row via grid-cols-7 */}
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Operation Days</label>
                                    <div className="grid grid-cols-7 gap-1.5">
                                        {DAYS.map(day => (
                                            <button
                                                type="button"
                                                key={day}
                                                onClick={() => toggleDay(day)}
                                                title={day}
                                                className={cn(
                                                    "h-9 rounded-lg border text-[10px] font-black transition-all duration-200 flex items-center justify-center",
                                                    formData.schedule_days?.includes(day) 
                                                        ? 'bg-primary/20 border-primary/40 text-primary' 
                                                        : 'bg-black/20 border-white/5 text-slate-500 hover:border-white/15 hover:text-slate-300'
                                                )}
                                            >
                                                {day.substring(0, 1)}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Start / End Time */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Start</label>
                                        <Input 
                                            type="time" 
                                            value={formData.schedule_start_time || '00:00'} 
                                            onChange={e => setFormData({...formData, schedule_start_time: e.target.value})} 
                                            className="bg-black/20 border-white/5 h-9 font-mono text-xs text-center"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">End</label>
                                        <Input 
                                            type="time" 
                                            value={formData.schedule_end_time || '23:59'} 
                                            onChange={e => setFormData({...formData, schedule_end_time: e.target.value})} 
                                            className="bg-black/20 border-white/5 h-9 font-mono text-xs text-center"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Vendor Extensions */}
                            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-rose-500 flex items-center gap-2">
                                    <Cpu className="w-3.5 h-3.5" /> Vendor Extensions
                                </h4>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Address List</label>
                                        <Input 
                                            value={formData.mikrotik_address_list || ''} 
                                            onChange={e => setFormData({...formData, mikrotik_address_list: e.target.value || null})} 
                                            placeholder="e.g. STUDENTS"
                                            className="h-9 text-xs font-mono bg-black/20 border-white/5"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">User Group</label>
                                        <Input 
                                            value={formData.mikrotik_group || ''} 
                                            onChange={e => setFormData({...formData, mikrotik_group: e.target.value || null})} 
                                            placeholder="e.g. HOTSPOT"
                                            className="h-9 text-xs font-mono bg-black/20 border-white/5"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Policy Payload Preview */}
                    <div className="p-4 rounded-2xl bg-black/20 border border-white/5 relative overflow-hidden group/preview">
                        <div className="absolute top-0 right-0 p-4 opacity-[0.04] pointer-events-none group-hover/preview:opacity-[0.07] transition-opacity">
                            <Cpu className="w-14 h-14 text-primary" />
                        </div>
                        <div className="flex items-center gap-2.5 mb-4">
                            <div className="w-1 h-3.5 bg-primary rounded-full shadow-[0_0_6px_rgba(6,182,212,0.5)]" />
                            <p className="text-[10px] font-black text-primary uppercase tracking-[0.25em]">Policy Payload Preview</p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-2.5 text-[11px] font-mono relative z-10">
                            {policyPreview.length > 0 ? policyPreview.map((item) => (
                                <div key={item.key} className="flex justify-between items-center gap-4 border-b border-white/[0.04] pb-2">
                                    <span className="text-slate-500">{item.key}</span>
                                    <span className="text-primary font-black">{item.value}</span>
                                </div>
                            )) : <span className="text-slate-600 italic text-xs">No derived attributes yet.</span>}
                        </div>
                    </div>

                    {/* Footer action bar */}
                    <div className="flex items-center justify-between pt-4 border-t border-white/5">
                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                            <Checkbox 
                                id="active" 
                                checked={formData.is_active} 
                                onCheckedChange={v => setFormData({...formData, is_active: !!v})} 
                                className="border-white/20 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                            />
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Activate Immediately</span>
                        </label>
                        <div className="flex items-center gap-3">
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setIsModalOpen(false)}
                                className="h-9 px-5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-white"
                            >
                                Discard
                            </Button>
                            <Button 
                                type="submit"
                                className="h-9 px-6 bg-linear-to-r from-cyan-500 to-indigo-600 border-none text-white font-black text-[10px] tracking-[0.15em] uppercase rounded-lg hover:opacity-90 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-[0_0_20px_rgba(6,182,212,0.25)]"
                            >
                                {editingProfile ? 'Save Changes' : 'Commit Policy'}
                            </Button>
                        </div>
                    </div>
                </form>
            </Modal>
        </PageContainer>
    );
}
