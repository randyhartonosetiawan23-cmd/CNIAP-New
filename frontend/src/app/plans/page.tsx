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
import type { BandwidthProfile, InternetPlan, InternetPlanCreate} from '@/types';
import { PlanType } from '@/types';
import { apiFetch } from '@/utils/api';
import React, { useEffect, useState } from 'react';

export default function PlansPage() {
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

    const fetchData = async () => {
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
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingPlan) {
                await apiFetch(`/billing/internet-plans/${editingPlan.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify(formData)
                });
            } else {
                await apiFetch('/billing/internet-plans', {
                    method: 'POST',
                    body: JSON.stringify(formData)
                });
            }
            setIsModalOpen(false);
            fetchData();
            resetForm();
        } catch (error) {
            alert('Operation failed: ' + (error as Error).message);
        }
    };

    const handleDelete = async (plan: InternetPlan) => {
        if (!confirm(`Delete plan ${plan.name}?`)) return;
        try {
            await apiFetch(`/billing/internet-plans/${plan.id}`, { method: 'DELETE' });
            fetchData();
        } catch {
            alert('Failed to delete plan');
        }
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
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${p.is_active ? 'bg-emerald-500/10 text-emerald-500' : 'bg-gray-500/10 text-gray-500'}`}>
                    {p.is_active ? 'Active' : 'Inactive'}
                </span>
            )
        },
    ];

    return (
        <div className="p-6 animate-fade-in">
            <DataTable
                title="Internet Plans"
                data={plans}
                columns={columns}
                loading={loading}
                onRefresh={fetchData}
                onCreate={openCreate}
                onEdit={openEdit}
                onDelete={handleDelete}
            />

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingPlan ? 'Edit Plan' : 'Create New Plan'}
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium mb-1">Plan Name</label>
                            <input
                                type="text"
                                required
                                className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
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
                        <div>
                            <label className="block text-sm font-medium mb-1">Slug</label>
                            <input
                                type="text"
                                required
                                className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary text-muted-foreground"
                                value={formData.slug}
                                readOnly
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium mb-1">Price</label>
                            <input
                                type="number"
                                required
                                className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
                                value={formData.price}
                                onChange={e => setFormData({ ...formData, price: parseFloat(e.target.value) })}
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Type</label>
                            <select
                                className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
                                value={formData.type}
                                onChange={e => setFormData({ ...formData, type: e.target.value as PlanType })}
                            >
                                <option value="postpaid">Postpaid</option>
                                <option value="prepaid_quota">Prepaid Quota</option>
                                <option value="prepaid_time">Prepaid Time</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium mb-1">Validity (Days)</label>
                            <input
                                type="number"
                                required
                                className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
                                value={formData.validity_days}
                                onChange={e => setFormData({ ...formData, validity_days: parseInt(e.target.value) })}
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-1">Simultaneous Use</label>
                            <input
                                type="number"
                                required
                                className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
                                value={formData.simultaneous_use}
                                onChange={e => setFormData({ ...formData, simultaneous_use: parseInt(e.target.value) })}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Bandwidth Profile</label>
                        <select
                            className="w-full bg-secondary/50 border border-border rounded-lg px-3 py-2 outline-none focus:ring-1 focus:ring-primary"
                            value={formData.bandwidth_profile_id || ''}
                            onChange={e => setFormData({ ...formData, bandwidth_profile_id: e.target.value ? parseInt(e.target.value) : null })}
                        >
                            <option value="">-- No Profile --</option>
                            {profiles.map(p => (
                                <option key={p.id} value={p.id}>{p.name} ({p.download_limit_kbps}k/{p.upload_limit_kbps}k)</option>
                            ))}
                        </select>
                    </div>

                    <div className="flex items-center gap-2 mt-2">
                        <input
                            type="checkbox"
                            id="is_active"
                            checked={formData.is_active}
                            onChange={e => setFormData({ ...formData, is_active: e.target.checked })}
                            className="rounded border-border bg-secondary/50"
                        />
                        <label htmlFor="is_active" className="text-sm font-medium">Active Plan</label>
                    </div>

                    <div className="flex justify-end gap-3 mt-6">
                        <button
                            type="button"
                            onClick={() => setIsModalOpen(false)}
                            className="px-4 py-2 text-sm text-muted-foreground hover:text-foreground"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90"
                        >
                            {editingPlan ? 'Update Plan' : 'Create Plan'}
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
