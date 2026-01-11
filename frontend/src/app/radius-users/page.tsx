'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - RADIUS Users Management
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Full CRUD management for FreeRADIUS users with:
 * - User creation/editing with group assignments
 * - Password management
 * - Custom RADIUS attributes
 * - Activity metrics and exports
 * 
 * @module pages/radius-users
 * @author CNIAP Team
 */

import React, { useEffect, useState, useMemo } from 'react';
import { apiFetch } from '@/utils/api';
import type { RadiusUser, RadiusUserCreate, RadiusUserUpdate } from '@/types';
import { DataTable } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { PageContainer, PageHeader } from '@/components/ui/PageContainer';
import { MetricCard } from '@/components/ui/MetricCard';
import { GlassButton } from '@/components/ui/GlassButton';
import { PremiumInput } from '@/components/ui/PremiumInput';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Textarea } from '@/components/ui/textarea';
import { User, Key, Plus, X, Users, Activity, ShieldCheck, Download } from 'lucide-react';
import { useToast } from '@/context/ToastContext';

// Usage Stats Type
interface UsageStats {
    total_bytes_out: number;
    total_bytes_in: number;
    total_sessions: number;
    total_duration_seconds: number;
}

export default function RadiusUsersPage() {
    const [users, setUsers] = useState<RadiusUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<RadiusUser | null>(null);
    const { showSuccess, showError } = useToast();

    // Form State
    const [formData, setFormData] = useState<RadiusUserCreate>({
        username: '',
        password: '',
        comment: '',
        groups: [],
        custom_attributes: []
    });
    const [newGroup, setNewGroup] = useState('');

    // Metrics Calculation
    const metrics = useMemo(() => {
        const total = users.length;
        const active = users.filter(u => u.is_active !== false).length; // Assuming is_active default true
        const withGroups = users.filter(u => u.groups.length > 0).length;
        return { total, active, withGroups };
    }, [users]);

    const fetchUsers = React.useCallback(async () => {
        setLoading(true);
        try {
            const data = await apiFetch<RadiusUser[]>('/radius/users');
            setUsers(data);
        } catch (error) {
            console.error("Failed to fetch radius users", error);
            showError("Fetch Failed", "Could not load user list.");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        fetchUsers();
    }, [fetchUsers]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingUser) {
                // Update
                const payload: RadiusUserUpdate = {
                    comment: formData.comment || undefined,
                    groups: formData.groups,
                    password: formData.password || undefined
                };
                if (!payload.password) delete payload.password;

                await apiFetch(`/radius/users/${editingUser.username}`, {
                    method: 'PATCH',
                    body: JSON.stringify(payload)
                });
                showSuccess("User Updated", `Successfully updated ${editingUser.username}`);
            } else {
                // Create
                await apiFetch('/radius/users', {
                    method: 'POST',
                    body: JSON.stringify(formData)
                });
                showSuccess("User Created", `Successfully created ${formData.username}`);
            }
            setIsModalOpen(false);
            fetchUsers();
            resetForm();
        } catch (error) {
            showError("Operation Failed", (error as Error).message);
        }
    };

    const handleDelete = async (user: RadiusUser) => {
        if (!confirm(`Are you sure you want to delete ${user.username}?`)) return;
        try {
            await apiFetch(`/radius/users/${user.username}`, { method: 'DELETE' });
            showSuccess("User Deleted", `${user.username} has been removed.`);
            fetchUsers();
        } catch {
            showError("Delete Failed", "Could not delete user.");
        }
    };

    const openCreate = () => {
        setEditingUser(null);
        resetForm();
        setIsModalOpen(true);
    };

    const openEdit = (user: RadiusUser) => {
        setEditingUser(user);
        setFormData({
            username: user.username,
            password: '',
            comment: user.comment,
            groups: user.groups,
            custom_attributes: user.custom_attributes
        });
        setIsModalOpen(true);
    };

    const resetForm = () => {
        setFormData({ username: '', password: '', comment: '', groups: [], custom_attributes: [] });
        setNewGroup('');
    };

    const addGroup = () => {
        if (newGroup && !formData.groups.includes(newGroup)) {
            setFormData({ ...formData, groups: [...formData.groups, newGroup] });
            setNewGroup('');
        }
    };

    // Usage Modal State
    const [isUsageModalOpen, setIsUsageModalOpen] = useState(false);
    const [usageStats, setUsageStats] = useState<UsageStats | null>(null);
    const [usageLoading, setUsageLoading] = useState(false);

    const openUsageStats = async (username: string) => {
        setIsUsageModalOpen(true);
        setUsageLoading(true);
        setUsageStats(null);
        try {
            // Updated Endpoint: Uses Optimized Backend Service
            const data = await apiFetch<UsageStats>(`/radius/users/${username}/usage?days=30`);
            setUsageStats(data);
        } catch (error) {
            const msg = (error as Error).message;
            // Extract requestId if available (custom ApiError property)
            const reqId = error instanceof Error && 'requestId' in error ? String((error as Error & { requestId?: string }).requestId) : undefined;
            showError("Failed to load usage", msg, reqId);
            setIsUsageModalOpen(false);
        } finally {
            setUsageLoading(false);
        }
    };

    const removeGroup = (group: string) => {
        setFormData({ ...formData, groups: formData.groups.filter(g => g !== group) });
    };

    // Columns Definition
    const columns = [
        {
            header: 'Identity',
            accessorKey: 'username' as keyof RadiusUser,
            cell: (u: RadiusUser) => (
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs uppercase">
                        {u.username.substring(0, 2)}
                    </div>
                    <div>
                        <p className="font-medium text-foreground">{u.username}</p>
                        <p className="text-xs text-foreground-muted">Cleartext-Password</p>
                    </div>
                </div>
            )
        },
        {
            header: 'Profile / Groups',
            cell: (u: RadiusUser) => (
                <div className="flex flex-wrap gap-1">
                    {u.groups.length > 0 ? u.groups.map(g => (
                        <StatusBadge key={g} status="info" label={g} size="sm" />
                    )) : <span className="text-xs text-foreground-muted italic">No Profile</span>}
                </div>
            )
        },
        {
            header: 'Status',
            cell: (u: RadiusUser) => (
                <StatusBadge
                    status={u.is_active === false ? 'destructive' : 'success'}
                    label={u.is_active === false ? 'Disabled' : 'Active'}
                    pulse={u.is_active !== false}
                />
            )
        },
        {
            header: 'Last Modified',
            accessorKey: 'comment' as keyof RadiusUser, // Using comment field for notes currently
            cell: (u: RadiusUser) => <span className="text-sm text-foreground-muted truncate max-w-[150px] block">{u.comment || '-'}</span>
        },
        {
            header: 'Actions',
            cell: (u: RadiusUser) => (
                <div className="flex gap-2 justify-end">
                    <GlassButton size="sm" variant="ghost" onClick={() => openUsageStats(u.username)}>
                        <Activity className="w-4 h-4" />
                    </GlassButton>
                </div>
            )
        }
    ];

    return (
        <PageContainer>
            <PageHeader
                title="RADIUS Users"
                description="Manage network authentication identities, PPPoE accounts, and Hotspot vouchers."
                actions={
                    <div className="flex gap-2">
                        <GlassButton variant="outline" size="sm">
                            <Download className="w-4 h-4 mr-2" /> Export
                        </GlassButton>
                        <GlassButton variant="primary" size="sm" onClick={openCreate}>
                            <Plus className="w-4 h-4 mr-2" /> Add User
                        </GlassButton>
                    </div>
                }
            />

            {/* Metrics Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <MetricCard
                    title="Total Identities"
                    value={metrics.total.toString()}
                    icon={<Users className="w-5 h-5" />}
                    trend={{ value: 2.5, isPositive: true, label: "vs last week" }}
                />
                <MetricCard
                    title="Active Accounts"
                    value={metrics.active.toString()}
                    icon={<Activity className="w-5 h-5" />}
                />
                <MetricCard
                    title="Policy Compliant"
                    value={`${Math.round((metrics.withGroups / metrics.total || 0) * 100)}%`}
                    icon={<ShieldCheck className="w-5 h-5" />}
                />
            </div>

            {/* Main Table */}
            <DataTable
                title="User Directory"
                data={users}
                columns={columns}
                loading={loading}
                onRefresh={fetchUsers}
                enableSearch
                searchPlaceholder="Search by username or group..."
                onEdit={openEdit}
                onDelete={handleDelete}
            />

            {/* Edit/Create Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingUser ? 'Edit Identity' : 'Create New Identity'}
                size="md"
            >
                <form onSubmit={handleSubmit} className="space-y-6">
                    <PremiumInput
                        label="Username"
                        required
                        disabled={!!editingUser}
                        value={formData.username}
                        onChange={e => setFormData({ ...formData, username: e.target.value })}
                        placeholder="john.doe"
                        icon={<User className="w-4 h-4" />}
                    />

                    <PremiumInput
                        label={editingUser ? 'Reset Password (Optional)' : 'Password'}
                        type="text"
                        required={!editingUser}
                        value={formData.password}
                        onChange={e => setFormData({ ...formData, password: e.target.value })}
                        placeholder={editingUser ? "Unchanged" : "SecurePassword123!"}
                        icon={<Key className="w-4 h-4" />}
                    />

                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-foreground-muted uppercase tracking-wider block">
                            Assign Groups
                        </label>
                        <div className="flex gap-2">
                            <PremiumInput
                                value={newGroup}
                                onChange={e => setNewGroup(e.target.value)}
                                placeholder="e.g. 50Mbps-Profile"
                                onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addGroup())}
                                className="flex-1"
                            />
                            <GlassButton type="button" variant="secondary" onClick={addGroup} size="icon">
                                <Plus className="w-4 h-4" />
                            </GlassButton>
                        </div>
                        <div className="flex flex-wrap gap-2 min-h-[40px] p-2">
                            {formData.groups.map(g => (
                                <div key={g} className="flex items-center gap-1 pl-3 pr-1 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium border border-primary/20">
                                    {g}
                                    <button
                                        type="button"
                                        onClick={() => removeGroup(g)}
                                        className="hover:bg-primary/20 rounded-full p-0.5 transition-colors"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                </div>
                            ))}
                            {formData.groups.length === 0 && (
                                <span className="text-foreground-muted text-xs italic px-2">No groups assigned</span>
                            )}
                        </div>
                    </div>

                    <Textarea
                        label="Internal Notes"
                        value={formData.comment || ''}
                        onChange={e => setFormData({ ...formData, comment: e.target.value })}
                        placeholder="Device owner, location, or special instructions..."
                        rows={3}
                        className="bg-background/50 border-border focus:border-primary rounded-lg"
                    />

                    <div className="flex justify-end gap-3 pt-4">
                        <GlassButton type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>
                            Cancel
                        </GlassButton>
                        <GlassButton type="submit" variant="primary" isLoading={loading && isModalOpen}>
                            {editingUser ? 'Save Changes' : 'Create Identity'}
                        </GlassButton>
                    </div>
                </form>
            </Modal>

            {/* Usage Stats Modal */}
            <Modal
                isOpen={isUsageModalOpen}
                onClose={() => setIsUsageModalOpen(false)}
                title="User Usage Analysis (30 Days)"
                size="md"
            >
                <div className="space-y-4">
                    {usageLoading ? (
                        <div className="p-8 text-center text-foreground-muted animate-pulse">
                            Loading analytics data...
                        </div>
                    ) : usageStats ? (
                        <div className="grid grid-cols-2 gap-4">
                            <MetricCard
                                title="Total Download"
                                value={(usageStats.total_bytes_out / (1024 * 1024)).toFixed(2) + " MB"}
                                icon={<Download className="w-4 h-4" />}
                            />
                            <MetricCard
                                title="Total Upload"
                                value={(usageStats.total_bytes_in / (1024 * 1024)).toFixed(2) + " MB"}
                                icon={<Activity className="w-4 h-4" />}
                            />
                            <MetricCard
                                title="Total Sessions"
                                value={usageStats.total_sessions.toString()}
                                icon={<Users className="w-4 h-4" />}
                            />
                            <MetricCard
                                title="Total Duration"
                                value={(usageStats.total_duration_seconds / 3600).toFixed(1) + " Hours"}
                                icon={<Activity className="w-4 h-4" />}
                            />
                            <div className="col-span-2 text-xs text-foreground-muted text-center pt-2">
                                Data sourced from Optimized Analytics Engine (Materialized Views)
                            </div>
                        </div>
                    ) : (
                        <div className="p-4 text-center text-destructive">
                            No data available.
                        </div>
                    )}
                    <div className="flex justify-end pt-2">
                        <GlassButton variant="ghost" onClick={() => setIsUsageModalOpen(false)}>
                            Close
                        </GlassButton>
                    </div>
                </div>
            </Modal >
        </PageContainer >
    );
}
