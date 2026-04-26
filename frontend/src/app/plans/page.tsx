'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Internet Plans Management
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Billing plan configuration with:
 * - Prepaid/postpaid plan types
 * - Bandwidth profile assignment
 * - Quota and validity settings
 * - Pricing in multiple currencies
 * 
 * @module pages/plans
 * @author CNIAP Team
 */

import { DataTable } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Label } from '@/components/ui/Label';
import { LayoutGrid } from 'lucide-react';
import { Checkbox } from '@/components/ui/Checkbox';
import type { BandwidthProfile, InternetPlan, InternetPlanCreate } from '@/types';
import { PlanType } from '@/types';
import { apiFetch } from '@/lib/api-client';
import React, { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';

export default function PlansPage() {
    const { showError, showSuccess } = useToast();
    const { confirmDelete } = useConfirmAction();
    const [plans, setPlans] = useState<InternetPlan[]>([]);
    const [profiles, setProfiles] = useState<BandwidthProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingPlan, setEditingPlan] = useState<InternetPlan | null>(null);

    // Form State
    const [formData, setFormData] = useState<InternetPlanCreate>({
        name: '',
        slug: '',
        type: PlanType.PREPAID_QUOTA,
        price: 0,
        currency: 'IDR',
        validity_days: 30,
        simultaneous_use: 1,
        is_active: true,
        bandwidth_profile_id: null,
        max_total_octets: null,
        max_daily_octets: null,
        max_session_seconds: null
    });

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [plansData, profilesData] = await Promise.all([
                apiFetch<InternetPlan[]>('/billing/internet-plans'),
                apiFetch<BandwidthProfile[]>('/billing/bandwidth-profiles')
            ]);
            setPlans(plansData);
            setProfiles(profilesData);
        } catch (error) {
            console.error("Failed to fetch billing data", error);
            showError("Error", "Failed to load plans data");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchData]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingPlan) {
                await apiFetch(`/billing/internet-plans/${editingPlan.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify(formData)
                });
                showSuccess("Success", "Plan updated successfully");
            } else {
                await apiFetch('/billing/internet-plans', {
                    method: 'POST',
                    body: JSON.stringify(formData)
                });
                showSuccess("Success", "Plan created successfully");
            }
            setIsModalOpen(false);
            fetchData();
            resetForm();
        } catch (error) {
            showError("Operation failed", (error as Error).message);
        }
    };

    const handleDelete = (plan: InternetPlan) => {
        confirmDelete(
            `plan "${plan.name}"`,
            async () => {
                try {
                    await apiFetch(`/billing/internet-plans/${plan.id}`, { method: 'DELETE' });
                    showSuccess('Success', 'Plan deleted successfully');
                    void fetchData();
                } catch {
                    showError('Error', 'Failed to delete plan');
                }
            }
        );
    };

    const openCreate = () => {
        setEditingPlan(null);
        resetForm();
        setIsModalOpen(true);
    };

    const openEdit = (plan: InternetPlan) => {
        setEditingPlan(plan);
        setFormData({
            name: plan.name,
            slug: plan.slug,
            type: plan.type,
            price: plan.price,
            currency: plan.currency,
            validity_days: plan.validity_days,
            simultaneous_use: plan.simultaneous_use,
            is_active: plan.is_active,
            bandwidth_profile_id: plan.bandwidth_profile_id,
            max_total_octets: plan.max_total_octets,
            max_daily_octets: plan.max_daily_octets,
            max_session_seconds: plan.max_session_seconds
        });
        setIsModalOpen(true);
    };

    const resetForm = () => {
        setFormData({
            name: '',
            slug: '',
            type: PlanType.PREPAID_QUOTA,
            price: 0,
            currency: 'IDR',
            validity_days: 30,
            simultaneous_use: 1,
            is_active: true,
            bandwidth_profile_id: null,
            max_total_octets: null,
            max_daily_octets: null,
            max_session_seconds: null
        });
    };

    const formatPrice = (price: number, currency: string) => {
        return new Intl.NumberFormat('id-ID', { style: 'currency', currency }).format(price);
    };

    const columns = [
        { header: 'Name', accessorKey: 'name' as keyof InternetPlan },
        {
            header: 'Price',
            cell: (p: InternetPlan) => formatPrice(p.price, p.currency)
        },
        { header: 'Type', accessorKey: 'type' as keyof InternetPlan },
        { header: 'Validity (Days)', accessorKey: 'validity_days' as keyof InternetPlan },
        {
            header: 'Profile',
            cell: (p: InternetPlan) => p.bandwidth_profile?.name || '-'
        },
        {
            header: 'Status',
            cell: (p: InternetPlan) => (
                <Badge variant={p.is_active ? 'success' : 'secondary'}>
                    {p.is_active ? 'Active' : 'Inactive'}
                </Badge>
            )
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                title="Internet Plans"
                subtitle="Manage billing plans, pricing, and bandwidth profiles."
                icon={LayoutGrid}
                breadcrumbs={[{ label: 'Billing' }, { label: 'Plans' }]}
                actions={
                    <Button
                        variant="default"
                        onClick={openCreate}
                        className="shadow-xl shadow-[rgba(6,182,212,0.2)] font-black uppercase tracking-widest text-[10px]"
                    >
                        Create New Plan
                    </Button>
                }
            />

            <div className="mt-6 glass-card border-[rgba(255,255,255,0.05)] overflow-hidden rounded-2xl">
                <DataTable
                    title="Active Internet Plans"
                    data={plans}
                    columns={columns}
                    loading={loading}
                    onRefresh={fetchData}
                    onCreate={openCreate}
                    onEdit={openEdit}
                    onDelete={handleDelete}
                />
            </div>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingPlan ? 'Edit Plan' : 'Create New Plan'}
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Plan Name</Label>
                            <Input
                                required
                                value={formData.name}
                                onChange={e => {
                                    const val = e.target.value;
                                    setFormData({
                                        ...formData,
                                        name: val,
                                        slug: val.toLowerCase().replace(/[^a-z0-9]/g, '-')
                                    })
                                }}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Slug</Label>
                            <Input
                                required
                                value={formData.slug}
                                readOnly
                                className="text-muted-foreground bg-secondary/50"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Price</Label>
                            <Input
                                type="number"
                                required
                                value={formData.price}
                                onChange={e => setFormData({ ...formData, price: parseFloat(e.target.value) })}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Type</Label>
                            <Select
                                value={formData.type}
                                onValueChange={(val) => setFormData({ ...formData, type: val as PlanType })}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Select type" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="postpaid">Postpaid</SelectItem>
                                    <SelectItem value="prepaid_quota">Prepaid Quota</SelectItem>
                                    <SelectItem value="prepaid_time">Prepaid Time</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Validity (Days)</Label>
                            <Input
                                type="number"
                                required
                                value={formData.validity_days}
                                onChange={e => setFormData({ ...formData, validity_days: parseInt(e.target.value) })}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Simultaneous Use</Label>
                            <Input
                                type="number"
                                required
                                value={formData.simultaneous_use}
                                onChange={e => setFormData({ ...formData, simultaneous_use: parseInt(e.target.value) })}
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>Bandwidth Profile</Label>
                        <Select
                            value={formData.bandwidth_profile_id?.toString() || "none"}
                            onValueChange={(val) => setFormData({ ...formData, bandwidth_profile_id: val === "none" ? null : parseInt(val) })}
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="Select profile" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="none">-- No Profile --</SelectItem>
                                {profiles.map(p => (
                                    <SelectItem key={p.id} value={p.id.toString()}>
                                        {p.name} ({p.download_limit_kbps}k/{p.upload_limit_kbps}k)
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="flex items-center space-x-2 pt-2">
                        <Checkbox
                            id="is_active"
                            checked={formData.is_active}
                            onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked as boolean })}
                        />
                        <Label htmlFor="is_active" className="cursor-pointer">Active Plan</Label>
                    </div>

                    <div className="flex justify-end gap-3 mt-6">
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setIsModalOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit">
                            {editingPlan ? 'Update Plan' : 'Create Plan'}
                        </Button>
                    </div>
                </form>
            </Modal>
        </PageContainer>
    );
}
