"use client";

import React, { useState, useEffect } from "react";
import { Plus, Trash2, RefreshCw, Server, Clock } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { ZtpProfile } from "@/services/ztp-api";
import { ztpApi } from "@/services/ztp-api";
import type { ConfigTemplate } from "@/services/automation-api";
import { automationService as automationApi } from "@/services/automation-api";
import { useToast } from "@/context/ToastContext";
import { useConfirmAction } from "@/hooks/useConfirmAction";

export default function ZtpPage() {
    const [profiles, setProfiles] = useState<ZtpProfile[]>([]);
    const [templates, setTemplates] = useState<ConfigTemplate[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showAddForm, setShowAddForm] = useState(false);
    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

    // Form State
    const [formData, setFormData] = useState({
        name: "",
        mac_address: "",
        template_id: "",
        target_ip: "",
        vendor: "netgear",
        description: "",
    });

    const loadData = async () => {
        setIsLoading(true);
        try {
            const [profilesData, templatesData] = await Promise.all([
                ztpApi.getAll(),
                automationApi.getTemplates(),
            ]);
            setProfiles(profilesData);
            setTemplates(templatesData);
        } catch (error) {
            console.error("Failed to load ZTP data", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void loadData();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await ztpApi.create(formData);
            setShowAddForm(false);
            setFormData({
                name: "",
                mac_address: "",
                template_id: "",
                target_ip: "",
                vendor: "netgear",
                description: "",
            });
            loadData();
        } catch (error) {
            showError('Failed to create profile', (error as Error).message);
        }
    };

    const handleDelete = (id: string) => {
        const profile = profiles.find(p => p.id === id);
        confirmDelete(
            profile?.name ?? 'this profile',
            async () => {
                try {
                    await ztpApi.delete(id);
                    showSuccess('Profile Deleted', 'ZTP profile removed successfully.');
                    void loadData();
                } catch {
                    showError('Delete Failed', 'Failed to delete ZTP profile.');
                }
            }
        );
    };

    const getStatusVariant = (status: string) => {
        switch (status) {
            case 'completed': return 'success';
            case 'provisioning': return 'warning';
            case 'failed': return 'destructive';
            default: return 'muted';
        }
    };

    return (
        <PageContainer>
            <PageHeader
                title="Zero-Touch Provisioning"
                subtitle="Automated provisioning for Netgear and MikroTik devices via DHCP/TFTP"
                icon={Server}
                breadcrumbs={[{ label: 'Automation' }, { label: 'ZTP' }]}
                actions={
                    <div className="flex items-center gap-3">
                        <Button
                            variant="secondary"
                            leftIcon={<RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />}
                            onClick={loadData}
                            className="bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.05)] backdrop-blur-md"
                        >
                            Refresh
                        </Button>
                        <Button
                            variant="default"
                            leftIcon={<Plus className="h-4 w-4" />}
                            onClick={() => setShowAddForm(true)}
                            className="shadow-xl shadow-[rgba(6,182,212,0.2)] font-black uppercase tracking-widest text-[10px]"
                        >
                            Add Device
                        </Button>
                    </div>
                }
            />

            {/* Add Form Modal/Card */}
            {showAddForm && (
                <Card className="p-8 border-[rgba(6,182,212,0.3)] bg-[rgba(6,182,212,0.05)] backdrop-blur-xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-8 opacity-10">
                        <Server className="w-32 h-32 text-primary" />
                    </div>
                    <h3 className="text-2xl font-black text-white mb-6 uppercase tracking-tight">Add New ZTP Profile</h3>
                    <form onSubmit={handleSubmit} className="space-y-6 relative z-10">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <label className="block text-[10px] font-black text-primary uppercase tracking-widest">Device Name</label>
                                <input
                                    type="text"
                                    required
                                    className="w-full bg-white/[0.05] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-3 text-white focus:border-[rgba(6,182,212,0.5)] transition-all outline-none"
                                    placeholder="Branch-Router-01"
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="block text-[10px] font-black text-primary uppercase tracking-widest">MAC Address</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="001122334455"
                                    pattern="[a-fA-F0-9]{12}"
                                    title="12 hex characters, no colons"
                                    className="w-full bg-white/[0.05] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-3 text-white font-mono focus:border-[rgba(6,182,212,0.5)] transition-all outline-none"
                                    value={formData.mac_address}
                                    onChange={e => setFormData({ ...formData, mac_address: e.target.value })}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="block text-[10px] font-black text-primary uppercase tracking-widest">Config Template</label>
                                <select
                                    required
                                    className="w-full bg-white/[0.05] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-3 text-white focus:border-[rgba(6,182,212,0.5)] transition-all outline-none appearance-none"
                                    value={formData.template_id}
                                    onChange={e => setFormData({ ...formData, template_id: e.target.value })}
                                >
                                    <option value="" className="bg-slate-900">Select Template</option>
                                    {templates.map(t => (
                                        <option key={t.id} value={t.id} className="bg-slate-900">{t.name} ({t.vendor})</option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-2">
                                <label className="block text-[10px] font-black text-primary uppercase tracking-widest">Target IP (Optional)</label>
                                <input
                                    type="text"
                                    placeholder="192.168.1.50"
                                    className="w-full bg-white/[0.05] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-3 text-white font-mono focus:border-[rgba(6,182,212,0.5)] transition-all outline-none"
                                    value={formData.target_ip}
                                    onChange={e => setFormData({ ...formData, target_ip: e.target.value })}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="block text-[10px] font-black text-primary uppercase tracking-widest">Vendor</label>
                                <select
                                    className="w-full bg-white/[0.05] border border-[rgba(255,255,255,0.1)] rounded-xl px-4 py-3 text-white focus:border-[rgba(6,182,212,0.5)] transition-all outline-none appearance-none"
                                    value={formData.vendor}
                                    onChange={e => setFormData({ ...formData, vendor: e.target.value })}
                                >
                                    <option value="netgear" className="bg-slate-900">Netgear (Switch)</option>
                                    <option value="mikrotik" className="bg-slate-900">MikroTik (RouterOS)</option>
                                    <option value="generic" className="bg-slate-900">Generic (PXE)</option>
                                </select>
                            </div>
                        </div>
                        <div className="flex justify-end gap-3 mt-6 pt-6 border-t border-[rgba(255,255,255,0.05)]">
                            <Button type="button" variant="ghost" onClick={() => setShowAddForm(false)} className="hover:bg-[rgba(255,255,255,0.05)] text-slate-400">
                                Cancel
                            </Button>
                            <Button type="submit" variant="default" className="shadow-xl shadow-[rgba(6,182,212,0.3)] px-8">
                                Create Profile
                            </Button>
                        </div>
                    </form>
                </Card>
            )}

            {/* Profiles List */}
            <div className="grid gap-4">
                {isLoading ? (
                    <div className="text-center py-10 text-gray-500">Loading ZTP profiles...</div>
                ) : profiles.length === 0 ? (
                    <div className="text-center py-10 text-gray-500 border border-dashed border-[rgba(255,255,255,0.1)] rounded-lg">
                        No ZTP profiles found. Create one to start provisioning.
                    </div>
                ) : (
                    profiles.map((profile, idx) => (
                        <motion.div
                            key={profile.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.05 }}
                        >
                            <Card className="p-6 flex items-center justify-between group glass-card hover:bg-white/[0.04] transition-all border-[rgba(255,255,255,0.05)]">
                            <div className="flex items-center gap-4">
                                <div className={`p-3 rounded-full bg-[rgba(255,255,255,0.05)] ${profile.status === 'completed' ? 'text-green-400' :
                                    profile.status === 'failed' ? 'text-red-400' : 'text-blue-400'
                                    }`}>
                                    {profile.vendor === 'mikrotik' ? <Server className="h-6 w-6" /> : <Server className="h-6 w-6" />}
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="font-bold text-white text-lg">{profile.name}</h3>
                                        <Badge variant="muted" className="font-mono text-xs">
                                            {profile.mac_address.match(/.{1,2}/g)?.join(':')}
                                        </Badge>
                                        <Badge variant={getStatusVariant(profile.status)}>
                                            {profile.status}
                                        </Badge>
                                    </div>
                                    <div className="flex items-center gap-4 mt-1 text-sm text-gray-400">
                                        <span>Vendor: <span className="text-gray-300 capitalize">{profile.vendor}</span></span>
                                        <span>IP: <span className="font-mono text-gray-300">{profile.target_ip || 'DHCP'}</span></span>
                                        <span>Template: <span className="text-white">
                                            {templates.find(t => t.id === profile.template_id)?.name || 'Unknown'}
                                        </span></span>
                                    </div>
                                    {profile.last_seen && (
                                        <div className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                                            <Clock className="h-3 w-3" />
                                            Last seen: {new Date(profile.last_seen).toLocaleString()}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center gap-3 opacity-0 group-hover:opacity-100 transition-all duration-300 translate-x-2 group-hover:translate-x-0">
                                <Button
                                    variant="destructive"
                                    size="sm"
                                    leftIcon={<Trash2 className="h-4 w-4" />}
                                    onClick={() => handleDelete(profile.id)}
                                    className="bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500 hover:text-white"
                                >
                                    Delete
                                </Button>
                            </div>
                        </Card>
                    </motion.div>
                ))
                )}
            </div>
        </PageContainer>
    );
}
