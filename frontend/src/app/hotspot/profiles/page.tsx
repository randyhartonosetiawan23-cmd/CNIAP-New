'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Bandwidth Profiles
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * MikroTik-compatible bandwidth profile management with:
 * - Upload/download speed limits
 * - Burst configuration
 * - Priority settings (1-8)
 * - Profile assignment to plans
 * 
 * @module pages/profiles
 * @author CNIAP Team
 */

import { DataTable } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import type { BandwidthProfile, BandwidthProfileCreate } from '@/types';
import { apiFetch } from '@/lib/api-client';
import React, { useEffect, useState } from 'react';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Ticket } from 'lucide-react';

export default function ProfilesPage() {
    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();
    const [profiles, setProfiles] = useState<BandwidthProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingProfile, setEditingProfile] = useState<BandwidthProfile | null>(null);

    // Form State
    const [formData, setFormData] = useState<BandwidthProfileCreate>({
        name: '',
        upload_limit: 1024000,
        download_limit: 1024000,
        priority: 8,
        description: '',
        upload_burst_limit: null,
        download_burst_limit: null,
        upload_burst_threshold: null,
        download_burst_threshold: null,
        upload_burst_time: null,
        download_burst_time: null,
        upload_min_limit: null,
        download_min_limit: null,
        max_data_mb: null
    });

    const fetchProfiles = async () => {
        setLoading(true);
        try {
            const data = await apiFetch<BandwidthProfile[]>('/billing/bandwidth-profiles');
            setProfiles(data);
        } catch (error) {
            console.error("Failed to fetch profiles", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchProfiles();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingProfile) {
                await apiFetch(`/billing/bandwidth-profiles/${editingProfile.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify(formData)
                });
            } else {
                await apiFetch('/billing/bandwidth-profiles', {
                    method: 'POST',
                    body: JSON.stringify(formData)
                });
            }
            setIsModalOpen(false);
            fetchProfiles();
            resetForm();
        } catch (error) {
            showError('Operation Failed', (error as Error).message);
        }
    };

    const handleDelete = (profile: BandwidthProfile) => {
        confirmDelete(
            `profile "${profile.name}"`,
            async () => {
                try {
                    await apiFetch(`/billing/bandwidth-profiles/${profile.id}`, { method: 'DELETE' });
                    showSuccess('Profile Deleted', `${profile.name} has been removed.`);
                    void fetchProfiles();
                } catch {
                    showError('Delete Failed', 'Failed to delete profile.');
                }
            }
        );
    };

    const openCreate = () => {
        setEditingProfile(null);
        resetForm();
        setIsModalOpen(true);
    };

    const openEdit = (profile: BandwidthProfile) => {
        setEditingProfile(profile);
        setFormData({
            name: profile.name,
            upload_limit: profile.upload_limit,
            download_limit: profile.download_limit,
            priority: profile.priority,
            description: profile.description,
            upload_burst_limit: profile.upload_burst_limit,
            download_burst_limit: profile.download_burst_limit,
            upload_burst_threshold: profile.upload_burst_threshold,
            download_burst_threshold: profile.download_burst_threshold,
            upload_burst_time: profile.upload_burst_time,
            download_burst_time: profile.download_burst_time,
            upload_min_limit: profile.upload_min_limit,
            download_min_limit: profile.download_min_limit,
            max_data_mb: profile.max_data_mb
        });
        setIsModalOpen(true);
    };

    const resetForm = () => {
        setFormData({
            name: '',
            upload_limit: 1024000,
            download_limit: 1024000,
            priority: 8,
            description: '',
            upload_burst_limit: null,
            download_burst_limit: null,
            upload_burst_threshold: null,
            download_burst_threshold: null,
            upload_burst_time: null,
            download_burst_time: null,
            upload_min_limit: null,
            download_min_limit: null,
            max_data_mb: null
        });
    };

    const columns = [
        { header: 'Name', accessorKey: 'name' as keyof BandwidthProfile },
        {
            header: 'Download',
            cell: (p: BandwidthProfile) => `${Math.round(p.download_limit / 1000)} kbps`
        },
        {
            header: 'Upload',
            cell: (p: BandwidthProfile) => `${Math.round(p.upload_limit / 1000)} kbps`
        },
        { header: 'Priority', accessorKey: 'priority' as keyof BandwidthProfile },
        {
            header: 'Burst',
            cell: (p: BandwidthProfile) => (
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${p.upload_burst_limit ? 'bg-purple-500/10 text-purple-500' : 'bg-[rgba(107,114,128,0.1)] text-gray-500'}`}>
                    {p.upload_burst_limit ? 'Yes' : 'No'}
                </span>
            )
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                title="Bandwidth Profiles"
                subtitle="Manage reusable network speed policies for plans and hotspot services."
                icon={Ticket}
                breadcrumbs={[
                    { label: "Hotspot", href: "/hotspot" },
                    { label: "Profiles" }
                ]}
            />

            <DataTable
                title="Bandwidth Profiles"
                data={profiles}
                columns={columns}
                loading={loading}
                onRefresh={fetchProfiles}
                onCreate={openCreate}
                onEdit={openEdit}
                onDelete={handleDelete}
            />

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingProfile ? 'Edit Profile' : 'Create Bandwidth Profile'}
            >
                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Profile Name</label>
                        <input
                            type="text"
                            required
                            className="w-full px-4 py-3 bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.1)] rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-white placeholder-gray-600 transition-all"
                            value={formData.name}
                            onChange={e => setFormData({ ...formData, name: e.target.value })}
                            placeholder="e.g., 5Mbps_Up_10Mbps_Down"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Upload Limit (kbps)</label>
                            <input
                                type="number"
                                required
                                className="w-full px-4 py-3 bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.1)] rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-white placeholder-gray-600 transition-all"
                                value={formData.upload_limit ? formData.upload_limit / 1000 : ''}
                                onChange={e => setFormData({ ...formData, upload_limit: parseInt(e.target.value) * 1000 })}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Download Limit (kbps)</label>
                            <input
                                type="number"
                                required
                                className="w-full px-4 py-3 bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.1)] rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-white placeholder-gray-600 transition-all"
                                value={formData.download_limit ? formData.download_limit / 1000 : ''}
                                onChange={e => setFormData({ ...formData, download_limit: parseInt(e.target.value) * 1000 })}
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Priority (1-8)</label>
                        <input
                            type="number"
                            min="1"
                            max="8"
                            className="w-full px-4 py-3 bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.1)] rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-white transition-all"
                            value={formData.priority}
                            onChange={e => setFormData({ ...formData, priority: parseInt(e.target.value) })}
                        />
                        <p className="text-xs text-gray-500">1 = Highest, 8 = Lowest</p>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Description</label>
                        <textarea
                            className="w-full px-4 py-3 bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.1)] rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-white placeholder-gray-600 transition-all text-sm"
                            value={formData.description || ''}
                            onChange={e => setFormData({ ...formData, description: e.target.value })}
                            rows={3}
                            placeholder="Notes about this profile..."
                        />
                    </div>

                    <div className="flex items-center gap-3 p-3 rounded-xl bg-blue-500/5 border border-blue-500/10">
                        <input
                            type="checkbox"
                            id="allow_burst"
                            checked={!!formData.upload_burst_limit}
                            onChange={e => {
                                if (e.target.checked) {
                                    setFormData({ ...formData, upload_burst_limit: (formData.upload_limit || 1024000) * 2, download_burst_limit: (formData.download_limit || 1024000) * 2 });
                                } else {
                                    setFormData({ ...formData, upload_burst_limit: null, download_burst_limit: null });
                                }
                            }}
                            className="w-5 h-5 rounded border-gray-600 bg-[rgba(0,0,0,0.2)] text-blue-500 focus:ring-blue-500"
                        />
                        <label htmlFor="allow_burst" className="text-sm font-medium text-white cursor-pointer flex items-center gap-2">
                            Allow Bursting
                            <span className="text-xs text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded-full border border-purple-500/20">Advanced</span>
                        </label>
                    </div>

                    <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-[rgba(255,255,255,0.05)]">
                        <button
                            type="button"
                            onClick={() => setIsModalOpen(false)}
                            className="px-4 py-2 text-sm text-gray-400 hover:text-white transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-6 py-2 bg-linear-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl shadow-lg shadow-blue-500/20 text-sm font-medium transition-all active:scale-95"
                        >
                            {editingProfile ? 'Update Profile' : 'Create Profile'}
                        </button>
                    </div>
                </form>
            </Modal>
        </PageContainer>
    );
}
