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
import { ProfileInventoryControls } from '@/components/features/radius/profiles/ProfileInventoryControls';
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
import { IndustrialRegistry } from '@/components/ui/IndustrialRegistry';
import { 
    DEFAULT_PROFILE_FILTERS, 
    type ProfileFilters 
} from '@/components/features/radius/profiles/profile-management.types';

const FILTER_STORAGE_KEY = 'profile-inventory-filters-v1';
const PRESETS_STORAGE_KEY = 'profile-inventory-presets-v1';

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

export default function RadiusProfilesPage() {
    const [profiles, setProfiles] = useState<RadiusProfile[]>([]);
    const [bwProfiles, setBwProfiles] = useState<BandwidthProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingProfile, setEditingProfile] = useState<RadiusProfile | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    // [STATE] Advanced Filtering & Inventory Management
    const [filters, setFilters] = useState<ProfileFilters>(() => readStoredJson(FILTER_STORAGE_KEY, DEFAULT_PROFILE_FILTERS));
    const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
    const [savedPresets, setSavedPresets] = useState<{ id: string; name: string; filters: ProfileFilters }[]>(() => readStoredJson(PRESETS_STORAGE_KEY, []));
    const [presetName, setPresetName] = useState('');

    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

    // Effect to sync filters to storage
    useEffect(() => {
        writeStoredJson(FILTER_STORAGE_KEY, filters);
    }, [filters]);

    // Effect to sync presets to storage
    useEffect(() => {
        writeStoredJson(PRESETS_STORAGE_KEY, savedPresets);
    }, [savedPresets]);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [pList, bList] = await Promise.all([
                getRadiusProfiles(),
                apiFetch<BandwidthProfile[] | { data: BandwidthProfile[] } | { items: BandwidthProfile[] }>(
                    '/billing/bandwidth-profiles'
                )
            ]);
            
            const pItems = Array.isArray(pList) ? pList : ((pList as Record<string, unknown>)?.items || []);
            setProfiles(pItems as RadiusProfile[]);

            const bwData = bList && typeof bList === 'object' && 'data' in bList ? bList.data : bList;
            setBwProfiles(Array.isArray(bwData) ? bwData : []);

        } catch {
            showError("Fetch Failed", "Could not synchronize with core services.");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const load = async () => {
            await fetchData();
        };
        void load();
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
        return profiles.filter(p => {
            if (filters.query && !p.name.toLowerCase().includes(filters.query.toLowerCase()) && 
                !(p.description || '').toLowerCase().includes(filters.query.toLowerCase())) {
                return false;
            }
            if (filters.statuses.length > 0) {
                const status = (p.is_active ? 'active' : 'disabled') as 'active' | 'disabled';
                if (!filters.statuses.includes(status)) return false;
            }
            if (filters.withQos !== null) {
                const hasQos = !!p.bandwidth_profile_id;
                if (hasQos !== filters.withQos) return false;
            }
            return true;
        });
    }, [profiles, filters]);

    const stats = useMemo(() => ({
        total: profiles.length,
        active: profiles.filter(p => p.is_active).length,
        disabled: profiles.filter(p => !p.is_active).length,
        withQos: profiles.filter(p => p.bandwidth_profile_id).length,
        qosCoverage: profiles.length > 0 ? Math.round((profiles.filter(p => p.bandwidth_profile_id).length / profiles.length) * 100) : 0,
        concurrencyTotal: profiles.reduce((acc, p) => acc + (p.simultaneous_use || 0), 0)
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

    const activeFiltersCount = useMemo(() => {
        let count = 0;
        if (filters.statuses.length > 0) count++;
        if (filters.withQos !== null) count++;
        return count;
    }, [filters]);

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
                                <div className="p-2.5 rounded-none bg-zinc-950 border border-zinc-800 shadow-none">
                                    <Shield className="w-6 h-6 text-zinc-100" />
                                </div>
                                <div className="flex flex-col">
                                    <div className="flex items-center gap-3">
                                        <span className="text-zinc-100 font-bold tracking-tight text-2xl">
                                            RADIUS Profiles
                                        </span>
                                        <div className="px-2 py-0.5 rounded-none bg-zinc-800 border border-zinc-800 text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                                            Vault
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 mt-1">
                                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-success/10 border border-success/20">
                                            <div className="h-1.5 w-1.5 rounded-none bg-success" />
                                            <span className="text-[9px] text-success font-bold uppercase tracking-wider">Synchronized</span>
                                        </div>
                                        <span className="text-[10px] text-zinc-500 font-medium tracking-tight ml-1 uppercase letter-spacing-widest">
                                            Auth Policy Plane
                                        </span>
                                    </div>
                                </div>
                            </div>
                        }
                        subtitle="Operational registry of user groups, integrated QoS strategies, and vendor-specific attributes."
                        actions={(
                            <div className="flex items-center gap-3">
                                <Button
                                    variant="default"
                                    size="sm"
                                    onClick={() => { setEditingProfile(null); setIsModalOpen(true); }}
                                    className="h-10 font-bold tracking-wider px-6 uppercase text-[11px] rounded-none bg-zinc-100 text-zinc-950 hover:bg-zinc-200 transition-all border-none"
                                >
                                    <Plus className="w-4 h-4 mr-2 stroke-[3px]" /> New Profile
                                </Button>
                            </div>
                        )}
                    />
                </div>

                <IndustrialRegistry transparent>
                    <ProfileStats stats={stats} loading={loading} />
                </IndustrialRegistry>

                <IndustrialRegistry transparent className="!p-0">
                    <div className="space-y-6">
                        <ProfileInventoryControls
                            filters={filters}
                            setFilters={setFilters}
                            savedPresets={savedPresets}
                            setSavedPresets={setSavedPresets}
                            presetName={presetName}
                            setPresetName={setPresetName}
                            isFilterPanelOpen={isFilterPanelOpen}
                            setIsFilterPanelOpen={setIsFilterPanelOpen}
                            isRefreshing={loading}
                            onRefresh={fetchData}
                            onClearFilters={() => setFilters(DEFAULT_PROFILE_FILTERS)}
                            activeFiltersCount={activeFiltersCount}
                            filteredCount={filteredProfiles.length}
                            totalCount={profiles.length}
                        />
                        
                        <ProfileTable
                            data={filteredProfiles}
                            bwProfiles={bwProfiles}
                            loading={loading}
                            onEdit={(p) => { setEditingProfile(p); setIsModalOpen(true); }}
                            onDelete={handleDelete}
                            onRefresh={fetchData}
                        />
                    </div>
                </IndustrialRegistry>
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
