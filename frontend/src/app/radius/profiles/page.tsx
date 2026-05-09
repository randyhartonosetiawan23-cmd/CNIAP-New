// [2026-05-04] Antigravity
// CHANGE  : Consolidated RADIUS Profiles and Bandwidth Templates into a unified tabbed interface
// REASON  : Simplifies management plane and aligns with user request for non-separate templates
// IMPACT  : RADIUS Management UI
// REF     : UI-CONSOLIDATION-2026

'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Tabs, TabPanel } from '@/components/ui/Tabs';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { motion, AnimatePresence } from 'framer-motion';
import {
    IconPlus as Plus,
    IconShieldLock as Shield,
    IconBolt as Bolt,
} from '@tabler/icons-react';

// Radius Profile Components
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
import {
    DEFAULT_PROFILE_FILTERS,
    type ProfileFilters
} from '@/components/features/radius/profiles/profile-management.types';

// QoS Components
import { BandwidthProfileTable } from '@/components/features/radius/qos/BandwidthProfileTable';
import { BandwidthProfileModal } from '@/components/features/radius/qos/BandwidthProfileModal';
import { BandwidthStats } from '@/components/features/radius/qos/BandwidthStats';
import { BandwidthInventoryControls } from '@/components/features/radius/qos/BandwidthInventoryControls';
import {
    getBandwidthProfiles,
    createBandwidthProfile,
    updateBandwidthProfile,
    deleteBandwidthProfile
} from '@/services/radiusApi';
import {
    DEFAULT_BANDWIDTH_FILTERS,
    type BandwidthFilters,
    type SavedBandwidthFilter
} from '@/components/features/radius/qos/bandwidth-inventory.types';

import { TieredBreadcrumbs } from '@/components/features/monitoring/TieredBreadcrumbs';
import { IndustrialRegistry } from '@/components/ui/IndustrialRegistry';
import type {
    RadiusProfile,
    RadiusProfileCreate,
    RadiusProfileUpdate,
    BandwidthProfile,
    BandwidthProfileCreate,
    BandwidthProfileUpdate
} from '@/types';

// Storage Keys
const PROFILE_FILTER_KEY = 'profile-inventory-filters-v1';
const PROFILE_PRESET_KEY = 'profile-inventory-presets-v1';
const BW_FILTER_KEY = 'bandwidth-inventory-filters-v1';
const BW_SAVED_KEY = 'bandwidth-inventory-saved-filters-v1';

type ApiEnvelope<T> = {
    items?: T[];
    data?: T[];
};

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

function extractItems<T>(payload: unknown): T[] {
    if (Array.isArray(payload)) {
        return payload as T[];
    }

    if (payload && typeof payload === 'object') {
        const envelope = payload as ApiEnvelope<T>;
        return envelope.items || envelope.data || [];
    }

    return [];
}

