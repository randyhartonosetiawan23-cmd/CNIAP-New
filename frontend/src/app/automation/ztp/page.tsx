"use client";

import React, { useState, useEffect } from "react";
import { Plus, Trash2, RefreshCw, Server, Clock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { ZtpProfile } from "@/services/ztpApi";
import { ztpApi } from "@/services/ztpApi";
import type { ConfigTemplate } from "@/services/automationApi";
import { automationService as automationApi } from "@/services/automationApi";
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
                            leftIcon={<RefreshCw className="h-4 w-4" />}
                            onClick={loadData}
                        >
                            Refresh
                        </Button>
                        <Button
                            variant="default"
                            leftIcon={<Plus className="h-4 w-4" />}
                            onClick={() => setShowAddForm(true)}
                        >
                            Add Device
                        </Button>
                    </div>
                }
            />

            {/* Add Form Modal/Card */}
            {showAddForm && (
                <Card className="p-6 border-blue-500/50">
                    <h3 className="text-xl font-bold text-white mb-4">Add New ZTP Profile</h3>
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm text-gray-400 mb-1">Device Name</label>
                                <input
                                    type="text"
                                    required
                                    className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-white"
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-sm text-gray-400 mb-1">MAC Address</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="001122334455"
                                    pattern="[a-fA-F0-9]{12}"
                                    title="12 hex characters, no colons"
                                    className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-white font-mono"
                                    value={formData.mac_address}
                                    onChange={e => setFormData({ ...formData, mac_address: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-sm text-gray-400 mb-1">Config Template</label>
                                <select
                                    required
                                    className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-white"
                                    value={formData.template_id}
                                    onChange={e => setFormData({ ...formData, template_id: e.target.value })}
                                >
                                    <option value="">Select Template</option>
                                    {templates.map(t => (
                                        <option key={t.id} value={t.id}>{t.name} ({t.vendor})</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm text-gray-400 mb-1">Target IP (Optional)</label>
                                <input
                                    type="text"
                                    placeholder="192.168.1.50"
                                    className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-white font-mono"
                                    value={formData.target_ip}
                                    onChange={e => setFormData({ ...formData, target_ip: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-sm text-gray-400 mb-1">Vendor</label>
                                <select
                                    className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-white"
                                    value={formData.vendor}
                                    onChange={e => setFormData({ ...formData, vendor: e.target.value })}
                                >
                                    <option value="netgear">Netgear (Switch)</option>
                                    <option value="mikrotik">MikroTik (RouterOS)</option>
                                    <option value="generic">Generic (PXE)</option>
                                </select>
                            </div>
                        </div>
                        <div className="flex justify-end gap-3 mt-4">
                            <Button type="button" variant="ghost" onClick={() => setShowAddForm(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" variant="default">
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
                    <div className="text-center py-10 text-gray-500 border border-dashed border-white/10 rounded-lg">
                        No ZTP profiles found. Create one to start provisioning.
                    </div>
                ) : (
                    profiles.map(profile => (
                        <Card key={profile.id} className="p-4 flex items-center justify-between group">
                            <div className="flex items-center gap-4">
                                <div className={`p-3 rounded-full bg-white/5 ${profile.status === 'completed' ? 'text-green-400' :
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

                            <div className="flex items-center gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
                                <Button
                                    variant="destructive"
                                    size="sm"
                                    leftIcon={<Trash2 className="h-4 w-4" />}
                                    onClick={() => handleDelete(profile.id)}
                                >
                                    Delete
                                </Button>
                            </div>
                        </Card>
                    ))
                )}
            </div>
        </PageContainer>
    );
}
