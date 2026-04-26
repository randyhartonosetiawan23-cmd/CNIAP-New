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
import { StatusBadge } from '@/components/ui/StatusBadge';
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
import { 
    Shield, 
    Plus, 
    Clock, 
    Activity, 
    Layers, 
    Cpu,
    Globe,
    Zap
} from 'lucide-react';
import { motion } from 'framer-motion';
import type { RadiusProfile, RadiusProfileCreate, RadiusProfileUpdate, BandwidthProfile } from '@/types';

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
                apiFetch<BandwidthProfile[]>('/billing/bandwidth-profiles')
            ]);
            setProfiles(pList || []);
            setBwProfiles(bList || []);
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
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-[rgba(6,182,212,0.1)] border border-[rgba(6,182,212,0.2)] text-primary">
                        <Shield className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="font-bold text-foreground">{p.name}</div>
                        <div className="text-xs text-muted-foreground italic line-clamp-1">{p.description || 'No description provided'}</div>
                    </div>
                </div>
            )
        },
        {
            header: 'QoS Strategy',
            cell: (p) => {
                const bw = bwProfiles.find(b => b.id === p.bandwidth_profile_id);
                return bw ? (
                    <div className="flex flex-col gap-0.5">
                        <StatusBadge status="info" label={bw.name} size="sm" />
                        <span className="text-[10px] text-muted-foreground font-mono">
                            ↓{bw.download_limit_kbps}k / ↑{bw.upload_limit_kbps}k
                        </span>
                    </div>
                ) : (
                    <span className="text-xs text-muted-foreground italic">Best Effort</span>
                );
            }
        },
        {
            header: 'Access Policy',
            cell: (p) => (
                <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 text-xs text-foreground">
                        <Layers className="w-3.5 h-3.5 text-warning" />
                        <span>{p.simultaneous_use || '∞'} Session(s)</span>
                    </div>
                    {p.schedule_start_time && (
                        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{p.schedule_start_time} - {p.schedule_end_time}</span>
                        </div>
                    )}
                </div>
            )
        },
        {
            header: 'Vendor Extensions',
            cell: (p) => (
                <div className="flex flex-wrap gap-1">
                    {p.mikrotik_address_list && (
                        <StatusBadge status="warning" label={`AL: ${p.mikrotik_address_list}`} size="sm" className="text-[9px]" />
                    )}
                    {p.mikrotik_group && (
                        <StatusBadge status="success" label={`Grp: ${p.mikrotik_group}`} size="sm" className="text-[9px]" />
                    )}
                    {!p.mikrotik_address_list && !p.mikrotik_group && <span className="text-xs text-muted-foreground">-</span>}
                </div>
            )
        },
        {
            header: 'Status',
            cell: (p) => <StatusBadge status={p.is_active ? 'success' : 'destructive'} label={p.is_active ? 'Active' : 'Disabled'} pulse={p.is_active} />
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
        <PageContainer>
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
            >
                <PageHeader
                    title="RADIUS Profiles"
                    subtitle="Enterprise user groups with integrated QoS, security policies, and vendor-specific attributes."
                    icon={Layers}
                    breadcrumbs={[{ label: 'RADIUS' }, { label: 'Profiles' }]}
                    actions={
                        <Button 
                            variant="default" 
                            onClick={() => { setEditingProfile(null); setFormData(initialForm); setIsModalOpen(true); }}
                            className="shadow-xl shadow-[rgba(6,182,212,0.2)] font-black uppercase tracking-widest text-[10px]"
                        >
                            <Plus className="w-4 h-4 mr-2" /> New Profile
                        </Button>
                    }
                />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <MetricCard 
                        title="Total Groups" 
                        value={metrics.total.toString()} 
                        icon={<Layers className="w-5 h-5 text-primary" />} 
                        className="bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)]"
                    />
                    <MetricCard 
                        title="Policy Active" 
                        value={metrics.active.toString()} 
                        icon={<Activity className="w-5 h-5 text-success" />} 
                        className="bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)]"
                    />
                    <MetricCard 
                        title="QoS Integrated" 
                        value={`${Math.round((metrics.withQos / metrics.total || 0) * 100)}%`} 
                        icon={<Zap className="w-5 h-5 text-warning" />} 
                        className="bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)]"
                    />
                </div>

                <div className="glass-card border-[rgba(255,255,255,0.05)] overflow-hidden rounded-2xl">
                    <DataTable
                        title="Policy Directory"
                        data={profiles}
                        columns={columns}
                        loading={loading}
                        onRefresh={fetchData}
                        enableSearch
                        onEdit={openEdit}
                        onDelete={handleDelete}
                    />
                </div>
            </motion.div>

            <Modal
                open={isModalOpen}
                onOpenChange={setIsModalOpen}
                title={editingProfile ? 'Edit RADIUS Profile' : 'Configure New Profile'}
                size="lg"
            >
                <form onSubmit={handleSubmit} className="space-y-6 max-h-[70vh] overflow-y-auto px-1">
                    <div className="grid grid-cols-2 gap-6">
                        <div className="space-y-4">
                            <h4 className="text-xs font-bold uppercase tracking-widest text-primary flex items-center gap-2">
                                <Globe className="w-3.5 h-3.5" /> Identity & Scope
                            </h4>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-foreground">Profile Name (Groupname)</label>
                                <Input 
                                    required
                                    value={formData.name} 
                                    onChange={e => setFormData({...formData, name: e.target.value})} 
                                    placeholder="e.g. Students_Gold_20M"
                                    disabled={!!editingProfile}
                                />
                                <p className="text-[10px] text-muted-foreground italic">Alphanumeric, underscores, and dots only.</p>
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-foreground">Description</label>
                                <Textarea 
                                    value={formData.description || ''} 
                                    onChange={e => setFormData({...formData, description: e.target.value})} 
                                    placeholder="Brief purpose of this profile..."
                                    rows={2}
                                />
                            </div>
                            
                            <h4 className="text-xs font-bold uppercase tracking-widest text-warning flex items-center gap-2 pt-2">
                                <Zap className="w-3.5 h-3.5" /> QoS Policy
                            </h4>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-foreground">Bandwidth Template</label>
                                <Select 
                                    value={formData.bandwidth_profile_id?.toString() || 'none'} 
                                    onValueChange={v => setFormData({...formData, bandwidth_profile_id: v === 'none' ? null : parseInt(v)})}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select a template..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">Best Effort (Direct Access)</SelectItem>
                                        {bwProfiles.map(bw => (
                                            <SelectItem key={bw.id} value={bw.id.toString()}>
                                                {bw.name} ({bw.download_limit_kbps}kbps / {bw.upload_limit_kbps}kbps)
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <h4 className="text-xs font-bold uppercase tracking-widest text-success flex items-center gap-2">
                                <Clock className="w-3.5 h-3.5" /> Access Control
                            </h4>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-foreground">Device Limit</label>
                                    <Input 
                                        type="number" 
                                        value={formData.simultaneous_use || ''} 
                                        onChange={e => setFormData({...formData, simultaneous_use: parseInt(e.target.value) || null})} 
                                        placeholder="No Limit"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-foreground">Session Timeout (s)</label>
                                    <Input 
                                        type="number" 
                                        value={formData.session_timeout || ''} 
                                        onChange={e => setFormData({...formData, session_timeout: parseInt(e.target.value) || null})} 
                                        placeholder="Infinity"
                                    />
                                </div>
                            </div>
                            
                            <div className="space-y-3">
                                <label className="text-[10px] font-black text-primary uppercase tracking-widest block mb-2">Allowed Days</label>
                                <div className="flex flex-wrap gap-2">
                                    {DAYS.map(day => (
                                        <button
                                            type="button"
                                            key={day}
                                            onClick={() => toggleDay(day)}
                                            className={`w-10 h-10 rounded-xl border text-xs font-black transition-all duration-300 ${
                                                formData.schedule_days?.includes(day) 
                                                    ? 'bg-success/20 border-success/50 text-success shadow-[0_0_10px_rgba(34,197,94,0.2)]' 
                                                    : 'bg-white/[0.03] border-[rgba(255,255,255,0.1)] text-gray-500 hover:border-[rgba(255,255,255,0.2)] hover:text-white'
                                            }`}
                                        >
                                            {day.substring(0, 1)}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 pt-1">
                                <div className="space-y-2">
                                    <label className="text-xs font-semibold text-muted-foreground">Start Time</label>
                                    <Input 
                                        type="time" 
                                        value={formData.schedule_start_time || '00:00'} 
                                        onChange={e => setFormData({...formData, schedule_start_time: e.target.value})} 
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-semibold text-muted-foreground">End Time</label>
                                    <Input 
                                        type="time" 
                                        value={formData.schedule_end_time || '23:59'} 
                                        onChange={e => setFormData({...formData, schedule_end_time: e.target.value})} 
                                    />
                                </div>
                            </div>

                            <h4 className="text-xs font-bold uppercase tracking-widest text-[#E63946] flex items-center gap-2 pt-2">
                                <Cpu className="w-3.5 h-3.5" /> MikroTik Extensions
                            </h4>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-muted-foreground uppercase">Address List</label>
                                    <Input 
                                        value={formData.mikrotik_address_list || ''} 
                                        onChange={e => setFormData({...formData, mikrotik_address_list: e.target.value || null})} 
                                        placeholder="Firewall AL Name"
                                        className="h-8 text-xs font-mono"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-muted-foreground uppercase">User Group (UM)</label>
                                    <Input 
                                        value={formData.mikrotik_group || ''} 
                                        onChange={e => setFormData({...formData, mikrotik_group: e.target.value || null})} 
                                        placeholder="Group Identifier"
                                        className="h-8 text-xs font-mono"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="p-5 rounded-2xl bg-[rgba(0,0,0,0.4)] backdrop-blur-md border border-[rgba(255,255,255,0.05)] relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-[0.05] pointer-events-none">
                            <Cpu className="w-16 h-16 text-primary" />
                        </div>
                        <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3 relative z-10">Policy Payload Preview</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-[11px] font-mono relative z-10">
                            {policyPreview.length > 0 ? policyPreview.map((item) => (
                                <div key={item.key} className="flex justify-between gap-4 border-b border-[rgba(255,255,255,0.05)] py-1.5 group/attr">
                                    <span className="text-gray-400 group-hover/attr:text-primary transition-colors">{item.key}</span>
                                    <span className="text-primary font-black">{item.value}</span>
                                </div>
                            )) : <span className="text-gray-600 italic">No derived attributes yet.</span>}
                        </div>
                    </div>
                    <div className="flex items-center justify-between pt-6 border-t border-border mt-4">
                        <div className="flex items-center gap-3">
                            <Checkbox 
                                id="active" 
                                checked={formData.is_active} 
                                onCheckedChange={v => setFormData({...formData, is_active: !!v})} 
                            />
                            <label htmlFor="active" className="text-sm font-medium cursor-pointer">Activate Policy Immediately</label>
                        </div>
                        <div className="flex gap-3">
                            <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                            <Button type="submit" variant="default" className="min-w-32 shadow-lg shadow-[rgba(6,182,212,0.2)]">
                                {editingProfile ? 'Save Policy' : 'Deploy Profile'}
                            </Button>
                        </div>
                    </div>
                </form>
            </Modal>
        </PageContainer>
    );
}
