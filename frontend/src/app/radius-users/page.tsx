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

import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { EnhancedButton } from '@/components/ui/EnhancedButton';
import { MetricCard } from '@/components/ui/MetricCard';
import { Modal } from '@/components/ui/Modal';
import { PageContainer, PageHeader } from '@/components/ui/PageContainer';
import { Input } from '@/components/ui/Input';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/context/ToastContext';
import type { RadiusUser, RadiusUserCreate, RadiusUserUpdate } from '@/types';
import { apiFetch } from '@/lib/api-client';
import { Activity, ChevronRight, Download, History, Key, Plus, ShieldCheck, User, Users, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useState } from 'react';
import exportService from '@/services/exportApi';

// Usage Stats Type
interface UsageStats {
    total_bytes_out: number;
    total_bytes_in: number;
    total_sessions: number;
    total_duration_seconds: number;
}

export default function RadiusUsersPage() {
    const router = useRouter();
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
        const initialTimer = setTimeout(() => {
            void fetchUsers();
        }, 0);
        return () => clearTimeout(initialTimer);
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
    const [selectedUsageUser, setSelectedUsageUser] = useState<string>('');

    const openUsageStats = async (username: string) => {
        setSelectedUsageUser(username);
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
                <div
                    className="flex items-center gap-3 cursor-pointer group"
                    onClick={() => router.push(`/radius-users/${u.username}`)}
                >
                    <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-xs uppercase ring-1 ring-primary/20 group-hover:ring-primary/50 transition-all shadow-lg shadow-primary/5">
                        {u.username.substring(0, 2)}
                    </div>
                    <div className="flex-1">
                        <p className="font-medium text-foreground group-hover:text-primary transition-colors">{u.username}</p>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Cleartext-Auth</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 -translate-x-2 group-hover:translate-x-0 group-hover:opacity-100 transition-all duration-300" />
                </div>
            )
        },
        {
            header: 'Profile / Groups',
            cell: (u: RadiusUser) => (
                <div className="flex flex-wrap gap-1.5">
                    {u.groups.length > 0 ? u.groups.map(g => (
                        <StatusBadge key={g} status="info" label={g} size="sm" className="bg-info/10 text-info border-info/20" />
                    )) : <span className="text-xs text-muted-foreground italic opacity-50">No Profile Assigned</span>}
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
                    className={u.is_active !== false ? "shadow-[0_0_10px_-3px_rgba(var(--color-success),0.4)]" : ""}
                />
            )
        },
        {
            header: 'Last Modified',
            accessorKey: 'comment' as keyof RadiusUser, // Using comment field for notes currently
            cell: (u: RadiusUser) => <span className="text-xs text-foreground-muted truncate max-w-40 block font-mono">{u.comment || '-'}</span>
        },
        {
            header: 'Actions',
            cell: (u: RadiusUser) => (
                <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="ghost" onClick={() => openUsageStats(u.username)} title="View Usage">
                        <Activity className="w-4 h-4 text-primary" />
                    </Button>
                </div>
            )
        }
    ];

    return (
        <PageContainer>
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="space-y-6"
            >
                <PageHeader
                    title="RADIUS Users"
                    description="Manage network authentication identities, PPPoE accounts, and Hotspot vouchers."
                    actions={
                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={async () => {
                                    try {
                                        await exportService.exportUsers({ format: 'csv' });
                                        showSuccess('Export Started', 'Downloading user list...');
                                    } catch {
                                        showError('Export Failed', 'Could not export user data.');
                                    }
                                }}
                            >
                                <Download className="w-4 h-4 mr-2" /> Export
                            </Button>
                            <EnhancedButton variant="default" size="sm" onClick={openCreate} className="shadow-lg shadow-primary/20">
                                <Plus className="w-4 h-4 mr-2" /> Add User
                            </EnhancedButton>
                        </div>
                    }
                />

                {/* Metrics Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <MetricCard
                        title="Total Identities"
                        value={metrics.total.toString()}
                        icon={<Users className="w-5 h-5 text-primary" />}
                        trend={{ value: 2.5, isPositive: true, label: "vs last week" }}
                        className="hover:border-primary/30 transition-all"
                    />
                    <MetricCard
                        title="Active Accounts"
                        value={metrics.active.toString()}
                        icon={<Activity className="w-5 h-5 text-success" />}
                        className="hover:border-success/30 transition-all"
                    />
                    <MetricCard
                        title="Policy Compliant"
                        value={`${Math.round((metrics.withGroups / metrics.total || 0) * 100)}%`}
                        icon={<ShieldCheck className="w-5 h-5 text-warning" />}
                        className="hover:border-warning/30 transition-all"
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
                    density="normal"
                />
            </motion.div>

            {/* Edit/Create Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingUser ? 'Edit Identity' : 'Create New Identity'}
                size="md"
            >
                <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                        <label className="block text-sm font-medium mb-1">Username <span className="text-red-500">*</span></label>
                        <div className="relative">
                            <Input
                                required
                                disabled={!!editingUser}
                                value={formData.username}
                                onChange={e => setFormData({ ...formData, username: e.target.value })}
                                placeholder="john.doe"
                                className="pl-9"
                            />
                            <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">{editingUser ? 'Reset Password (Optional)' : 'Password'} {!editingUser && <span className="text-red-500">*</span>}</label>
                        <div className="relative">
                            <Input
                                type="text"
                                required={!editingUser}
                                value={formData.password}
                                onChange={e => setFormData({ ...formData, password: e.target.value })}
                                placeholder={editingUser ? "Unchanged" : "SecurePassword123!"}
                                className="pl-9"
                            />
                            <Key className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-foreground-muted uppercase tracking-wider block">
                            Assign Groups
                        </label>
                        <div className="flex gap-2">
                            <Input
                                value={newGroup}
                                onChange={e => setNewGroup(e.target.value)}
                                placeholder="e.g. 50Mbps-Profile"
                                onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addGroup())}
                                className="flex-1"
                            />
                            <Button type="button" variant="secondary" onClick={addGroup} size="icon">
                                <Plus className="w-4 h-4" />
                            </Button>
                        </div>
                        <div className="flex flex-wrap gap-2 min-h-12 p-3 rounded-lg bg-surface-highlight border border-border">
                            {formData.groups.map(g => (
                                <div key={g} className="flex items-center gap-1 pl-3 pr-1 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium border border-primary/20 animate-in zoom-in duration-200">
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
                                <span className="text-foreground-muted text-xs italic opacity-50 flex items-center h-full">No groups assigned</span>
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

                    <div className="flex justify-end gap-3 pt-4 border-t border-white/5">
                        <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>
                            Cancel
                        </Button>
                        <EnhancedButton type="submit" variant="default" isLoading={loading && isModalOpen}>
                            {editingUser ? 'Save Changes' : 'Create Identity'}
                        </EnhancedButton>
                    </div>
                </form>
            </Modal>

            {/* Usage Stats Modal */}
            <Modal
                isOpen={isUsageModalOpen}
                onClose={() => setIsUsageModalOpen(false)}
                title={`Usage Analysis: ${selectedUsageUser}`}
                description="Aggregated traffic and session data for the last 30 days."
                size="md"
            >
                <div className="space-y-6">
                    {usageLoading ? (
                        <div className="p-12 text-center flex flex-col items-center gap-4">
                            <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                            <p className="text-sm text-foreground-muted animate-pulse">Retrieving analytics from engine...</p>
                        </div>
                    ) : usageStats ? (
                        <div className="grid grid-cols-2 gap-4">
                            <div className="col-span-2 p-4 rounded-xl bg-linear-to-r from-primary/10 to-transparent border border-primary/20">
                                <span className="text-xs uppercase tracking-wider text-primary font-bold block mb-1">Total Data Transfer</span>
                                <div className="text-2xl font-bold text-white">
                                    {((usageStats.total_bytes_out + usageStats.total_bytes_in) / (1024 * 1024)).toFixed(2)} MB
                                </div>
                            </div>

                            <MetricCard
                                title="Download"
                                value={(usageStats.total_bytes_out / (1024 * 1024)).toFixed(2) + " MB"}
                                icon={<Download className="w-4 h-4 text-emerald-400" />}
                                className="bg-surface/50"
                            />
                            <MetricCard
                                title="Upload"
                                value={(usageStats.total_bytes_in / (1024 * 1024)).toFixed(2) + " MB"}
                                icon={<Activity className="w-4 h-4 text-sky-400" />}
                                className="bg-surface/50"
                            />
                            <MetricCard
                                title="Total Sessions"
                                value={usageStats.total_sessions.toString()}
                                icon={<Users className="w-4 h-4 text-amber-400" />}
                                className="bg-surface/50"
                            />
                            <MetricCard
                                title="Duration"
                                value={(usageStats.total_duration_seconds / 3600).toFixed(1) + " Hr"}
                                icon={<History className="w-4 h-4 text-purple-400" />}
                                className="bg-surface/50"
                            />

                            <div className="col-span-2 mt-2 p-3 rounded-lg bg-white/5 border border-white/5 flex items-start gap-2">
                                <Activity className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                                <div className="text-xs text-muted-foreground">
                                    <p className="font-semibold text-foreground">Data Clarity</p>
                                    Data is sourced from optimized materialized views in the Analytics Engine.
                                    Metrics refresh every 5 minutes.
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="p-8 text-center border border-dashed border-white/10 rounded-xl">
                            <div className="inline-flex p-3 rounded-full bg-white/5 text-muted-foreground mb-3">
                                <Activity className="w-6 h-6" />
                            </div>
                            <p className="text-foreground font-medium">No Activity Recorded</p>
                            <p className="text-sm text-muted-foreground">This user has not established any sessions in the last 30 days.</p>
                        </div>
                    )}
                    <div className="flex justify-end pt-2 border-t border-white/5">
                        <Button variant="ghost" onClick={() => setIsUsageModalOpen(false)}>
                            Close
                        </Button>
                    </div>
                </div>
            </Modal >
        </PageContainer >
    );
}