export default function RadiusProfilesPage() {
    // Shared State
    const [activeTab, setActiveTab] = useState('groups');
    const [loading, setLoading] = useState(true);
    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

    // === GROUP STATE ===
    const [profiles, setProfiles] = useState<RadiusProfile[]>([]);
    const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
    const [editingProfile, setEditingProfile] = useState<RadiusProfile | null>(null);
    const [isSubmittingProfile, setIsSubmittingProfile] = useState(false);

    const [profileFilters, setProfileFilters] = useState<ProfileFilters>(() => readStoredJson(PROFILE_FILTER_KEY, DEFAULT_PROFILE_FILTERS));
    const [isProfileFilterOpen, setIsProfileFilterOpen] = useState(false);
    const [profilePresets, setProfilePresets] = useState<{ id: string; name: string; filters: ProfileFilters }[]>(() => readStoredJson(PROFILE_PRESET_KEY, []));
    const [profilePresetName, setProfilePresetName] = useState('');

    // === QOS STATE ===
    const [bwProfiles, setBwProfiles] = useState<BandwidthProfile[]>([]);
    const [isBwModalOpen, setIsBwModalOpen] = useState(false);
    const [editingBwProfile, setEditingBwProfile] = useState<BandwidthProfile | null>(null);
    const [isSubmittingBw, setIsSubmittingBw] = useState(false);

    const [bwFilters, setBwFilters] = useState<BandwidthFilters>(() => readStoredJson(BW_FILTER_KEY, DEFAULT_BANDWIDTH_FILTERS));
    const [bwSavedFilters, setBwSavedFilters] = useState<SavedBandwidthFilter[]>(() => readStoredJson(BW_SAVED_KEY, []));
    const [isBwFilterOpen, setIsBwFilterOpen] = useState(false);
    const [bwPresetName, setBwPresetName] = useState('');

    // Effects for storage
    useEffect(() => { writeStoredJson(PROFILE_FILTER_KEY, profileFilters); }, [profileFilters]);
    useEffect(() => { writeStoredJson(PROFILE_PRESET_KEY, profilePresets); }, [profilePresets]);
    useEffect(() => { writeStoredJson(BW_FILTER_KEY, bwFilters); }, [bwFilters]);
    useEffect(() => { writeStoredJson(BW_SAVED_KEY, bwSavedFilters); }, [bwSavedFilters]);

    // Combined Fetch Data
    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [pList, bList] = await Promise.all([
                getRadiusProfiles() as Promise<unknown>,
                getBandwidthProfiles() as Promise<unknown>
            ]);

            setProfiles(extractItems<RadiusProfile>(pList));

            setBwProfiles(extractItems<BandwidthProfile>(bList));
        } catch {
            showError("Fetch Failed", "Could not synchronize with core services.");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void fetchData();
        }, 0);

        return () => window.clearTimeout(timer);
    }, [fetchData]);

    // === GROUP HANDLERS ===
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
            void fetchData();
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Operational failure.";
            showError("Transaction Failed", message);
            throw error;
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
                    void fetchData();
                } catch (error: unknown) {
                    showError('Purge Failed', error instanceof Error ? error.message : "Failure.");
                }
            },
            'This action will affect all assigned users.'
        );
    };

    // === QOS HANDLERS ===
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
            void fetchData();
        } catch (error: unknown) {
            showError("Transaction Fault", error instanceof Error ? error.message : "Failure.");
            throw error;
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
                    void fetchData();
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
        return bwProfiles.filter(p => {
            const matchesQuery = !bwFilters.query ||
                p.name.toLowerCase().includes(bwFilters.query.toLowerCase()) ||
                p.description?.toLowerCase().includes(bwFilters.query.toLowerCase());

            const matchesPriority = bwFilters.priorities.length === 0 ||
                bwFilters.priorities.includes(p.priority);

            const matchesBurst = bwFilters.hasBurst === null ||
                (bwFilters.hasBurst === true && !!(p.download_burst_limit || p.upload_burst_limit)) ||
                (bwFilters.hasBurst === false && !(p.download_burst_limit || p.upload_burst_limit));

            return matchesQuery && matchesPriority && matchesBurst;
        });
    }, [bwProfiles, bwFilters]);

    const groupStats = useMemo(() => ({
        total: profiles.length,
        active: profiles.filter(p => p.is_active).length,
        disabled: profiles.filter(p => !p.is_active).length,
        withQos: profiles.filter(p => p.bandwidth_profile_id).length,
        qosCoverage: profiles.length > 0 ? Math.round((profiles.filter(p => p.bandwidth_profile_id).length / profiles.length) * 100) : 0,
        concurrencyTotal: profiles.reduce((acc, p) => acc + (p.simultaneous_use || 0), 0)
    }), [profiles]);

    const modalInitialData = useMemo(() => {
        if (editingProfile) {
            // [2026-05-06]
            // CHANGE  : Deeply sanitize profile and nested attributes
            // REASON  : Backend has extra="forbid" on all schemas. 
            //           Spreading { ...editingProfile } includes internal fields like id, version, etc.
            // IMPACT  : Reliability of Profile Modification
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
                // Sanitise attributes too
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
        <PageContainer>
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-8 pb-20"
            >
                <div className="flex flex-col gap-1">
                    <TieredBreadcrumbs currentTier="global" />
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-2 border-b border-border">
                        <PageHeader
                            title={
                                <div className="flex items-center gap-4">
                                    <div className="p-2.5 rounded-none bg-surface-0 border border-border shadow-none">
                                        <Shield className="w-6 h-6 text-foreground" />
                                    </div>
                                    <div className="flex flex-col">
                                        <div className="flex items-center gap-3">
                                            <span className="text-foreground font-black tracking-tight text-2xl uppercase">
                                                Registry Management
                                            </span>
                                            <div className="px-2 py-0.5 rounded-none bg-surface-2 border border-border text-[9px] font-bold uppercase tracking-widest text-foreground-muted">
                                                Unified Policy
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="text-[10px] text-foreground-muted font-bold tracking-widest uppercase">
                                                Authoritative RADIUS Profiles & QoS Templates
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            }
                            subtitle="Consolidated registry of user groups, bandwidth strategies, and industrial QoS priorities."
                            actions={(
                                <div className="flex items-center gap-3">
                                    {activeTab === 'groups' ? (
                                        <Button
                                            variant="default"
                                            size="sm"
                                            onClick={() => { setEditingProfile(null); setIsProfileModalOpen(true); }}
                                            className="h-10 font-bold tracking-widest px-6 uppercase text-[10px] rounded-none bg-foreground text-background hover:bg-foreground/90 transition-all border-none focus-ring"
                                        >
                                            <Plus className="w-4 h-4 mr-2 stroke-[3px]" /> New Profile
                                        </Button>
                                    ) : (
                                        <Button
                                            variant="default"
                                            size="sm"
                                            onClick={() => { setEditingBwProfile(null); setIsBwModalOpen(true); }}
                                            className="h-10 font-bold tracking-widest px-6 uppercase text-[10px] rounded-none bg-foreground text-background hover:bg-foreground/90 transition-all border-none focus-ring"
                                        >
                                            <Plus className="w-4 h-4 mr-2 stroke-[3px]" /> Commit Template
                                        </Button>
                                    )}
                                </div>
                            )}
                        />

                        <div className="flex items-center self-end md:self-auto mb-1">
                            <Tabs
                                tabs={[
                                    { id: 'groups', label: 'Service Policies (Groups)', icon: <Shield size={14} /> },
                                    { id: 'qos', label: 'QoS Templates', icon: <Bolt size={14} /> }
                                ]}
                                defaultTab={activeTab}
                                onChange={setActiveTab}
                                className="bg-surface-0 border border-border p-1 rounded-none shadow-none"
                            />
                        </div>
                    </div>
                </div>

                <TabPanel value="groups" activeTab={activeTab}>
                    <div className="space-y-8">
                        <IndustrialRegistry transparent>
                            <ProfileStats stats={groupStats} loading={loading} />
                        </IndustrialRegistry>

                        <IndustrialRegistry transparent className="!p-0">
                            <div className="space-y-6">
                                <ProfileInventoryControls
                                    filters={profileFilters}
                                    setFilters={setProfileFilters}
                                    savedPresets={profilePresets}
                                    setSavedPresets={setProfilePresets}
                                    presetName={profilePresetName}
                                    setPresetName={setProfilePresetName}
                                    isFilterPanelOpen={isProfileFilterOpen}
                                    setIsFilterPanelOpen={setIsProfileFilterOpen}
                                    isRefreshing={loading}
                                    onRefresh={fetchData}
                                    onClearFilters={() => setProfileFilters(DEFAULT_PROFILE_FILTERS)}
                                    activeFiltersCount={0} // Logic needed if multi-select
                                    filteredCount={filteredProfiles.length}
                                    totalCount={profiles.length}
                                />

                                <ProfileTable
                                    data={filteredProfiles}
                                    bwProfiles={bwProfiles}
                                    loading={loading}
                                    onEdit={(p) => { setEditingProfile(p); setIsProfileModalOpen(true); }}
                                    onDelete={handleProfileDelete}
                                    onRefresh={fetchData}
                                />
                            </div>
                        </IndustrialRegistry>
                    </div>
                </TabPanel>

                <TabPanel value="qos" activeTab={activeTab}>
                    <div className="space-y-8">
                        <IndustrialRegistry transparent>
                            <div className="flex flex-col gap-6">
                                <div className="flex items-center gap-2.5 px-1">
                                    <div className="w-1.5 h-1.5 bg-foreground-muted rounded-none" />
                                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-foreground-muted">Telemetry Plane</span>
                                </div>
                                <BandwidthStats profiles={bwProfiles} />
                            </div>
                        </IndustrialRegistry>

                        <IndustrialRegistry transparent>
                            <div className="flex flex-col gap-6">
                                <div className="flex items-center gap-2.5 px-1">
                                    <div className="w-1.5 h-1.5 bg-foreground-muted rounded-none" />
                                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-foreground-muted">Registry Scope</span>
                                </div>
                                <BandwidthInventoryControls
                                    filters={bwFilters}
                                    setFilters={setBwFilters}
                                    savedFilters={bwSavedFilters}
                                    setSavedFilters={setBwSavedFilters}
                                    presetName={bwPresetName}
                                    setPresetName={setBwPresetName}
                                    isFilterPanelOpen={isBwFilterOpen}
                                    setIsFilterPanelOpen={setIsBwFilterOpen}
                                    isRefreshing={loading}
                                    onRefresh={fetchData}
                                    onClearFilters={() => setBwFilters(DEFAULT_BANDWIDTH_FILTERS)}
                                    activeFiltersCount={0}
                                    filteredCount={filteredBwProfiles.length}
                                    totalCount={bwProfiles.length}
                                />
                            </div>
                        </IndustrialRegistry>

                        <div className="relative">
                            <BandwidthProfileTable
                                data={filteredBwProfiles}
                                loading={loading}
                                onEdit={(p) => {
                                    setEditingBwProfile(p);
                                    setIsBwModalOpen(true);
                                }}
                                onDelete={handleBwDelete}
                                onRefresh={fetchData}
                                totalCount={bwProfiles.length}
                            />
                        </div>
                    </div>
                </TabPanel>
            </motion.div>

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
        </PageContainer>
    );
}
