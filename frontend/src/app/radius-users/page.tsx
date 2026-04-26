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
import { MetricCard } from '@/components/ui/MetricCard';
import { Modal } from '@/components/ui/Modal';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input } from '@/components/ui/Input';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { 
    getRadiusUsers, 
    createRadiusUser, 
    updateRadiusUser, 
    deleteRadiusUser, 
    changeBandwidth, 
    disconnectSession,
    getUserUsage,
    getActiveSessions,
    getRadiusProfiles
} from '@/services/radiusApi';
import type { 
    RadiusUser, 
    RadiusUserCreatePayload as RadiusUserCreate, 
    RadiusUserUpdatePayload as RadiusUserUpdate,
    RadiusProfile
} from '@/services/radiusApi';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { Activity, ChevronRight, Download, History, Key, Plus, ShieldCheck, User, Users, Wifi, X } from 'lucide-react';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useState } from 'react';
import { BulkImportModal } from '@/components/features/radius/BulkImportModal';
import exportService from '@/services/exportApi';

// Usage Stats Type
interface UsageStats {
    total_bytes_out: number;
    total_bytes_in: number;
    total_sessions: number;
    total_duration_seconds: number;
}

interface SessionActionForm {
    username: string;
    nas_ip: string;
    max_down_kbps: number;
    max_up_kbps: number;
}

