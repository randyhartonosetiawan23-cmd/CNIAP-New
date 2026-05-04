// [2026-05-04] Antigravity
// CHANGE  : Overhauled RADIUS Profiles page to "Pure Enterprise Zinc" industrial aesthetic
// REASON  : Consistency with NAS Inventory and enterprise-grade professionalization
// IMPACT  : RADIUS Profiles page UI/UX
// REF     : UI-UX-PROFESSIONALIZATION

'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { apiFetch } from '@/lib/api-client';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { ProfileStats } from '@/components/features/radius/profiles/ProfileStats';
import { ProfileTable } from '@/components/features/radius/profiles/ProfileTable';
import { ProfileCreateModal } from '@/components/features/radius/profiles/ProfileCreateModal';
import { 
    getRadiusProfiles, 
    createRadiusProfile, 
    updateRadiusProfile, 
    deleteRadiusProfile 
} from '@/services/radiusApi';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { 
    IconPlus as Plus,
    IconShieldLock as Shield
} from '@tabler/icons-react';
import { motion } from 'framer-motion';
import type { RadiusProfile, RadiusProfileCreate, RadiusProfileUpdate, BandwidthProfile } from '@/types';
import { TieredBreadcrumbs } from '@/components/features/monitoring/TieredBreadcrumbs';
import { matchProfileQuery } from '@/components/features/radius/profiles/profile-management.utils';

export default function RadiusProfilesPage() {
    const [profiles, setProfiles] = useState<RadiusProfile[]>([]);
    const [bwProfiles, setBwProfiles] = useState<BandwidthProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingProfile, setEditingProfile] = useState<RadiusProfile | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [searchQuery] = useState('');

    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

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
            const pItems = Array.isArray(pList) ? pList : ((pList as Record<string, unknown>)?.items || []);
            setProfiles(pItems as RadiusProfile[]);

            // Defensive handling for bandwidth profiles
            const bwData = bList && typeof bList === 'object' && 'data' in bList ? bList.data : bList;
            setBwProfiles(Array.isArray(bwData) ? bwData : []);

        } catch {
            showError("Fetch Failed", "Could not synchronize with core services.");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void fetchData();
    }, [fetchData]);

    const handleSubmit = async (formData: RadiusProfileCreate) => {
        setIsSubmitting(true);
        try {
            if (editingProfile) {
                await updateRadiusProfile(editingProfile.id, formData as RadiusProfileUpdate);
                showSuccess("Profile Updated", `${formData.name} is now synchronized.`);
            } else {
                await createRadiusProfile(formData);
                showSuccess("Profile Created", `${formData.name} has been added to RADIUS.`);
            }
            setIsModalOpen(false);
            void fetchData();
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "An unexpected error occurred";
            showError("Transaction Failed", message);
            throw error;
        } finally {
            setIsSubmitting(false);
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
                } catch (error: unknown) {
                    const message = error instanceof Error ? error.message : "An unexpected error occurred";
                    showError('Purge Failed', message);
                }
            },
            'This action will affect all assigned users and cannot be undone.'
        );
    };

    const filteredProfiles = useMemo(() => {
        return profiles.filter(p => matchProfileQuery(p, searchQuery));
    }, [profiles, searchQuery]);

    const stats = useMemo(() => ({
        total: profiles.length,
        active: profiles.filter(p => p.is_active).length,
        disabled: profiles.filter(p => !p.is_active).length,
        withQos: profiles.filter(p => p.bandwidth_profile_id).length,
        qosCoverage: profiles.length > 0 ? Math.round((profiles.filter(p => p.bandwidth_profile_id).length / profiles.length) * 100) : 0
    }), [profiles]);

    const modalInitialData = useMemo(() => {
        if (editingProfile) return { ...editingProfile } as RadiusProfileCreate;
        return {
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
        } as RadiusProfileCreate;
    }, [editingProfile]);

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
                                <div className="p-2.5 rounded-none bg-zinc-950 border border-border shadow-sm">
                                    <Shield className="w-6 h-6 text-foreground" />
                                </div>
                                <div className="flex flex-col">
                                    <div className="flex items-center gap-3">
                                        <span className="text-foreground font-bold tracking-tight text-2xl">
                                            RADIUS Profiles
                                        </span>
                                        <div className="px-2 py-0.5 rounded-none bg-zinc-800 border border-border-strong text-[10px] font-bold uppercase tracking-widest text-foreground-secondary">
                                            Policies
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 mt-1">
                                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-success/10 border border-success/20">
                                            <div className="h-1.5 w-1.5 rounded-none bg-success" />
                                            <span className="text-[9px] text-success font-bold uppercase tracking-wider">Synchronized</span>
                                        </div>
                                        <span className="text-[10px] text-foreground-muted font-medium tracking-tight ml-1">
                                            Active Policy Engine
                                        </span>
                                    </div>
                                </div>
                            </div>
                        }
                        subtitle="Enterprise user groups with integrated QoS, security policies, and vendor-specific attributes."
                        actions={(
                            <div className="flex items-center gap-3">
                                <Button
                                    variant="default"
                                    size="sm"
                                    onClick={() => { setEditingProfile(null); setIsModalOpen(true); }}
                                    className="h-10 font-bold tracking-wider px-6 uppercase text-[11px]"
                                >
                                    <Plus className="w-4 h-4 mr-2 stroke-[3px]" /> New Profile
                                </Button>
                            </div>
                        )}
                    />
                </div>

                <ProfileStats stats={stats} loading={loading} />

                <div className="space-y-4">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-3">
                            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Vault Scope</span>
                            <div className="px-1.5 py-0.5 rounded-none bg-zinc-950 border border-zinc-800 text-zinc-100 text-[9px] font-bold tabular-nums">
                                {profiles.length}
                            </div>
                        </div>
                    </div>
                    
                    <ProfileTable
                        data={filteredProfiles}
                        bwProfiles={bwProfiles}
                        loading={loading}
                        onEdit={(p) => { setEditingProfile(p); setIsModalOpen(true); }}
                        onDelete={handleDelete}
                        onRefresh={fetchData}
                    />
                </div>
            </motion.div>

            <ProfileCreateModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSubmit={handleSubmit}
                initialData={modalInitialData}
                isEditing={!!editingProfile}
                bwProfiles={bwProfiles}
                isSubmitting={isSubmitting}
            />
        </PageContainer>
    );
}
