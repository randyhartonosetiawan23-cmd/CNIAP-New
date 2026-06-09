// [2026-05-18] engineer@sistem.id
// CHANGE  : Integrated refreshCadence state, auto-polling telemetry useEffect, and passed cadence controls to ProfileControlHeader
// REASON  : User request: achieves complete UI/UX consistency, symmetrized spacing, and parities with NAS/Users operational pages, including auto-sync cadence
// IMPACT  : RADIUS Profiles/QoS operational interface live sync behavior
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { AnimatePresence } from 'framer-motion';

// RADIUS Components
import { ProfileControlHeader } from '@/components/features/radius/profiles/ProfileControlHeader';
import { ProfileObservabilityGrid } from '@/components/features/radius/profiles/ProfileObservabilityGrid';
import { BandwidthObservabilityGrid } from '@/components/features/radius/profiles/BandwidthObservabilityGrid';
import { ProfileTable } from '@/components/features/radius/profiles/ProfileTable';
import { BandwidthProfileTable } from '@/components/features/radius/qos/BandwidthProfileTable';
import { ProfileCreateModal } from '@/components/features/radius/profiles/ProfileCreateModal';
import { BandwidthProfileModal } from '@/components/features/radius/qos/BandwidthProfileModal';
import { ProfileFilterPanel } from '@/components/features/radius/profiles/ProfileFilterPanel';

import {
    getRadiusProfiles,
    createRadiusProfile,
    updateRadiusProfile,
    deleteRadiusProfile,
    getBandwidthProfiles,
    createBandwidthProfile,
    updateBandwidthProfile,
    deleteBandwidthProfile
} from '@/services/radius-api';

import {
    DEFAULT_PROFILE_FILTERS,
    type ProfileFilters
} from '@/components/features/radius/profiles/profile-management.types';
import {
    DEFAULT_BANDWIDTH_FILTERS,
    type BandwidthFilters
} from '@/components/features/radius/qos/bandwidth-inventory.types';

import { extractCollection } from '@/lib/api-client';
import { readStoredJson, writeStoredJson } from '@/lib/storage';

import type {
    RadiusProfile,
    RadiusProfileCreate,
    RadiusProfileUpdate,
    BandwidthProfile,
    BandwidthProfileCreate,
    BandwidthProfileUpdate
} from '@/types';

// Storage Keys
const PROFILE_FILTER_KEY = 'profile-inventory-filters-v3';
const BW_FILTER_KEY = 'bandwidth-inventory-filters-v3';

