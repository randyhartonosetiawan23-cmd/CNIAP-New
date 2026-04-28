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
import { Activity, ChevronRight, Download, History, Key, Plus, Shield, ShieldCheck, User, Users, Wifi, WifiOff, X, Edit2, Layers, Zap } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useState } from 'react';
import { BulkImportModal } from '@/components/features/radius/BulkImportModal';
import exportService from '@/services/exportApi';
import { TrafficTrendChart } from '@/components/widgets/analytics/TrafficTrendChart';
import { TieredBreadcrumbs } from '@/components/features/monitoring/TieredBreadcrumbs';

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
        full_name: '',
        comment: '',
        groups: [],
        custom_attributes: []
    });
    const [newGroup, setNewGroup] = useState('');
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
                setAvailableProfiles(
                    Array.isArray((profilesData as { items?: RadiusProfile[] }).items)
                        ? (profilesData as { items: RadiusProfile[] }).items
                        : []
                );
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
            showError('Validation Failed', message);
            return;
        }

        if (!editingUser && !isStrongPassword(formData.password)) {
            const message = 'Password minimal 4 karakter.';
            showError('Validation Failed', message);
            return;
        }

        if (editingUser && formData.password && !isStrongPassword(formData.password)) {
            const message = 'Password baru minimal 4 karakter.';
            showError('Validation Failed', message);
            return;
        }

        try {
            if (editingUser) {
                // Update
                const payload: RadiusUserUpdate = {
                    full_name: formData.full_name || undefined,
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
        setIsModalOpen(true);
    };

    const openEdit = (user: RadiusUser) => {
        setEditingUser(user);
        setFormData({
            username: user.username,
            password: '',
            full_name: user.full_name || '',
            comment: user.comment || '',
            groups: user.groups,
            custom_attributes: user.custom_attributes
        });
        setIsModalOpen(true);
    };

    const resetForm = () => {
        setFormData({ username: '', password: '', full_name: '', comment: '', groups: [], custom_attributes: [] });
        setNewGroup('');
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
                    className="flex items-center gap-3 cursor-pointer group/identity"
                    onClick={() => router.push(`/radius/users/${encodeURIComponent(u.username)}`)}
                >
                    <div className="w-11 h-11 rounded-2xl bg-linear-to-br from-primary/20 via-primary/5 to-transparent flex items-center justify-center text-primary font-black text-[11px] uppercase border border-primary/20 group-hover/identity:border-primary/50 group-hover/identity:scale-105 transition-all duration-500 shadow-lg shadow-primary/5 relative overflow-hidden ring-1 ring-white/5">
                        <div className="absolute inset-0 bg-gradient-to-tr from-primary/30 to-transparent opacity-0 group-hover/identity:opacity-100 transition-opacity duration-500" />
                        <span className="relative z-10 tracking-tighter">{u.username.substring(0, 2)}</span>
                        {u.is_active !== false && (
                            <div className="absolute bottom-1 right-1 w-2 h-2 rounded-full bg-emerald-500 border border-black animate-pulse shadow-glow-success shadow-success/40" />
                        )}
                    </div>
                    <div className="flex-1">
                        <p className="font-black text-white group-hover/identity:text-primary transition-colors text-sm uppercase tracking-tight">{u.username}</p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                            <div className="px-1.5 py-0.5 rounded-md bg-white/5 border border-white/5 text-[8px] font-black uppercase tracking-widest text-white/40 group-hover/identity:text-white/60 transition-colors">
                                Verified Node
                            </div>
                            {u.groups && u.groups.length > 0 && (
                                <div className="w-1 h-1 rounded-full bg-white/10" />
                            )}
                            <p className="text-[9px] text-white/20 uppercase font-bold tracking-widest group-hover/identity:text-primary/40 transition-colors">
                                {u.groups?.[0] || 'Unassigned'}
                            </p>
                        </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-primary opacity-0 -translate-x-2 group-hover/identity:translate-x-0 group-hover/identity:opacity-100 transition-all duration-500" />
                </div>
            )
        },
        {
            header: 'Full Name',
            accessorKey: 'full_name' as keyof RadiusUser,
            cell: (u: RadiusUser) => (
                <div className="flex flex-col">
                    <p className="font-bold text-white uppercase text-[11px] tracking-tight">{u.full_name || '-'}</p>
                    {u.comment && (
                        <p className="text-[9px] text-white/30 italic mt-0.5 line-clamp-1">{u.comment}</p>
                    )}
                </div>
            )
        },
        {
            header: 'Profile / Groups',
            cell: (u: RadiusUser) => (
                <div className="flex flex-wrap gap-1.5">
                    {u.groups && u.groups.length > 0 ? u.groups.map(g => (
                        <StatusBadge 
                            key={g} 
                            status="info" 
                            label={g} 
                            size="sm" 
                            className="bg-primary/10 text-primary border-primary/20 font-black tracking-[0.1em] text-[9px] uppercase px-2.5 py-1" 
                        />
                    )) : (
                        <div className="flex items-center gap-1.5 text-white/20 px-2 py-1 rounded-lg border border-white/5 bg-white/[0.02]">
                            <Layers className="w-3 h-3" />
                            <span className="text-[9px] font-black uppercase tracking-widest italic">No Profile</span>
                        </div>
                    )}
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
                    className="font-black uppercase text-[9px] tracking-[0.15em] px-3 py-1 shadow-sm"
                />
            )
        },
        {
            header: 'Last Modified',
            accessorKey: 'comment' as keyof RadiusUser,
            cell: (u: RadiusUser) => (
                <div className="flex items-center gap-2 group/comment">
                    <div className="h-1.5 w-1.5 rounded-full bg-white/10 group-hover/comment:bg-primary/40 transition-colors" />
                    <span className="text-[11px] text-white/40 truncate max-w-[140px] block font-bold uppercase tracking-tight group-hover/comment:text-white/60 transition-colors">
                        {u.comment || 'No Documentation'}
                    </span>
                </div>
            )
        },
        {
            header: 'Actions',
            cell: (u: RadiusUser) => (
                <div className="flex gap-2 justify-end">
                    <Button 
                        size="sm" 
                        variant="ghost" 
                        onClick={() => openUsageStats(u.username)} 
                        className="w-9 h-9 p-0 rounded-xl bg-white/[0.03] hover:bg-primary/10 hover:text-primary transition-all group/btn border border-white/5 hover:border-primary/20 shadow-sm"
                        title="View Usage"
                    >
                        <Activity className="w-4 h-4 text-white/40 group-hover/btn:text-primary transition-all duration-300" />
                    </Button>
                    <Button 
                        size="sm" 
                        variant="ghost" 
                        onClick={() => void openSessionOps(u.username)} 
                        className="w-9 h-9 p-0 rounded-xl bg-white/[0.03] hover:bg-warning/10 hover:text-warning transition-all group/btn border border-white/5 hover:border-warning/20 shadow-sm"
                        title="Session Operations"
                    >
                        <Wifi className="w-4 h-4 text-white/40 group-hover/btn:text-warning transition-all duration-300" />
                    </Button>
                    <Button 
                        size="sm" 
                        variant="ghost" 
                        onClick={() => openEdit(u)} 
                        className="w-9 h-9 p-0 rounded-xl bg-white/[0.03] hover:bg-info/10 hover:text-info transition-all group/btn border border-white/5 hover:border-info/20 shadow-sm"
                        title="Edit User"
                    >
                        <Key className="w-4 h-4 text-white/40 group-hover/btn:text-info transition-all duration-300" />
                    </Button>
                </div>
            )
        }
    ];

    return (
        <PageContainer className="relative overflow-hidden">
            {/* Background Decorative Elements */}
            <div className="absolute top-[-10%] right-[-10%] w-[600px] h-[600px] bg-primary/5 rounded-full blur-[120px] pointer-events-none animate-pulse" />
            <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-indigo-500/5 rounded-full blur-[100px] pointer-events-none" />
            <div className="absolute top-[20%] left-[15%] w-px h-[60%] bg-linear-to-b from-transparent via-primary/10 to-transparent opacity-20 pointer-events-none" />

            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="space-y-6"
            >
                <div className="flex flex-col gap-1 mb-2">
                    <TieredBreadcrumbs currentTier="global" />
                    <PageHeader
                    title={
                        <div className="flex items-center gap-4">
                            <div className="p-3 rounded-2xl bg-linear-to-br from-primary/20 to-primary/5 border border-primary/20 shadow-glow-sm shadow-primary/5">
                                <Users className="w-6 h-6 text-primary" />
                            </div>
                            <div className="flex flex-col">
                                <div className="flex items-center gap-3">
                                    <span className="bg-clip-text text-transparent bg-linear-to-r from-white via-white to-primary/60 font-black tracking-tight text-3xl drop-shadow-sm uppercase">
                                        RADIUS Users
                                    </span>
                                    <div className="px-2.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-[9px] font-black uppercase tracking-[0.2em] text-primary animate-pulse shadow-glow-sm">
                                        Directory
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 mt-1">
                                     <span className="relative flex h-2 w-2">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></span>
                                     </span>
                                     <span className="text-[9px] text-emerald-500/80 font-black uppercase tracking-[0.3em]">Identity Engine Active</span>
                                </div>
                            </div>
                        </div>
                    }
                    subtitle={
                        <p className="max-w-2xl text-muted-foreground/80 font-medium leading-relaxed mt-2 uppercase text-[11px] tracking-tight">
                            Manage network authentication identities, PPPoE accounts, and Hotspot vouchers with centralized RADIUS policy enforcement.
                        </p>
                    }
                    actions={
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-px bg-white/5 mr-1" />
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
                                className="h-11 bg-white/[0.02] border-white/5 hover:bg-white/[0.05] font-black uppercase tracking-widest text-[10px] rounded-xl px-5 transition-all"
                            >
                                <Download className="w-4 h-4 mr-2 text-primary" /> Export
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setIsBulkModalOpen(true)}
                                className="h-11 bg-primary/5 border-primary/10 text-primary hover:bg-primary/10 font-black uppercase tracking-widest text-[10px] rounded-xl px-5 transition-all"
                            >
                                <Users className="w-4 h-4 mr-2" /> Bulk Import
                            </Button>
                            <Button
                                variant="default"
                                size="sm"
                                onClick={openCreate}
                                className="h-11 bg-linear-to-r from-cyan-500 via-primary to-indigo-600 border-none shadow-[0_0_20px_rgba(6,182,212,0.3)] hover:shadow-[0_0_35px_rgba(6,182,212,0.5)] hover:scale-[1.05] active:scale-[0.98] transition-all duration-500 font-black tracking-[0.1em] rounded-xl px-8 uppercase text-xs"
                            >
                                <Plus className="w-5 h-5 mr-2 stroke-[3px]" /> ADD USER
                            </Button>
                        </div>
                    }
                />
                </div>

                {/* Metrics Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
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
                            variant="default"
                            loading={loading}
                            sparklineData={[10, 15, 20, 18, 25, 30, metrics.total]}
                            trend={{ value: 2.5, isPositive: true, label: "Growth" }}
                            className="bg-primary/5 border-primary/10 shadow-glow-primary shadow-primary/5"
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
                            variant="default"
                            loading={loading}
                            sparklineData={[15, 25, 20, 35, 30, 45, metrics.active]}
                            className="bg-success/5 border-success/10 shadow-glow-success shadow-success/5"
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
                            variant="default"
                            loading={loading}
                            sparklineData={[80, 85, 90, 88, 92, 95, 100]}
                            className="bg-info/5 border-info/10 shadow-glow-info shadow-info/5"
                        />
                    </motion.div>
                </div>
                <div className="h-0.5 w-full bg-linear-to-r from-transparent via-white/5 to-transparent mb-8" />

                {/* Main Table */}
                <Card className="p-0 overflow-hidden border border-white/[0.03] bg-surface-0/40 backdrop-blur-3xl shadow-2xl rounded-2xl ring-1 ring-white/5">
                    <div className="px-8 py-6 border-b border-white/5 flex items-center justify-between bg-surface-1/30 backdrop-blur-md relative overflow-hidden">
                        <div className="absolute inset-0 bg-linear-to-r from-primary/5 to-transparent opacity-30 pointer-events-none" />
                        <div className="flex items-center gap-10 relative z-10">
                            <div className="flex items-center gap-3.5 px-5 py-2.5 rounded-2xl bg-primary/10 border border-primary/20 shadow-glow-sm shadow-primary/5 transition-all hover:bg-primary/15 group cursor-default">
                                <span className="relative flex h-2.5 w-2.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary shadow-[0_0_8px_rgba(34,211,238,0.5)]"></span>
                                </span>
                                <span className="text-[10px] font-black text-primary uppercase tracking-[0.25em] group-hover:tracking-[0.3em] transition-all">Radius Directory Active</span>
                            </div>

                            <div className="h-8 w-px bg-white/10" />

                            <div className="flex items-center gap-2 bg-black/30 p-1.5 rounded-2xl border border-white/5 shadow-inner">
                                {['all', 'active', 'inactive'].map(v => (
                                    <button
                                        key={v}
                                        onClick={() => setFilterStatus(v as 'all' | 'active' | 'inactive')}
                                        className={`px-6 py-2.5 text-[10px] font-black uppercase tracking-[0.15em] rounded-xl transition-all duration-500 relative overflow-hidden ${filterStatus === v ? 'text-primary-foreground shadow-glow-primary scale-[1.02]' : 'text-muted-foreground/40 hover:text-foreground hover:bg-white/5'}`}
                                    >
                                        {filterStatus === v && (
                                            <motion.div 
                                                layoutId="active-filter"
                                                className="absolute inset-0 bg-primary z-0"
                                                transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                            />
                                        )}
                                        <span className="relative z-10">{v}</span>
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
                            className="p-8"
                        >
                            <DataTable
                                title={
                                    <div className="flex items-center gap-4 text-xl font-black tracking-tight uppercase">
                                        <div className="p-2 rounded-xl bg-primary/10 border border-primary/20">
                                            <ShieldCheck className="w-5 h-5 text-primary drop-shadow-glow-primary" />
                                        </div>
                                        <div className="flex flex-col">
                                            <span>Identity Vault</span>
                                            <div className="flex items-center gap-2 mt-1">
                                                <div className="h-1 w-1 rounded-full bg-primary/40" />
                                                <span className="text-[9px] text-white/30 tracking-[0.3em] font-black">{filteredUsers.length} SECURED RECORDS</span>
                                            </div>
                                        </div>
                                    </div>
                                }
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
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-primary/10 border border-primary/20 shadow-glow-sm shadow-primary/10">
                            {editingUser ? <Edit2 className="w-5 h-5 text-primary" /> : <Plus className="w-5 h-5 text-primary" />}
                        </div>
                        <div className="flex flex-col">
                            <span className="font-black uppercase tracking-tight text-base leading-none">
                                {editingUser ? 'Identity Modification' : 'Identity Registration'}
                            </span>
                            <span className="text-[9px] text-white/30 uppercase font-bold tracking-[0.2em] mt-1">
                                {editingUser ? `Editing: ${editingUser.username}` : 'Create new authentication profile'}
                            </span>
                        </div>
                    </div>
                }
            >
                <form onSubmit={handleSubmit} className="space-y-6 max-h-[75vh] overflow-y-auto px-1 py-2 custom-scrollbar">
                    {/* Identity Info Card */}
                    <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/5 space-y-5 relative overflow-hidden group/card">
                        <div className="absolute top-0 right-0 p-3 opacity-10 group-hover/card:opacity-20 transition-opacity">
                            <User className="w-12 h-12 text-primary" />
                        </div>
                        <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2">
                            <div className="w-4 h-px bg-primary/30" /> Credentials & Access
                        </h4>
                        
                        <div className="grid grid-cols-1 gap-5">
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-white/40 uppercase tracking-[0.2em] ml-1">Username / Identifier</label>
                                <div className="relative group/input">
                                    <Input
                                        disabled={!!editingUser}
                                        value={formData.username}
                                        onChange={e => setFormData({ ...formData, username: e.target.value })}
                                        placeholder="Enter identity name..."
                                        className="h-11 bg-black/40 border-white/5 pl-11 focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all rounded-xl font-bold tracking-tight"
                                    />
                                    <User className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within/input:text-primary transition-colors" />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-white/40 uppercase tracking-[0.2em] ml-1">Full Name / Display Name</label>
                                <div className="relative group/input">
                                    <Input
                                        value={formData.full_name}
                                        onChange={e => setFormData({ ...formData, full_name: e.target.value })}
                                        placeholder="Enter display name (e.g. John Doe)..."
                                        className="h-11 bg-black/40 border-white/5 pl-11 focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all rounded-xl font-bold tracking-tight"
                                    />
                                    <Edit2 className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within/input:text-primary transition-colors" />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-white/40 uppercase tracking-[0.2em] ml-1">
                                    {editingUser ? 'Reset Security Secret' : 'Authentication Password'}
                                </label>
                                <div className="relative group/input">
                                    <Input
                                        type="password"
                                        required={!editingUser}
                                        value={formData.password}
                                        onChange={e => setFormData({ ...formData, password: e.target.value })}
                                        placeholder={editingUser ? "Leave empty to keep current" : "Minimum 4 characters"}
                                        className="h-11 bg-black/40 border-white/5 pl-11 focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-all rounded-xl font-bold"
                                    />
                                    <Key className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within/input:text-primary transition-colors" />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Group Assignment Card */}
                    <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/5 space-y-5 relative overflow-hidden group/card">
                        <div className="absolute top-0 right-0 p-3 opacity-10 group-hover/card:opacity-20 transition-opacity">
                            <Shield className="w-12 h-12 text-info" />
                        </div>
                        <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-info flex items-center gap-2">
                            <div className="w-4 h-px bg-info/30" /> Policies & Profiles
                        </h4>
                        
                        <div className="space-y-4">
                            <div className="flex flex-col gap-2">
                                <label className="text-[9px] font-black text-white/40 uppercase tracking-[0.2em] ml-1">Assign New Policy</label>
                                <Select
                                    value={newGroup}
                                    onValueChange={(val) => {
                                        if (val && val !== 'none') {
                                            const currentGroups = formData.groups || [];
                                            if (!currentGroups.includes(val)) {
                                                setFormData({ ...formData, groups: [...currentGroups, val] });
                                            }
                                            setNewGroup(''); 
                                        }
                                    }}
                                >
                                    <SelectTrigger className="h-11 bg-black/40 border-white/5 rounded-xl hover:bg-black/60 transition-colors">
                                        <SelectValue placeholder="Select available profile..." />
                                    </SelectTrigger>
                                    <SelectContent className="bg-slate-950/95 backdrop-blur-xl border-white/10 rounded-2xl shadow-2xl overflow-hidden p-1">
                                        {availableProfiles.length > 0 ? availableProfiles.map(p => (
                                            <SelectItem key={p.id} value={p.name} className="focus:bg-primary/10 focus:text-primary rounded-xl py-2.5 transition-all">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-1.5 h-1.5 rounded-full bg-primary/40" />
                                                    <span className="font-bold tracking-tight">{p.name}</span>
                                                </div>
                                            </SelectItem>
                                        )) : (
                                            <SelectItem value="none" disabled className="text-white/20 italic">No policies defined</SelectItem>
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-white/40 uppercase tracking-[0.2em] ml-1">Effective Permissions</label>
                                <div className="flex flex-wrap gap-2.5 min-h-[64px] p-4 rounded-xl bg-black/40 border border-white/5 ring-1 ring-inset ring-white/5 shadow-inner">
                                    <AnimatePresence mode="popLayout">
                                        {(formData.groups || []).map(g => (
                                            <motion.div 
                                                initial={{ opacity: 0, scale: 0.8, y: 10 }}
                                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                                exit={{ opacity: 0, scale: 0.8, y: -10 }}
                                                key={g} 
                                                className="flex items-center gap-2 pl-3.5 pr-2 py-1.5 rounded-xl bg-info/10 text-info text-[10px] font-black uppercase tracking-widest border border-info/20 shadow-glow-sm shadow-info/5 group/badge hover:bg-info/20 transition-all cursor-default"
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
                                                    className="p-1 hover:bg-info/20 rounded-lg transition-colors text-info/60 hover:text-info"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </motion.div>
                                        ))}
                                    </AnimatePresence>
                                    {(!formData.groups || formData.groups.length === 0) && (
                                        <div className="flex items-center justify-center w-full h-full py-2">
                                            <span className="text-[10px] text-white/10 font-black uppercase tracking-[0.3em] italic">Pending Assignment</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Metadata Card */}
                    <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/5 space-y-5 relative overflow-hidden group/card">
                        <div className="absolute top-0 right-0 p-3 opacity-10 group-hover/card:opacity-20 transition-opacity">
                            <Layers className="w-12 h-12 text-slate-500" />
                        </div>
                        <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 flex items-center gap-2">
                            <div className="w-4 h-px bg-slate-400/30" /> System Documentation
                        </h4>
                        <div className="space-y-2">
                            <label className="text-[9px] font-black text-white/40 uppercase tracking-[0.2em] ml-1">Internal Reference Notes</label>
                            <Textarea
                                value={formData.comment || ''}
                                onChange={e => setFormData({ ...formData, comment: e.target.value })}
                                placeholder="Add administrative documentation for this identity..."
                                rows={3}
                                className="bg-black/40 border-white/5 focus:border-white/20 transition-all rounded-xl text-xs custom-scrollbar font-medium leading-relaxed"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-6 mt-4 border-t border-white/5">
                        <Button 
                            type="button" 
                            variant="ghost" 
                            onClick={() => setIsModalOpen(false)}
                            className="h-11 px-8 font-black text-[10px] uppercase tracking-widest text-white/30 hover:text-white hover:bg-white/5 rounded-xl transition-all"
                        >
                            Abort
                        </Button>
                        <Button 
                            type="submit" 
                            className="h-11 px-10 bg-linear-to-r from-primary to-indigo-600 font-black text-[10px] uppercase tracking-[0.25em] rounded-xl shadow-2xl shadow-primary/20 hover:shadow-primary/40 hover:scale-[1.02] active:scale-[0.98] transition-all relative overflow-hidden group/submit"
                            isLoading={loading && isModalOpen}
                        >
                            <div className="absolute inset-0 bg-white/10 translate-y-full group-hover/submit:translate-y-0 transition-transform duration-500" />
                            <span className="relative z-10">{editingUser ? 'Apply Changes' : 'Finalize Registration'}</span>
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
                            <div className="w-10 h-10 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
                            <p className="text-sm text-foreground-muted animate-pulse font-black uppercase tracking-[0.2em]">Retrieving analytics from engine...</p>
                        </div>
                    ) : usageStats ? (
                        <div className="grid grid-cols-2 gap-4">
                            <div className="col-span-2">
                                <MetricCard
                                    title="Total Data Transfer"
                                    value={((usageStats.total_bytes_out + usageStats.total_bytes_in) / (1024 * 1024)).toFixed(2)}
                                    subValue="MB Combined"
                                    icon={<Activity className="w-5 h-5" />}
                                    color="primary"
                                    variant="default"
                                    className="bg-primary/5 border-primary/20 shadow-glow-primary shadow-primary/5"
                                />
                            </div>

                            <MetricCard
                                title="Download"
                                value={(usageStats.total_bytes_out / (1024 * 1024)).toFixed(2)}
                                subValue="MB"
                                icon={<Download className="w-4 h-4" />}
                                color="success"
                                variant="compact"
                                className="bg-success/5 border-success/10"
                            />
                            <MetricCard
                                title="Upload"
                                value={(usageStats.total_bytes_in / (1024 * 1024)).toFixed(2)}
                                subValue="MB"
                                icon={<Activity className="w-4 h-4" />}
                                color="info"
                                variant="compact"
                                className="bg-info/5 border-info/10"
                            />
                            <MetricCard
                                title="Total Sessions"
                                value={usageStats.total_sessions.toString()}
                                icon={<Users className="w-4 h-4" />}
                                color="warning"
                                variant="compact"
                                className="bg-warning/5 border-warning/10"
                            />
                            <MetricCard
                                title="Duration"
                                value={(usageStats.total_duration_seconds / 3600).toFixed(1)}
                                subValue="Hours"
                                icon={<History className="w-4 h-4" />}
                                color="secondary"
                                variant="compact"
                                className="bg-indigo-500/5 border-indigo-500/10"
                            />

                            <div className="col-span-2 mt-2">
                                <TrafficTrendChart 
                                    username={selectedUsageUser || undefined} 
                                    title="Network Usage Trends" 
                                    height={280} 
                                />
                            </div>

                            <div className="col-span-2 p-4 rounded-2xl bg-white/[0.02] border border-white/5 flex items-start gap-3 transition-all hover:bg-white/[0.04]">
                                <div className="p-2 rounded-xl bg-primary/10 border border-primary/20">
                                    <ShieldCheck className="w-4 h-4 text-primary" />
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[10px] font-black text-white uppercase tracking-[0.2em]">Data Integrity & Clarity</p>
                                    <p className="text-[10px] text-muted-foreground/60 leading-relaxed font-medium uppercase tracking-tight">
                                        Traffic data is sourced from optimized materialized views in the Analytics Engine. 
                                        Metrics are calculated with a <span className="text-primary/80 font-bold">5-minute refresh cycle</span> for near real-time precision.
                                    </p>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="p-12 text-center border border-dashed border-white/10 rounded-2xl bg-white/[0.01]">
                            <div className="inline-flex p-4 rounded-2xl bg-white/[0.03] text-muted-foreground/40 mb-4 border border-white/5">
                                <Activity className="w-8 h-8" />
                            </div>
                            <p className="text-white font-black uppercase tracking-[0.2em] mb-1">No Activity Recorded</p>
                            <p className="text-[10px] text-muted-foreground/60 uppercase font-bold tracking-tight">This user has not established any active sessions in the last 30 days.</p>
                        </div>
                    )}
                    <div className="flex justify-end pt-4 mt-2 border-t border-white/5">
                        <Button 
                            variant="ghost" 
                            onClick={() => setIsUsageModalOpen(false)}
                            className="font-black uppercase tracking-[0.2em] text-[10px] h-10 px-6 hover:bg-white/5 transition-all"
                        >
                            Dismiss Analysis
                        </Button>
                    </div>
                </div>
            </Modal >
            <Modal
                open={isSessionModalOpen}
                onOpenChange={setIsSessionModalOpen}
                title={
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-warning/10 border border-warning/20">
                            <Wifi className="w-4 h-4 text-warning" />
                        </div>
                        <span className="font-black uppercase tracking-tight text-sm">
                            Session Control
                        </span>
                    </div>
                }
                size="md"
            >
                <div className="space-y-6">
                    <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-warning/60 flex items-center gap-2">
                                <Activity className="w-3.5 h-3.5" /> Real-time Operations
                            </h4>
                            <div className="px-2 py-0.5 rounded-md bg-warning/10 text-[8px] font-black uppercase text-warning border border-warning/20">
                                {sessionForm.username}
                            </div>
                        </div>

                        {sessionFormError && (
                            <motion.div 
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-[10px] font-bold text-destructive flex items-center gap-3"
                            >
                                <div className="w-1.5 h-1.5 rounded-full bg-destructive animate-pulse" />
                                {sessionFormError}
                            </motion.div>
                        )}

                        <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Target NAS IP Address</label>
                            <div className="relative group">
                                <Input
                                    value={sessionForm.nas_ip}
                                    onChange={e => {
                                        setSessionForm({ ...sessionForm, nas_ip: e.target.value });
                                        if (sessionFormError) setSessionFormError('');
                                    }}
                                    placeholder="e.g. 10.200.0.1"
                                    className="h-10 bg-black/20 border-white/5 pl-10 focus:border-warning/50 transition-all rounded-xl text-xs font-mono"
                                />
                                <Layers className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-warning transition-colors" />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Downstream (kbps)</label>
                                <div className="relative group">
                                    <Input
                                        type="number"
                                        value={sessionForm.max_down_kbps}
                                        onChange={e => {
                                            setSessionForm({ ...sessionForm, max_down_kbps: Number(e.target.value) || 0 });
                                            if (sessionFormError) setSessionFormError('');
                                        }}
                                        className="h-10 bg-black/20 border-white/5 pl-10 focus:border-primary/50 transition-all rounded-xl text-xs font-bold"
                                    />
                                    <Download className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors" />
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter ml-1">Upstream (kbps)</label>
                                <div className="relative group">
                                    <Input
                                        type="number"
                                        value={sessionForm.max_up_kbps}
                                        onChange={e => {
                                            setSessionForm({ ...sessionForm, max_up_kbps: Number(e.target.value) || 0 });
                                            if (sessionFormError) setSessionFormError('');
                                        }}
                                        className="h-10 bg-black/20 border-white/5 pl-10 focus:border-primary/50 transition-all rounded-xl text-xs font-bold"
                                    />
                                    <Activity className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors" />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-white/5">
                        <Button 
                            variant="destructive" 
                            onClick={() => void submitDisconnect()}
                            className="h-10 px-6 font-black text-[10px] uppercase tracking-widest bg-destructive/10 border-destructive/20 text-destructive hover:bg-destructive hover:text-white transition-all rounded-xl"
                        >
                            <WifiOff className="w-4 h-4 mr-2" /> Disconnect
                        </Button>
                        <Button 
                            onClick={() => void submitBandwidthChange()}
                            className="h-10 px-6 font-black text-[10px] uppercase tracking-widest bg-primary/10 border-primary/20 text-primary hover:bg-primary hover:text-white transition-all rounded-xl shadow-glow-sm shadow-primary/5"
                        >
                            <Zap className="w-4 h-4 mr-2" /> Apply Speed
                        </Button>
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
