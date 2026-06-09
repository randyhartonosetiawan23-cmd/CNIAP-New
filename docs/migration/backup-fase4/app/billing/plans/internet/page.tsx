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
                apiFetch<InternetPlan[] | { data: InternetPlan[] }>('/billing/internet-plans'),
                apiFetch<BandwidthProfile[] | { data: BandwidthProfile[] }>('/billing/bandwidth-profiles'),
            ]);
            
            // Defensive handling for internet plans
            const pData = plansData && typeof plansData === 'object' && 'data' in plansData ? plansData.data : plansData;
            setPlans(Array.isArray(pData) ? pData : []);
            
            // Defensive handling for bandwidth profiles
            const bData = profilesData && typeof profilesData === 'object' && 'data' in profilesData ? profilesData.data : profilesData;
            setProfiles(Array.isArray(bData) ? bData : []);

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
                open={isModalOpen}
                onOpenChange={setIsModalOpen}
                title={editingPlan ? 'Edit Plan' : 'Create New Plan'}
                size="lg"
            >
                <form onSubmit={handleSubmit} className="space-y-6 max-h-[75vh] overflow-y-auto px-1 py-2">
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                        <div className="grid grid-cols-2 gap-5">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Plan Name</label>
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
                                    className="bg-black/20 h-10 border-white/5 text-sm font-bold tracking-tight"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Slug</label>
                                <Input
                                    required
                                    value={formData.slug}
                                    readOnly
                                    className="bg-black/40 border-white/5 h-10 text-xs font-mono text-slate-500 cursor-not-allowed"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-5">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Price</label>
                                <Input
                                    type="number"
                                    required
                                    value={formData.price}
                                    onChange={e => setFormData({ ...formData, price: parseFloat(e.target.value) })}
                                    className="bg-black/20 h-10 border-white/5 text-sm font-bold"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Type</label>
                                <Select
                                    value={formData.type}
                                    onValueChange={(val) => setFormData({ ...formData, type: val as PlanType })}
                                >
                                    <SelectTrigger className="bg-black/20 h-10 border-white/5">
                                        <SelectValue placeholder="Select type" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-slate-900 border-white/10">
                                        <SelectItem value="postpaid">Postpaid</SelectItem>
                                        <SelectItem value="prepaid_quota">Prepaid Quota</SelectItem>
                                        <SelectItem value="prepaid_time">Prepaid Time</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-5">
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Validity (Days)</label>
                                <Input
                                    type="number"
                                    required
                                    value={formData.validity_days}
                                    onChange={e => setFormData({ ...formData, validity_days: parseInt(e.target.value) })}
                                    className="bg-black/20 h-10 border-white/5 text-sm font-bold text-center font-mono"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Simultaneous Use</label>
                                <Input
                                    type="number"
                                    required
                                    value={formData.simultaneous_use}
                                    onChange={e => setFormData({ ...formData, simultaneous_use: parseInt(e.target.value) })}
                                    className="bg-black/20 h-10 border-white/5 text-sm font-bold text-center font-mono"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Bandwidth Profile</label>
                            <Select
                                value={formData.bandwidth_profile_id?.toString() || "none"}
                                onValueChange={(val) => setFormData({ ...formData, bandwidth_profile_id: val === "none" ? null : parseInt(val) })}
                            >
                                <SelectTrigger className="bg-black/20 h-10 border-white/5">
                                    <SelectValue placeholder="Select profile" />
                                </SelectTrigger>
                                <SelectContent className="bg-slate-900 border-white/10">
                                    <SelectItem value="none">-- No Profile --</SelectItem>
                                    {profiles.map(p => (
                                        <SelectItem key={p.id} value={p.id.toString()}>
                                            {p.name} ({p.download_limit ? `${Math.round(p.download_limit / 1000)}k` : 'unlmt'}/{p.upload_limit ? `${Math.round(p.upload_limit / 1000)}k` : 'unlmt'})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-white/5">
                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                            <Checkbox
                                id="is_active"
                                checked={formData.is_active}
                                onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked as boolean })}
                                className="border-white/20 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                            />
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Activate Immediately</span>
                        </label>

                        <div className="flex items-center gap-3">
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setIsModalOpen(false)}
                                className="h-9 px-5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-white"
                            >
                                Discard
                            </Button>
                            <Button 
                                type="submit"
                                className="h-9 px-6 bg-linear-to-r from-cyan-500 to-indigo-600 border-none text-white font-black text-[10px] tracking-[0.15em] uppercase rounded-lg hover:opacity-90 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-[0_0_20px_rgba(6,182,212,0.25)]"
                            >
                                {editingPlan ? 'Save Changes' : 'Create Plan'}
                            </Button>
                        </div>
                    </div>
                </form>
            </Modal>
        </PageContainer>
    );
}
