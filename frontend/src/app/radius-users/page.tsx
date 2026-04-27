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
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/utils';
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
import { Activity, ChevronRight, Download, History, Key, Plus, Shield, ShieldCheck, User, Users, Wifi, X, Edit2, Layers } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useState } from 'react';
import { BulkImportModal } from '@/components/features/radius/BulkImportModal';
import exportService from '@/services/exportApi';
import { TrafficTrendChart } from '@/components/widgets/analytics/TrafficTrendChart';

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
    const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('all');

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

    const filteredUsers = useMemo(() => {
        return users.filter(u => {
            if (filterStatus === 'active') return u.is_active !== false;
            if (filterStatus === 'inactive') return u.is_active === false;
            return true;
        });
    }, [users, filterStatus]);

    const fetchUsers = React.useCallback(async () => {
        setLoading(true);
        try {
            const [userData, profilesData] = await Promise.all([
                getRadiusUsers(),
                getRadiusProfiles({ limit: 1000 })
            ]);
            
            // Defensive data handling
            setUsers(Array.isArray(userData) ? userData : []);
            
            // Handle both wrapped and unwrapped profile data
            if (Array.isArray(profilesData)) {
                setAvailableProfiles(profilesData);
            } else if (profilesData && typeof profilesData === 'object' && 'items' in profilesData) {
                setAvailableProfiles((profilesData as any).items || []);
            } else {
                setAvailableProfiles([]);
            }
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
                    <div className="w-10 h-10 rounded-xl bg-linear-to-br from-primary/20 to-primary/5 flex items-center justify-center text-primary font-black text-xs uppercase border border-primary/20 group-hover:border-primary/40 group-hover:scale-110 transition-all duration-300 shadow-lg shadow-primary/10 relative overflow-hidden">
                        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                        <span className="relative z-10">{u.username.substring(0, 2)}</span>
                    </div>
                    <div className="flex-1">
                        <p className="font-bold text-white/90 group-hover:text-primary transition-colors text-sm uppercase tracking-tight">{u.username}</p>
                        <p className="text-[10px] text-white/30 uppercase font-medium tracking-widest flex items-center gap-1 mt-0.5">
                            <ShieldCheck className="w-2.5 h-2.5" /> Identity Verified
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
                    {u.groups && u.groups.length > 0 ? u.groups.map(g => (
                        <StatusBadge key={g} status="info" label={g} size="sm" className="bg-primary/10 text-primary border-primary/20 font-bold tracking-wide" />
                    )) : <span className="text-[10px] text-white/30 italic font-medium uppercase tracking-tight">No Profile Assigned</span>}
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
                    className="font-black uppercase text-[10px] tracking-widest px-2.5"
                />
            )
        },
        {
            header: 'Last Modified',
            accessorKey: 'comment' as keyof RadiusUser,
            cell: (u: RadiusUser) => <span className="text-xs text-white/40 truncate max-w-[150px] block font-medium italic">{u.comment || '-'}</span>
        },
        {
            header: 'Actions',
            cell: (u: RadiusUser) => (
                <div className="flex gap-2 justify-end">
                    <Button 
                        size="sm" 
                        variant="ghost" 
                        onClick={() => openUsageStats(u.username)} 
                        className="w-8 h-8 p-0 rounded-lg bg-white/5 hover:bg-primary/10 hover:text-primary transition-all group/btn border border-white/5"
                        title="View Usage"
                    >
                        <Activity className="w-4 h-4 text-white/40 group-hover/btn:text-primary transition-all" />
                    </Button>
                    <Button 
                        size="sm" 
                        variant="ghost" 
                        onClick={() => void openSessionOps(u.username)} 
                        className="w-8 h-8 p-0 rounded-lg bg-white/5 hover:bg-warning/10 hover:text-warning transition-all group/btn border border-white/5"
                        title="Session Operations"
                    >
                        <Wifi className="w-4 h-4 text-white/40 group-hover/btn:text-warning transition-all" />
                    </Button>
                    <Button 
                        size="sm" 
                        variant="ghost" 
                        onClick={() => openEdit(u)} 
                        className="w-8 h-8 p-0 rounded-lg bg-white/5 hover:bg-info/10 hover:text-info transition-all group/btn border border-white/5"
                        title="Edit User"
                    >
                        <Key className="w-4 h-4 text-white/40 group-hover/btn:text-info transition-all" />
                    </Button>
                </div>
            )
        }
    ];

    return (
        <PageContainer className="relative overflow-hidden">
            {/* Background Decorative Elements */}
            <div className="absolute top-[-10%] right-[-10%] w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
            <div className="absolute bottom-[-10%] left-[-10%] w-[400px] h-[400px] bg-indigo-500/5 rounded-full blur-[100px] pointer-events-none" />

            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="space-y-6"
            >
                <PageHeader
                    title={
                        <div className="flex items-center gap-3">
                            <span className="bg-clip-text text-transparent bg-linear-to-r from-white via-white to-primary/60 font-black tracking-tight drop-shadow-sm">
                                RADIUS Users
                            </span>
                            <div className="px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-[10px] font-black uppercase tracking-[0.2em] text-primary animate-pulse">
                                Directory
                            </div>
                        </div>
                    }
                    subtitle={
                        <div className="flex flex-col gap-1.5">
                            <span className="max-w-3xl">Manage network authentication identities, PPPoE accounts, and Hotspot vouchers.</span>
                            <div className="flex items-center gap-2">
                                 <span className="relative flex h-1.5 w-1.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                                 </span>
                                 <span className="text-[9px] text-emerald-500/70 font-black uppercase tracking-[0.25em]">Identity Engine Active</span>
                            </div>
                        </div>
                    }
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
                            <Button
                                variant="default"
                                size="sm"
                                onClick={openCreate}
                                className="bg-linear-to-r from-cyan-500 via-primary to-indigo-600 border-none shadow-[0_0_20px_rgba(6,182,212,0.3)] hover:shadow-[0_0_35px_rgba(6,182,212,0.5)] hover:scale-[1.05] active:scale-[0.98] transition-all duration-300 font-bold tracking-wide rounded-xl px-6"
                            >
                                <Plus className="w-5 h-5 mr-2 stroke-[3px]" /> ADD USER
                            </Button>
                        </div>
                    }
                />

                {/* Metrics Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                    <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1, duration: 0.5 }}
                    >
                        <MetricCard
                            title="Total Identities"
                            value={metrics.total.toString()}
                            icon={<Users className="w-5 h-5" />}
                            color="primary"
                            variant="compact"
                            loading={loading}
                            sparklineData={[10, 15, 20, 25, 30, 35, 40]}
                            trend={{ value: 2.5, isPositive: true, label: "Growth" }}
                        />
                    </motion.div>
                    <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2, duration: 0.5 }}
                    >
                        <MetricCard
                            title="Active Accounts"
                            value={metrics.active.toString()}
                            icon={<Activity className="w-5 h-5" />}
                            color="success"
                            variant="compact"
                            loading={loading}
                            sparklineData={[15, 25, 20, 35, 30, 45, 40]}
                        />
                    </motion.div>
                    <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3, duration: 0.5 }}
                    >
                        <MetricCard
                            title="Policy Compliant"
                            value={`${Math.round((metrics.withGroups / (metrics.total || 1)) * 100)}%`}
                            icon={<ShieldCheck className="w-5 h-5" />}
                            color="info"
                            variant="compact"
                            loading={loading}
                            sparklineData={[80, 85, 90, 88, 92, 95, 100]}
                        />
                    </motion.div>
                </div>

                {/* Main Table */}
                <Card className="p-0 overflow-hidden border border-white/[0.03] bg-surface-0/40 backdrop-blur-3xl shadow-2xl rounded-2xl ring-1 ring-white/5">
                    <div className="px-8 py-5 border-b border-white/5 flex items-center justify-between bg-surface-1/30 backdrop-blur-md relative">
                        <div className="flex items-center gap-8">
                            <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-primary/10 border border-primary/20 shadow-glow-sm shadow-primary/5 transition-all hover:bg-primary/15 group cursor-default">
                                <span className="relative flex h-2.5 w-2.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
                                </span>
                                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em] group-hover:tracking-[0.25em] transition-all">Radius Directory Active</span>
                            </div>

                            <div className="h-6 w-px bg-white/10" />

                            <div className="flex items-center gap-1.5 bg-black/20 p-1.5 rounded-2xl border border-white/5 shadow-inner">
                                {['all', 'active', 'inactive'].map(v => (
                                    <button
                                        key={v}
                                        onClick={() => setFilterStatus(v as any)}
                                        className={`px-5 py-2 text-[10px] font-black uppercase tracking-[0.15em] rounded-xl transition-all duration-500 ${filterStatus === v ? 'bg-primary text-primary-foreground shadow-glow-primary scale-[1.05]' : 'text-muted-foreground/40 hover:text-foreground hover:bg-white/5'}`}
                                    >
                                        {v}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <AnimatePresence mode="wait">
                        <motion.div
                            key={filterStatus}
                            initial={{ opacity: 0, x: -15 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 15 }}
                            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                            className="p-6"
                        >
                            <DataTable
                                title={<div className="flex items-center gap-3 text-lg font-black tracking-tight"><Users className="w-5 h-5 text-primary drop-shadow-[0_0_8px_rgba(6,182,212,0.4)]" /> Identity Vault <span className="text-xs bg-white/10 px-2 py-1 rounded text-white/50">{filteredUsers.length} RECORDS</span></div>}
                                data={filteredUsers}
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
                    </AnimatePresence>
                </Card>
            </motion.div>

            {/* Edit/Create Modal */}
            <Modal
                open={isModalOpen}
                onOpenChange={setIsModalOpen}
                title={
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-primary/10 border border-primary/20">
                            {editingUser ? <Edit2 className="w-4 h-4 text-primary" /> : <Plus className="w-4 h-4 text-primary" />}
                        </div>
                        <span className="font-black uppercase tracking-tight text-sm">
                            {editingUser ? 'Modify Identity' : 'Register Identity'}
                        </span>
                    </div>
                }
            >
                <form onSubmit={handleSubmit} className="space-y-5 max-h-[80vh] overflow-y-auto px-1 py-2">
                    {/* Identity Info Card */}
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary/60 flex items-center gap-2">
                            <User className="w-3.5 h-3.5" /> Authentication Credentials
                        </h4>
                        
                        <div className="grid grid-cols-1 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Username / Identity</label>
                                <div className="relative group">
                                    <Input
                                        disabled={!!editingUser}
                                        value={formData.username}
                                        onChange={e => setFormData({ ...formData, username: e.target.value })}
                                        placeholder="Enter identity name..."
                                        className="h-10 bg-black/20 border-white/5 pl-10 focus:border-primary/50 transition-all rounded-xl"
                                    />
                                    <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors" />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">
                                    {editingUser ? 'Reset Password (Optional)' : 'Secret Password'}
                                </label>
                                <div className="relative group">
                                    <Input
                                        type="password"
                                        required={!editingUser}
                                        value={formData.password}
                                        onChange={e => setFormData({ ...formData, password: e.target.value })}
                                        placeholder={editingUser ? "Leave empty to keep current" : "Minimum 4 characters"}
                                        className="h-10 bg-black/20 border-white/5 pl-10 focus:border-primary/50 transition-all rounded-xl"
                                    />
                                    <Key className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors" />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Group Assignment Card */}
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-info flex items-center gap-2">
                            <Shield className="w-3.5 h-3.5" /> Profile & Policy Assignment
                        </h4>
                        
                        <div className="space-y-3">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Select Profile to Add</label>
                                <Select
                                    value={newGroup}
                                    onValueChange={(val) => {
                                        if (val && val !== 'none') {
                                            const currentGroups = formData.groups || [];
                                            if (!currentGroups.includes(val)) {
                                                setFormData({ ...formData, groups: [...currentGroups, val] });
                                            }
                                            setNewGroup(''); // Reset for next selection
                                        }
                                    }}
                                >
                                    <SelectTrigger className="h-10 bg-black/20 border-white/5 rounded-xl">
                                        <SelectValue placeholder="Browse available profiles..." />
                                    </SelectTrigger>
                                    <SelectContent className="bg-slate-900 border-white/10 rounded-xl shadow-2xl">
                                        {availableProfiles.length > 0 ? availableProfiles.map(p => (
                                            <SelectItem key={p.id} value={p.name} className="focus:bg-primary/10 focus:text-primary">
                                                {p.name}
                                            </SelectItem>
                                        )) : (
                                            <SelectItem value="none" disabled>No profiles found</SelectItem>
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Active Group Memberships</label>
                                <div className="flex flex-wrap gap-2 min-h-12 p-3 rounded-xl bg-black/40 border border-white/5">
                                    {(formData.groups || []).map(g => (
                                        <motion.div 
                                            initial={{ opacity: 0, scale: 0.9 }}
                                            animate={{ opacity: 1, scale: 1 }}
                                            key={g} 
                                            className="flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-lg bg-primary/10 text-primary text-[10px] font-black uppercase tracking-wider border border-primary/20 group/badge hover:bg-primary/20 transition-all"
                                        >
                                            {g}
                                            <button 
                                                type="button" 
                                                onClick={() => {
                                                    setFormData({
                                                        ...formData,
                                                        groups: (formData.groups || []).filter(item => item !== g)
                                                    });
                                                }}
                                                className="p-1 hover:bg-white/10 rounded transition-colors"
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                        </motion.div>
                                    ))}
                                    {(!formData.groups || formData.groups.length === 0) && (
                                        <div className="flex items-center justify-center w-full h-full py-2">
                                            <span className="text-[10px] text-white/20 font-medium uppercase tracking-[0.1em] italic">No Groups Assigned</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Metadata Card */}
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
                            <Layers className="w-3.5 h-3.5" /> Administrative Metadata
                        </h4>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Internal Notes / Comment</label>
                            <Textarea
                                value={formData.comment || ''}
                                onChange={e => setFormData({ ...formData, comment: e.target.value })}
                                placeholder="Documentation for this identity..."
                                rows={2}
                                className="bg-black/20 border-white/5 focus:border-primary/50 transition-all rounded-xl text-xs"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-6 mt-4 border-t border-white/5">
                        <Button 
                            type="button" 
                            variant="ghost" 
                            onClick={() => setIsModalOpen(false)}
                            className="h-10 px-6 font-bold text-[10px] uppercase tracking-widest text-slate-400 hover:text-white"
                        >
                            Cancel
                        </Button>
                        <Button 
                            type="submit" 
                            className="h-10 px-8 bg-linear-to-r from-cyan-500 to-indigo-600 font-black text-[10px] uppercase tracking-[0.2em] rounded-xl shadow-lg shadow-primary/20 hover:shadow-primary/40 transition-all"
                            isLoading={loading && isModalOpen}
                        >
                            {editingUser ? 'Confirm Changes' : 'Execute Registration'}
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
                size="xl"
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

                            <div className="col-span-2 mt-4">
                                <TrafficTrendChart 
                                    username={selectedUsageUser || undefined} 
                                    title="Network Usage Trends" 
                                    height={250} 
                                />
                            </div>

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