export default function RadiusProfilesPage() {
    const [activeTab, setActiveTab] = useState<'groups' | 'qos'>('groups');
    const [loading, setLoading] = useState(true);
    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

    // === GROUP STATE ===
    const [profiles, setProfiles] = useState<RadiusProfile[]>([]);
    const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
    const [editingProfile, setEditingProfile] = useState<RadiusProfile | null>(null);
    const [isSubmittingProfile, setIsSubmittingProfile] = useState(false);
    const [profileFilters, setProfileFilters] = useState<ProfileFilters>(() => readStoredJson(PROFILE_FILTER_KEY, DEFAULT_PROFILE_FILTERS));
    const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);

    // === QOS STATE ===
    const [bwProfiles, setBwProfiles] = useState<BandwidthProfile[]>([]);
    const [isBwModalOpen, setIsBwModalOpen] = useState(false);
    const [editingBwProfile, setEditingBwProfile] = useState<BandwidthProfile | null>(null);
    const [isSubmittingBw, setIsSubmittingBw] = useState(false);
    const [bwFilters, setBwFilters] = useState<BandwidthFilters>(() => readStoredJson(BW_FILTER_KEY, DEFAULT_BANDWIDTH_FILTERS));

    const [isApiHealthy, setIsApiHealthy] = useState(true);
    const [lastSyncTime, setLastSyncTime] = useState<string>('Never');
    const [refreshCadence, setRefreshCadence] = useState<'30' | '45' | '60'>('30');

    // Effects for storage
    useEffect(() => { writeStoredJson(PROFILE_FILTER_KEY, profileFilters); }, [profileFilters]);
    useEffect(() => { writeStoredJson(BW_FILTER_KEY, bwFilters); }, [bwFilters]);

    const fetchData = useCallback(async (options?: { silent?: boolean }) => {
        const silent = options?.silent ?? false;
        if (!silent) setLoading(true);

        try {
            const [pList, bList] = await Promise.all([
                getRadiusProfiles() as Promise<unknown>,
                getBandwidthProfiles() as Promise<unknown>
            ]);

            setProfiles(extractCollection<RadiusProfile>(pList));
            setBwProfiles(extractCollection<BandwidthProfile>(bList));
            
            setIsApiHealthy(true);
            const now = new Date();
            setLastSyncTime(now.toLocaleTimeString('en-GB', { hour12: false }));
        } catch {
            showError("Sync Failure", "Operational registry could not be synchronized.");
            setIsApiHealthy(false);
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const t = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(t);
    }, [fetchData]);

    // [FALLBACK] Adaptive Polling Cadence (Scalable from Live Stream to 60s intervals)
    useEffect(() => {
        const ms = parseInt(refreshCadence, 10) * 1000;
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                void fetchData({ silent: true });
            }
        }, ms);
        return () => clearInterval(interval);
    }, [fetchData, refreshCadence]);

    // === HANDLERS ===
    const handleProfileSubmit = async (formData: RadiusProfileCreate) => {
        setIsSubmittingProfile(true);
        try {
            if (editingProfile) {
                await updateRadiusProfile(editingProfile.id, formData as RadiusProfileUpdate);
                showSuccess("Profile Updated", `${formData.name} synchronised.`);
            } else {
                await createRadiusProfile(formData);
                showSuccess("Profile Created", `${formData.name} added to RADIUS.`);
            }
            setIsProfileModalOpen(false);
            void fetchData({ silent: true });
        } catch (error: unknown) {
            showError("Transaction Failed", error instanceof Error ? error.message : "Failure.");
        } finally {
            setIsSubmittingProfile(false);
        }
    };

    const handleProfileDelete = (profile: RadiusProfile) => {
        confirmDelete(
            profile.name,
            async () => {
                try {
                    await deleteRadiusProfile(profile.id);
                    showSuccess('Profile Removed', 'The group has been purged.');
                    void fetchData({ silent: true });
                } catch (error: unknown) {
                    showError('Purge Failed', error instanceof Error ? error.message : "Failure.");
                }
            },
            'This action will affect all assigned users.'
        );
    };

    const handleBwSubmit = async (formData: BandwidthProfileCreate) => {
        setIsSubmittingBw(true);
        try {
            if (editingBwProfile) {
                await updateBandwidthProfile(editingBwProfile.id, formData as BandwidthProfileUpdate);
                showSuccess("Template Synchronized", `${formData.name} updated.`);
            } else {
                await createBandwidthProfile(formData);
                showSuccess("Template Computed", `${formData.name} added.`);
            }
            setIsBwModalOpen(false);
            void fetchData({ silent: true });
        } catch (error: unknown) {
            showError("Transaction Fault", error instanceof Error ? error.message : "Failure.");
        } finally {
            setIsSubmittingBw(false);
        }
    };

    const handleBwDelete = (profile: BandwidthProfile) => {
        confirmDelete(
            profile.name,
            async () => {
                try {
                    await deleteBandwidthProfile(profile.id);
                    showSuccess("Purged", "Template permanently removed.");
                    void fetchData({ silent: true });
                } catch {
                    showError("Access Denied", "Template is still referenced.");
                }
            }
        );
    };

    // === DERIVED DATA ===
    const filteredProfiles = useMemo(() => {
        return profiles.filter(p => {
            if (profileFilters.query && !p.name.toLowerCase().includes(profileFilters.query.toLowerCase()) &&
                !(p.description || '').toLowerCase().includes(profileFilters.query.toLowerCase())) return false;
            if (profileFilters.statuses.length > 0) {
                const status = (p.is_active ? 'active' : 'disabled') as 'active' | 'disabled';
                if (!profileFilters.statuses.includes(status)) return false;
            }
            if (profileFilters.withQos !== null) {
                const hasQos = !!p.bandwidth_profile_id;
                if (hasQos !== profileFilters.withQos) return false;
            }
            return true;
        });
    }, [profiles, profileFilters]);

    const filteredBwProfiles = useMemo(() => {
        const filters = activeTab === 'qos' ? bwFilters : DEFAULT_BANDWIDTH_FILTERS;
        return bwProfiles.filter(p => {
            const matchesQuery = !filters.query ||
                p.name.toLowerCase().includes(filters.query.toLowerCase()) ||
                p.description?.toLowerCase().includes(filters.query.toLowerCase());
            return matchesQuery;
        });
    }, [bwProfiles, bwFilters, activeTab]);

    const groupStats = useMemo(() => ({
        total: profiles.length,
        active: profiles.filter(p => p.is_active).length,
        disabled: profiles.filter(p => !p.is_active).length,
        withQos: profiles.filter(p => p.bandwidth_profile_id).length,
        qosCoverage: profiles.length > 0 ? Math.round((profiles.filter(p => p.bandwidth_profile_id).length / profiles.length) * 100) : 0,
        concurrencyTotal: profiles.reduce((acc, p) => acc + (p.simultaneous_use || 0), 0)
    }), [profiles]);

    const bandwidthStats = useMemo(() => {
        const total = bwProfiles.length;
        const avg = total > 0 ? bwProfiles.reduce((acc, p) => acc + (p.download_limit || 0), 0) / total : 0;
        return {
            total,
            avgLimit: `${(avg / 1_000_000).toFixed(1)}M`,
            burstEnabled: bwProfiles.filter(p => p.download_burst_limit || p.upload_burst_limit).length,
            highPriority: bwProfiles.filter(p => p.priority === 1).length
        };
    }, [bwProfiles]);

    const modalInitialData = useMemo(() => {
        if (editingProfile) {
            return {
                name: editingProfile.name,
                description: editingProfile.description,
                tracking_mode: editingProfile.tracking_mode,
                is_active: editingProfile.is_active,
                auto_disconnect_oldest: editingProfile.auto_disconnect_oldest,
                dynamic_bandwidth_split: editingProfile.dynamic_bandwidth_split,
                simultaneous_use: editingProfile.simultaneous_use,
                session_timeout: editingProfile.session_timeout,
                schedule_days: editingProfile.schedule_days,
                schedule_start_time: editingProfile.schedule_start_time,
                schedule_end_time: editingProfile.schedule_end_time,
                mikrotik_address_list: editingProfile.mikrotik_address_list,
                mikrotik_group: editingProfile.mikrotik_group,
                bandwidth_profile_id: editingProfile.bandwidth_profile_id,
                attributes: (editingProfile.attributes || []).map(attr => ({
                    kind: attr.kind,
                    attribute: attr.attribute,
                    op: attr.op,
                    value: attr.value,
                    is_sensitive: attr.is_sensitive
                }))
            } as RadiusProfileCreate;
        }
        return {
            name: '',
            description: '',
            tracking_mode: 'coarse',
            is_active: true,
            auto_disconnect_oldest: false,
            dynamic_bandwidth_split: false,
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
        <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col gap-2 overflow-hidden">
            <ProfileControlHeader 
                activeTab={activeTab}
                onTabChange={setActiveTab}
                query={activeTab === 'groups' ? profileFilters.query : bwFilters.query}
                onQueryChange={(q) => {
                    if (activeTab === 'groups') setProfileFilters({ ...profileFilters, query: q });
                    else setBwFilters({ ...bwFilters, query: q });
                }}
                onAdd={() => {
                    if (activeTab === 'groups') { setEditingProfile(null); setIsProfileModalOpen(true); }
                    else { setEditingBwProfile(null); setIsBwModalOpen(true); }
                }}
                onRefresh={() => fetchData({ silent: true })}
                onExport={() => {}} 
                onFilterToggle={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
                isApiHealthy={isApiHealthy}
                lastSyncTime={lastSyncTime}
                isRefreshing={loading}
                activeFilterCount={activeTab === 'groups' ? (profileFilters.statuses.length + (profileFilters.withQos !== null ? 1 : 0)) : 0}
                refreshCadence={refreshCadence}
                onRefreshCadenceChange={setRefreshCadence}
            />

            <ProfileFilterPanel 
                isOpen={isFilterPanelOpen}
                onClose={() => setIsFilterPanelOpen(false)}
                filters={profileFilters}
                onFiltersChange={setProfileFilters}
            />

            <main className="flex-1 overflow-y-auto custom-scrollbar relative bg-[#0c0c0e]">
                <div className="flex flex-col min-h-full">
                    {activeTab === 'groups' ? (
                        <>
                            {/* 1. Observability Grid */}
                            <section className="bg-[#0c0c0e]">
                                <ProfileObservabilityGrid stats={groupStats} />
                            </section>

                            {/* 2. Main Workspace */}
                            <div className="flex-1 flex flex-col mt-2">
                                <div className="flex flex-col bg-[#111113] shadow-xl shadow-black/40">
                                    <div className="border-t border-zinc-800/30">
                                        <ProfileTable
                                            data={filteredProfiles}
                                            bwProfiles={bwProfiles}
                                            loading={loading}
                                            onEdit={(p) => { setEditingProfile(p); setIsProfileModalOpen(true); }}
                                            onDelete={handleProfileDelete}
                                            onRefresh={fetchData}
                                        />
                                    </div>
                                </div>
                            </div>
                        </>
                    ) : (
                        <>
                            {/* 1. Observability Grid */}
                            <section className="bg-[#0c0c0e]">
                                <BandwidthObservabilityGrid stats={bandwidthStats} />
                            </section>

                            {/* 2. Main Workspace */}
                            <div className="flex-1 flex flex-col mt-2">
                                <div className="flex flex-col bg-[#111113] shadow-xl shadow-black/40">
                                    <div className="border-t border-zinc-800/30">
                                        <BandwidthProfileTable
                                            data={filteredBwProfiles}
                                            loading={loading}
                                            onEdit={(p) => { setEditingBwProfile(p); setIsBwModalOpen(true); }}
                                            onDelete={handleBwDelete}
                                            onRefresh={fetchData}
                                        />
                                    </div>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </main>

            {/* Modals */}
            <ProfileCreateModal
                isOpen={isProfileModalOpen}
                onClose={() => setIsProfileModalOpen(false)}
                onSubmit={handleProfileSubmit}
                initialData={modalInitialData}
                isEditing={!!editingProfile}
                bwProfiles={bwProfiles}
                isSubmitting={isSubmittingProfile}
                onManageTemplates={() => setActiveTab('qos')}
            />

            <AnimatePresence>
                {isBwModalOpen && (
                    <BandwidthProfileModal
                        isOpen={isBwModalOpen}
                        onClose={() => setIsBwModalOpen(false)}
                        onSubmit={handleBwSubmit}
                        initialData={editingBwProfile}
                        isSubmitting={isSubmittingBw}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}