export default function RadiusUsersPage() {
    const router = useRouter();
    const [users, setUsers] = useState<RadiusUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [availableProfiles, setAvailableProfiles] = useState<RadiusProfile[]>([]);
    const [editingUser, setEditingUser] = useState<RadiusUser | null>(null);
    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();
    const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);

    // Form State
    const [formData, setFormData] = useState<RadiusUserCreate>({
        username: '',
        password: '',
        comment: '',
        groups: [],
        custom_attributes: []
    });
    const [newGroup, setNewGroup] = useState('');
    const [userFormError, setUserFormError] = useState<string>('');
    const [sessionFormError, setSessionFormError] = useState<string>('');

    const usernamePattern = /^[a-zA-Z0-9._@-]{3,64}$/;
    const isStrongPassword = (value: string): boolean => {
        return value.length >= 4;
    };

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
            const [userData, profilesData] = await Promise.all([
                getRadiusUsers(),
                getRadiusProfiles({ limit: 1000 })
            ]);
            setUsers(userData);
            setAvailableProfiles(profilesData);
        } catch (error) {
            console.error("Failed to fetch radius data", error);
            showError("Fetch Failed", "Could not load user or profile list.");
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

        if (!usernamePattern.test(formData.username)) {
            const message = 'Username harus 3-64 karakter dan hanya boleh huruf, angka, . _ @ -';
            setUserFormError(message);
            showError('Validation Failed', message);
            return;
        }

        if (!editingUser && !isStrongPassword(formData.password)) {
            const message = 'Password minimal 4 karakter.';
            setUserFormError(message);
            showError('Validation Failed', message);
            return;
        }

        if (editingUser && formData.password && !isStrongPassword(formData.password)) {
            const message = 'Password baru minimal 4 karakter.';
            setUserFormError(message);
            showError('Validation Failed', message);
            return;
        }

        setUserFormError('');
        try {
            if (editingUser) {
                // Update
                const payload: RadiusUserUpdate = {
                    comment: formData.comment || undefined,
                    groups: formData.groups,
                    password: formData.password || undefined
                };
                if (!payload.password) delete payload.password;

                await updateRadiusUser(editingUser.username, payload);
                showSuccess("User Updated", `Successfully updated ${editingUser.username}`);
            } else {
                // Create
                await createRadiusUser(formData);
                showSuccess("User Created", `Successfully created ${formData.username}`);
            }
            setIsModalOpen(false);
            fetchUsers();
            resetForm();
        } catch (error) {
            showError("Operation Failed", (error as Error).message);
        }
    };

    const handleDelete = (user: RadiusUser) => {
        confirmDelete(
            user.username,
            async () => {
                try {
                    await deleteRadiusUser(user.username);
                    showSuccess('User Deleted', `${user.username} has been removed.`);
                    void fetchUsers();
                } catch {
                    showError('Delete Failed', 'Could not delete user.');
                }
            }
        );
    };

    const openCreate = () => {
        setEditingUser(null);
        resetForm();
        setUserFormError('');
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
        setUserFormError('');
        setIsModalOpen(true);
    };

    const resetForm = () => {
        setFormData({ username: '', password: '', comment: '', groups: [], custom_attributes: [] });
        setNewGroup('');
    };

    const addGroup = () => {
        const groups = formData.groups || [];
        if (newGroup && !groups.includes(newGroup)) {
            setFormData({ ...formData, groups: [...groups, newGroup] });
            setNewGroup('');
        }
    };

    // Usage Modal State
    const [isUsageModalOpen, setIsUsageModalOpen] = useState(false);
    const [usageStats, setUsageStats] = useState<UsageStats | null>(null);
    const [usageLoading, setUsageLoading] = useState(false);
    const [selectedUsageUser, setSelectedUsageUser] = useState<string>('');
    const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
    const [sessionForm, setSessionForm] = useState<SessionActionForm>({
        username: '',
        nas_ip: '',
        max_down_kbps: 10240,
        max_up_kbps: 10240
    });

    const openUsageStats = async (username: string) => {
        setSelectedUsageUser(username);
        setIsUsageModalOpen(true);
        setUsageLoading(true);
        setUsageStats(null);
        try {
            // Updated Endpoint: Uses Optimized Backend Service
            const data = await getUserUsage(username);
            setUsageStats(data as unknown as UsageStats);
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
        setFormData({ ...formData, groups: (formData.groups || []).filter(g => g !== group) });
    };

    const openSessionOps = async (username: string) => {
        try {
            const sessions = await getActiveSessions({ username, limit: 1 });
            setSessionForm({
                username,
                nas_ip: sessions[0]?.nas_ip_address || '',
                max_down_kbps: 10240,
                max_up_kbps: 10240
            });
            setSessionFormError('');
            setIsSessionModalOpen(true);
        } catch (error) {
            showError("Session Lookup Failed", (error as Error).message);
        }
    };

    const submitBandwidthChange = async () => {
        try {
            if (!sessionForm.nas_ip) {
                const message = 'NAS IP wajib diisi.';
                setSessionFormError(message);
                showError("Validation Failed", message);
                return;
            }

            if (!Number.isFinite(sessionForm.max_down_kbps) || sessionForm.max_down_kbps <= 0 || !Number.isFinite(sessionForm.max_up_kbps) || sessionForm.max_up_kbps <= 0) {
                const message = 'Nilai bandwidth harus lebih dari 0.';
                setSessionFormError(message);
                showError("Validation Failed", message);
                return;
            }

            setSessionFormError('');
            await changeBandwidth(sessionForm);
            showSuccess("CoA Submitted", `Perubahan speed untuk ${sessionForm.username} berhasil dikirim.`);
            setIsSessionModalOpen(false);
        } catch (error) {
            showError("CoA Failed", (error as Error).message);
        }
    };

    const submitDisconnect = async () => {
        try {
            if (!sessionForm.nas_ip) {
                const message = 'NAS IP wajib diisi untuk disconnect request.';
                setSessionFormError(message);
                showError('Validation Failed', message);
                return;
            }

            setSessionFormError('');
            await disconnectSession({
                username: sessionForm.username,
                nas_ip: sessionForm.nas_ip
            });
            showSuccess("Disconnect Submitted", `Disconnect request untuk ${sessionForm.username} berhasil dikirim.`);
            setIsSessionModalOpen(false);
        } catch (error) {
            showError("Disconnect Failed", (error as Error).message);
        }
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
                    <div className="w-10 h-10 rounded-xl bg-[rgba(6,182,212,0.1)] flex items-center justify-center text-primary font-black text-xs uppercase border border-[rgba(6,182,212,0.2)] group-hover:border-[rgba(6,182,212,0.5)] group-hover:bg-[rgba(6,182,212,0.2)] transition-all shadow-lg shadow-[rgba(6,182,212,0.05)] relative overflow-hidden">
                        <div className="absolute inset-0 bg-gradient-to-br from-[rgba(6,182,212,0.2)] to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                        <span className="relative z-10">{u.username.substring(0, 2)}</span>
                    </div>
                    <div className="flex-1">
                        <p className="font-black text-white group-hover:text-primary transition-colors text-sm uppercase tracking-tight">{u.username}</p>
                        <p className="text-[9px] text-gray-500 uppercase font-black tracking-widest flex items-center gap-1">
                            <Key className="w-2.5 h-2.5" /> Cleartext-Auth
                        </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-primary opacity-0 -translate-x-2 group-hover:translate-x-0 group-hover:opacity-100 transition-all duration-300" />
                </div>
            )
        },
        {
            header: 'Profile / Groups',
            cell: (u: RadiusUser) => (
                <div className="flex flex-wrap gap-1.5">
                    {u.groups.length > 0 ? u.groups.map(g => (
                        <StatusBadge key={g} status="info" label={g} size="sm" className="bg-info/10 text-info border-info/20" />
                    )) : <span className="text-xs text-muted-foreground italic opacity-[0.5]">No Profile Assigned</span>}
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
                    className={u.is_active !== false ? "shadow-[0_0_15px_rgba(34,197,94,0.3)] border-success/30 font-black uppercase text-[10px] tracking-widest" : "font-black uppercase text-[10px] tracking-widest opacity-[0.5]"}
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
                <div className="flex gap-1 justify-end">
                    <Button 
                        size="sm" 
                        variant="ghost" 
                        onClick={() => openUsageStats(u.username)} 
                        className="w-8 h-8 p-0 rounded-lg hover:bg-[rgba(6,182,212,0.1)] hover:text-primary transition-all group/btn"
                        title="View Usage"
                    >
                        <Activity className="w-4 h-4 text-muted-foreground group-hover/btn:text-primary group-hover/btn:scale-110 transition-all" />
                    </Button>
                    <Button 
                        size="sm" 
                        variant="ghost" 
                        onClick={() => void openSessionOps(u.username)} 
                        className="w-8 h-8 p-0 rounded-lg hover:bg-warning/10 hover:text-warning transition-all group/btn"
                        title="Session Operations"
                    >
                        <Wifi className="w-4 h-4 text-muted-foreground group-hover/btn:text-warning group-hover/btn:scale-110 transition-all" />
                    </Button>
                    <Button 
                        size="sm" 
                        variant="ghost" 
                        onClick={() => openEdit(u)} 
                        className="w-8 h-8 p-0 rounded-lg hover:bg-info/10 hover:text-info transition-all group/btn"
                        title="Edit User"
                    >
                        <Key className="w-4 h-4 text-muted-foreground group-hover/btn:text-info group-hover/btn:scale-110 transition-all" />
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
                    subtitle="Manage network authentication identities, PPPoE accounts, and Hotspot vouchers."
                    icon={Users}
                    breadcrumbs={[{ label: 'RADIUS' }, { label: 'Users' }]}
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
                                className="bg-white/[0.03] border-[rgba(255,255,255,0.1)] hover:bg-[rgba(255,255,255,0.1)] font-black uppercase tracking-widest text-[10px]"
                            >
                                <Download className="w-4 h-4 mr-2" /> Export
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setIsBulkModalOpen(true)}
                                className="bg-[rgba(6,182,212,0.05)] border-[rgba(6,182,212,0.2)] text-primary hover:bg-[rgba(6,182,212,0.1)] font-black uppercase tracking-widest text-[10px]"
                            >
                                <Users className="w-4 h-4 mr-2" /> Bulk Import
                            </Button>
                            <Button variant="default" size="sm" onClick={openCreate} className="shadow-xl shadow-[rgba(6,182,212,0.2)] font-black uppercase tracking-widest text-[10px]">
                                <Plus className="w-4 h-4 mr-2" /> Add User
                            </Button>
                        </div>
                    }
                />

                {/* Metrics Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <motion.div variants={{
                        hidden: { opacity: 0, y: 10 },
                        visible: { opacity: 1, y: 0 }
                    }}>
                        <MetricCard
                            title="Total Identities"
                            value={metrics.total.toString()}
                            icon={<Users className="w-5 h-5 text-primary" />}
                            color="primary"
                            trend={{ value: 2.5, isPositive: true, label: "vs last week" }}
                            className="bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] hover:border-[rgba(6,182,212,0.3)] transition-all shadow-xl shadow-[rgba(0,0,0,0.05)]"
                        />
                    </motion.div>
                    <motion.div variants={{
                        hidden: { opacity: 0, y: 10 },
                        visible: { opacity: 1, y: 0 }
                    }}>
                        <MetricCard
                            title="Active Accounts"
                            value={metrics.active.toString()}
                            icon={<Activity className="w-5 h-5 text-success" />}
                            color="success"
                            className="bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] hover:border-success/30 transition-all shadow-xl shadow-[rgba(0,0,0,0.05)]"
                        />
                    </motion.div>
                    <motion.div variants={{
                        hidden: { opacity: 0, y: 10 },
                        visible: { opacity: 1, y: 0 }
                    }}>
                        <MetricCard
                            title="Policy Compliant"
                            value={`${Math.round((metrics.withGroups / metrics.total || 0) * 100)}%`}
                            icon={<ShieldCheck className="w-5 h-5 text-info" />}
                            color="info"
                            className="bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] hover:border-info/30 transition-all shadow-xl shadow-[rgba(0,0,0,0.05)]"
                        />
                    </motion.div>
                </div>

                {/* Main Table */}
                <div className="glass-card border-[rgba(255,255,255,0.05)] overflow-hidden rounded-2xl">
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
                </div>
            </motion.div>

            {/* Edit/Create Modal */}
            <Modal
                open={isModalOpen}
                onOpenChange={setIsModalOpen}
                title={editingUser ? 'Edit Identity' : 'Create New Identity'}
                size="md"
            >
                <form onSubmit={handleSubmit} className="space-y-6">
                    {userFormError && (
                        <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
                            {userFormError}
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium mb-1">Username <span className="text-red-500">*</span></label>
                        <div className="relative">
                            <Input
                                required
                                disabled={!!editingUser}
                                value={formData.username}
                                onChange={e => setFormData({ ...formData, username: e.target.value })}
                                placeholder="john.doe"
                                className={`pl-9 ${formData.username && !usernamePattern.test(formData.username) ? 'border-danger/60' : ''}`}
                            />
                            <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">{editingUser ? 'Reset Password (Optional)' : 'Password'} {!editingUser && <span className="text-red-500">*</span>}</label>
                        <div className="relative">
                            <Input
                                type="password"
                                required={!editingUser}
                                value={formData.password}
                                onChange={e => setFormData({ ...formData, password: e.target.value })}
                                placeholder={editingUser ? "Unchanged" : "SecurePassword123!"}
                                className={`pl-9 ${formData.password && !isStrongPassword(formData.password) ? 'border-danger/60' : ''}`}
                            />
                            <Key className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-foreground-muted uppercase tracking-wider block">
                            Assign Profile / Group
                        </label>
                        <div className="flex gap-2">
                            <Select
                                value={newGroup}
                                onValueChange={setNewGroup}
                            >
                                <SelectTrigger className="flex-1">
                                    <SelectValue placeholder="Select a profile..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {availableProfiles.length > 0 ? availableProfiles.map(p => (
                                        <SelectItem key={p.id} value={p.name}>
                                            {p.name}
                                        </SelectItem>
                                    )) : (
                                        <SelectItem value="none" disabled>No profiles available</SelectItem>
                                    )}
                                </SelectContent>
                            </Select>
                            <Button 
                                type="button" 
                                variant="secondary" 
                                onClick={addGroup} 
                                size="icon"
                                disabled={!newGroup || newGroup === 'none'}
                            >
                                <Plus className="w-4 h-4" />
                            </Button>
                        </div>
                        <div className="flex flex-wrap gap-2 min-h-12 p-3 rounded-lg bg-surface-highlight border border-border">
                            {(formData.groups || []).map(g => (
                                <div key={g} className="flex items-center gap-1 pl-3 pr-1 py-1 rounded-full bg-[rgba(6,182,212,0.1)] text-primary text-xs font-medium border border-[rgba(6,182,212,0.2)] animate-in zoom-in duration-200">
                                    {g}
                                    <button
                                        type="button"
                                        onClick={() => removeGroup(g)}
                                        className="hover:bg-[rgba(6,182,212,0.2)] rounded-full p-0.5 transition-colors"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                </div>
                            ))}
                            {(!formData.groups || formData.groups.length === 0) && (
                                <span className="text-foreground-muted text-xs italic opacity-[0.5] flex items-center h-full">No groups assigned</span>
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

                    <div className="flex justify-end gap-3 pt-4 border-t border-[rgba(255,255,255,0.05)]">
                        <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="default" isLoading={loading && isModalOpen}>
                            {editingUser ? 'Save Changes' : 'Create Identity'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Usage Stats Modal */}
            <Modal
                open={isUsageModalOpen}
                onOpenChange={setIsUsageModalOpen}
                title={`Usage Analysis: ${selectedUsageUser}`}
                subtitle="Aggregated traffic and session data for the last 30 days."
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
                            <div className="col-span-2 p-4 rounded-xl bg-linear-to-r from-[rgba(6,182,212,0.1)] to-transparent border border-[rgba(6,182,212,0.2)]">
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

                            <div className="col-span-2 mt-2 p-3 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)] flex items-start gap-2">
                                <Activity className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                                <div className="text-xs text-muted-foreground">
                                    <p className="font-semibold text-foreground">Data Clarity</p>
                                    Data is sourced from optimized materialized views in the Analytics Engine.
                                    Metrics refresh every 5 minutes.
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="p-8 text-center border border-dashed border-[rgba(255,255,255,0.1)] rounded-xl">
                            <div className="inline-flex p-3 rounded-full bg-[rgba(255,255,255,0.05)] text-muted-foreground mb-3">
                                <Activity className="w-6 h-6" />
                            </div>
                            <p className="text-foreground font-medium">No Activity Recorded</p>
                            <p className="text-sm text-muted-foreground">This user has not established any sessions in the last 30 days.</p>
                        </div>
                    )}
                    <div className="flex justify-end pt-2 border-t border-[rgba(255,255,255,0.05)]">
                        <Button variant="ghost" onClick={() => setIsUsageModalOpen(false)}>
                            Close
                        </Button>
                    </div>
                </div>
            </Modal >
            <Modal
                open={isSessionModalOpen}
                onOpenChange={setIsSessionModalOpen}
                title={`Session Operations: ${sessionForm.username}`}
                size="md"
            >
                <div className="space-y-4">
                    {sessionFormError && (
                        <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                            {sessionFormError}
                        </div>
                    )}

                    <p className="text-xs text-foreground-muted">NAS IP</p>
                    <Input
                        value={sessionForm.nas_ip}
                        onChange={e => {
                            setSessionForm({ ...sessionForm, nas_ip: e.target.value });
                            if (sessionFormError) setSessionFormError('');
                        }}
                        placeholder="10.200.0.1"
                    />
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <p className="text-xs text-foreground-muted">Max Down (kbps)</p>
                            <Input
                                type="number"
                                value={sessionForm.max_down_kbps}
                                onChange={e => {
                                    setSessionForm({ ...sessionForm, max_down_kbps: Number(e.target.value) || 0 });
                                    if (sessionFormError) setSessionFormError('');
                                }}
                            />
                        </div>
                        <div className="space-y-1">
                            <p className="text-xs text-foreground-muted">Max Up (kbps)</p>
                            <Input
                                type="number"
                                value={sessionForm.max_up_kbps}
                                onChange={e => {
                                    setSessionForm({ ...sessionForm, max_up_kbps: Number(e.target.value) || 0 });
                                    if (sessionFormError) setSessionFormError('');
                                }}
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button variant="destructive" onClick={() => void submitDisconnect()}>Disconnect</Button>
                        <Button onClick={() => void submitBandwidthChange()}>Change Speed</Button>
                    </div>
                </div>
            </Modal>
            {/* Bulk Import Modal */}
            <BulkImportModal
                isOpen={isBulkModalOpen}
                onClose={() => setIsBulkModalOpen(false)}
                onSuccess={() => fetchUsers()}
            />
        </PageContainer >
    );
}
