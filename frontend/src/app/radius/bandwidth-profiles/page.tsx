// [2026-05-04] Antigravity
// CHANGE  : Created Bandwidth Profiles registry page with high-density "Pure Enterprise Zinc" design
// REASON  : Supporting centralized management of QoS templates
// IMPACT  : RADIUS Management Plane
// REF     : BANDWIDTH-MGMT-IMPL

'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { 
    getBandwidthProfiles, 
    createBandwidthProfile, 
    updateBandwidthProfile, 
    deleteBandwidthProfile 
} from '@/services/radiusApi';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { 
    IconPlus as Plus,
    IconBolt as Bolt
} from '@tabler/icons-react';
import { motion } from 'framer-motion';
import type { BandwidthProfile, BandwidthProfileCreate, BandwidthProfileUpdate } from '@/types';
import { TieredBreadcrumbs } from '@/components/features/monitoring/TieredBreadcrumbs';
import { BandwidthProfileTable } from '@/components/features/radius/qos/BandwidthProfileTable';
import { BandwidthProfileModal } from '@/components/features/radius/qos/BandwidthProfileModal';

export default function BandwidthProfilesPage() {
    const [profiles, setProfiles] = useState<BandwidthProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingProfile, setEditingProfile] = useState<BandwidthProfile | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const data = await getBandwidthProfiles();
            setProfiles(Array.isArray(data) ? data : []);
        } catch {
            showError("Fetch Failed", "Could not load bandwidth templates.");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void fetchData();
    }, [fetchData]);

    const handleSubmit = async (formData: BandwidthProfileCreate) => {
        setIsSubmitting(true);
        try {
            if (editingProfile) {
                await updateBandwidthProfile(editingProfile.id, formData as BandwidthProfileUpdate);
                showSuccess("Template Updated", `${formData.name} has been synchronized.`);
            } else {
                await createBandwidthProfile(formData);
                showSuccess("Template Created", `${formData.name} is now available for profiles.`);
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

    const handleDelete = (profile: BandwidthProfile) => {
        confirmDelete(
            profile.name,
            async () => {
                try {
                    await deleteBandwidthProfile(profile.id);
                    showSuccess("Deleted", "Bandwidth template removed.");
                    void fetchData();
                } catch {
                    showError("Deletion Failed", "Template might be in use.");
                }
            }
        );
    };

    const filteredProfiles = useMemo(() => {
        if (!searchQuery) return profiles;
        const q = searchQuery.toLowerCase();
        return profiles.filter(p => 
            p.name.toLowerCase().includes(q) || 
            p.description?.toLowerCase().includes(q)
        );
    }, [profiles, searchQuery]);

    return (
        <PageContainer>
            <div className="flex flex-col gap-1 mb-8">
                <TieredBreadcrumbs currentTier="global" />
                <PageHeader
                    title="Bandwidth QoS Templates"
                    subtitle="High-precision traffic control definitions for network access planes."
                    icon={Bolt}
                    actions={
                        <Button 
                            onClick={() => {
                                setEditingProfile(null);
                                setIsModalOpen(true);
                            }}
                            className="bg-primary hover:bg-primary/90 text-white shadow-lg shadow-primary/20"
                        >
                            <Plus className="w-4 h-4 mr-2" /> Create Template
                        </Button>
                    }
                />
            </div>

            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
            >
                <BandwidthProfileTable 
                    data={filteredProfiles}
                    loading={loading}
                    onEdit={(p) => {
                        setEditingProfile(p);
                        setIsModalOpen(true);
                    }}
                    onDelete={handleDelete}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    onRefresh={fetchData}
                />
            </motion.div>

            <BandwidthProfileModal 
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSubmit={handleSubmit}
                initialData={editingProfile}
                isSubmitting={isSubmitting}
            />
        </PageContainer>
    );
}
