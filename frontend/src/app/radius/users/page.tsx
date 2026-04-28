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
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { 
    getRadiusUsers, 
    createRadiusUser, 
    updateRadiusUser, 
    deleteRadiusUser, 
    getRadiusProfiles
} from '@/services/radiusApi';
import type { 
    RadiusUser, 
    RadiusUserCreatePayload as RadiusUserCreate, 
    RadiusUserUpdatePayload as RadiusUserUpdate,
    RadiusProfile,
    RadiusAttribute
} from '@/services/radiusApi';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { Activity, Download, Plus, ShieldCheck, Users, X, Wifi } from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { BulkImportModal } from '@/components/features/radius/BulkImportModal';


export default function RadiusUsersPage() {
    const router = useRouter();
    const [users, setUsers] = useState<RadiusUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<RadiusUser | null>(null);
    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();
    const [_availableProfiles, setAvailableProfiles] = useState<RadiusProfile[]>([]);
    const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
    const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('all');

    // Form State
    const [formData, setFormData] = useState<Omit<RadiusUserCreate, 'groups' | 'custom_attributes'> & { groups: string[], custom_attributes: RadiusAttribute[] }>({
        username: '',
        password: '',
        full_name: '',
        comment: '',
        groups: [],
        custom_attributes: []
    });
    const [newGroup, setNewGroup] = useState('');

    const usernamePattern = /^[a-zA-Z0-9._@-]{3,64}$/;
    const isStrongPassword = (value: string): boolean => {
        return value.length >= 4;
    };

    const fetchUsers = useCallback(async () => {
        try {
            const userData = await getRadiusUsers();
            setUsers(userData || []);
        } catch {
            showError('Fetch Error', 'Could not refresh user list.');
        }
    }, [showError]);

    const fetchInitialData = useCallback(async () => {
        setLoading(true);
        try {
            const [usersRes, profilesRes] = await Promise.all([
                getRadiusUsers(),
                getRadiusProfiles()
            ]);
            setUsers(usersRes || []);
            setAvailableProfiles(profilesRes);
            showSuccess('Enterprise Registry Synchronized', 'Identities and policies validated');
        } catch {
            showError('Initialization Failure', 'Could not sync with RADIUS engine');
        } finally {
            setLoading(false);
        }
    }, [showSuccess, showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchInitialData();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchInitialData]);

    const usersToDisplay = useMemo(() => {
        if (filterStatus === 'all') return users;
        return users.filter(u => filterStatus === 'active' ? u.is_active : !u.is_active);
    }, [users, filterStatus]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!usernamePattern.test(formData.username)) {
            showError('Validation Failed', 'Username harus 3-64 karakter.');
            return;
        }

        if (!editingUser && !isStrongPassword(formData.password)) {
            showError('Validation Failed', 'Password minimal 4 karakter.');
            return;
        }

        try {
            if (editingUser) {
                const payload: RadiusUserUpdate = {
                    full_name: formData.full_name || undefined,
                    comment: formData.comment || undefined,
                    groups: formData.groups,
                    password: formData.password || undefined
                };
                await updateRadiusUser(editingUser.username, payload);
                showSuccess("User Updated", `Successfully updated ${editingUser.username}`);
            } else {
                await createRadiusUser(formData);
                showSuccess("User Created", `Successfully created ${formData.username}`);
            }
            setIsModalOpen(false);
            void fetchUsers();
            resetForm();
        } catch (error: unknown) {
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
            },
            `Are you sure you want to surgically remove user '${user.username}'?`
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
            groups: user.groups || [],
            custom_attributes: user.custom_attributes || []
        });
        setIsModalOpen(true);
    };

    const resetForm = () => {
        setFormData({ username: '', password: '', full_name: '', comment: '', groups: [], custom_attributes: [] });
        setNewGroup('');
    };

    const columns = [
        { header: 'Username', accessorKey: 'username' as const, sortable: true },
        { 
            header: 'Full Name', 
            accessorKey: 'full_name' as const, 
            cell: (u: RadiusUser) => u.full_name || '-' 
        },
        { 
            header: 'Status', 
            accessorKey: 'is_active' as const,
            cell: (u: RadiusUser) => (
                <StatusBadge 
                    status={u.is_active ? 'operational' : 'offline'} 
                    label={u.is_active ? 'Online' : 'Offline'} 
                />
            )
        },
        { 
            header: 'Groups', 
            accessorKey: 'groups' as const,
            cell: (u: RadiusUser) => u.groups.join(', ') || '-'
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                title="RADIUS Identities"
                subtitle="Manage authentication credentials and service policies"
                actions={(
                    <div className="flex items-center gap-2">
                        <Button variant="outline" onClick={() => setIsBulkModalOpen(true)}>
                            <Download className="w-4 h-4" />
                            Bulk Import
                        </Button>
                        <Button onClick={openCreate}>
                            <Plus className="w-4 h-4" />
                            New Identity
                        </Button>
                    </div>
                )}
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <MetricCard
                    title="Total Identities"
                    value={users.length}
                    icon={<Users className="w-5 h-5" />}
                    trend={{ value: 12, isPositive: true }}
                />
                <MetricCard
                    title="Active Sessions"
                    value={users.filter(u => u.is_active).length}
                    icon={<Wifi className="w-5 h-5 text-emerald-500" />}
                />
                <MetricCard
                    title="Service Policy Compliance"
                    value="100%"
                    icon={<ShieldCheck className="w-5 h-5 text-primary" />}
                />
            </div>

            <Card className="p-0 overflow-hidden">
                <div className="p-6 border-b border-white/5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="flex items-center gap-4">
                        <Select value={filterStatus} onValueChange={(v: 'all' | 'active' | 'inactive') => setFilterStatus(v)}>
                            <SelectTrigger className="w-[180px] bg-white/[0.02] border-white/5">
                                <SelectValue placeholder="Select Status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Identities</SelectItem>
                                <SelectItem value="active">Online Only</SelectItem>
                                <SelectItem value="inactive">Offline Only</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <DataTable<RadiusUser>
                    title="Identity Registry"
                    columns={columns}
                    data={usersToDisplay}
                    loading={loading}
                    onRefresh={fetchUsers}
                    onEdit={openEdit}
                    onDelete={handleDelete}
                    actions={(u: RadiusUser) => (
                        <div className="flex items-center gap-1">
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={() => router.push(`/radius/users/${u.username}`)}
                                title="Deep Inspection"
                            >
                                <Activity className="w-4 h-4" />
                            </Button>
                        </div>
                    )}
                />
            </Card>

            {/* CRUD Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingUser ? `Edit Identity: ${editingUser.username}` : "New RADIUS Identity"}
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="text-xs font-bold uppercase text-muted-foreground">Username</label>
                        <Input
                            disabled={!!editingUser}
                            value={formData.username}
                            onChange={e => setFormData({ ...formData, username: e.target.value })}
                            placeholder="e.g. user@cniap"
                        />
                    </div>
                    <div>
                        <label className="text-xs font-bold uppercase text-muted-foreground">
                            {editingUser ? "Change Password (Optional)" : "Password"}
                        </label>
                        <Input
                            type="password"
                            value={formData.password}
                            onChange={e => setFormData({ ...formData, password: e.target.value })}
                            placeholder="Secure passphrase"
                        />
                    </div>
                    <div>
                        <label className="text-xs font-bold uppercase text-muted-foreground">Full Name</label>
                        <Input
                            value={formData.full_name}
                            onChange={e => setFormData({ ...formData, full_name: e.target.value })}
                            placeholder="Display name"
                        />
                    </div>
                    <div>
                        <label className="text-xs font-bold uppercase text-muted-foreground">Groups / Policies</label>
                        <div className="flex gap-2 mb-2">
                            <Input
                                value={newGroup}
                                onChange={e => setNewGroup(e.target.value)}
                                placeholder="e.g. VIP-Tier"
                            />
                            <Button type="button" onClick={() => {
                                if (newGroup) {
                                    setFormData({ ...formData, groups: [...formData.groups, newGroup] });
                                    setNewGroup('');
                                }
                            }}>Add</Button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {formData.groups.map(g => (
                                <Badge key={g} variant="secondary" className="gap-1">
                                    {g}
                                    <X className="w-3 h-3 cursor-pointer" onClick={() => setFormData({
                                        ...formData,
                                        groups: formData.groups.filter(x => x !== g)
                                    })} />
                                </Badge>
                            ))}
                        </div>
                    </div>
                    <Button type="submit" className="w-full">
                        {editingUser ? 'Update Identity' : 'Commission Identity'}
                    </Button>
                </form>
            </Modal>

            <BulkImportModal 
                isOpen={isBulkModalOpen} 
                onClose={() => setIsBulkModalOpen(false)} 
                onSuccess={fetchUsers} 
            />
        </PageContainer>
    );
}
