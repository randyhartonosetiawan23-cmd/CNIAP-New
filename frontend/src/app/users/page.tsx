'use client';

import type { Column } from '@/components/ui/DataTable';
import { DataTable } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import type { FilterConfig } from '@/components/ui/SearchFilter';
import { SearchFilter } from '@/components/ui/SearchFilter';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import type { User, UserCreate, UserUpdate } from '@/types';
import { apiFetch } from '@/lib/api-client';
import { Shield, UserCircle2, Plus, Users as UsersIcon } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Checkbox } from '@/components/ui/Checkbox';
import { PageHeader } from "@/components/layout/PageHeader";
import { PageContainer } from '@/components/ui/PageContainer';
import { Card, CardContent } from "@/components/ui/Card";

export default function UsersPage() {
    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();
    const [users, setUsers] = useState<User[]>([]);

    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<User | null>(null);

    // Search/Filter State
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('');
    const [roleFilter, setRoleFilter] = useState<string>('');

    // Form State
    const [formData, setFormData] = useState<UserCreate>({
        username: '',
        email: '',
        password: '',
        full_name: '',
        is_active: true
    });

    const fetchUsers = useCallback(async () => {
        setLoading(true);
        try {
            const data = await apiFetch<User[]>('/users/');
            setUsers(data);
        } catch (error) {
            showError('Failed to load users', (error as Error).message);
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

    // Filter users locally
    const filteredUsers = users.filter(user => {
        const matchesSearch =
            user.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
            user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (user.full_name?.toLowerCase().includes(searchQuery.toLowerCase()));

        const matchesStatus = !statusFilter ||
            (statusFilter === 'active' && user.is_active) ||
            (statusFilter === 'inactive' && !user.is_active);

        const matchesRole = !roleFilter ||
            (roleFilter === 'superadmin' && user.is_superuser) ||
            (roleFilter === 'user' && !user.is_superuser);

        return matchesSearch && matchesStatus && matchesRole;
    });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingUser) {
                // Update
                const payload: UserUpdate = { ...formData };
                if (!payload.password) delete payload.password;

                await apiFetch(`/users/${editingUser.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify(payload)
                });
                showSuccess('User updated', `${formData.username} has been updated`);
            } else {
                // Create
                await apiFetch('/users/', {
                    method: 'POST',
                    body: JSON.stringify(formData)
                });
                showSuccess('User created', `${formData.username} has been created`);
            }
            setIsModalOpen(false);
            fetchUsers();
            resetForm();
        } catch (error) {
            showError('Operation failed', (error as Error).message);
        }
    };

    const handleDelete = (user: User) => {
        confirmDelete(
            user.username,
            async () => {
                try {
                    await apiFetch(`/users/${user.id}`, { method: 'DELETE' });
                    showSuccess('User deleted', `${user.username} has been removed`);
                    void fetchUsers();
                } catch (error) {
                    showError('Failed to delete user', (error as Error).message);
                }
            }
        );
    };

    const openCreate = () => {
        setEditingUser(null);
        resetForm();
        setIsModalOpen(true);
    };

    const openEdit = (user: User) => {
        setEditingUser(user);
        setFormData({
            username: user.username,
            email: user.email,
            full_name: user.full_name || '',
            password: '',
            is_active: user.is_active
        });
        setIsModalOpen(true);
    };

    const resetForm = () => {
        setFormData({
            username: '',
            email: '',
            password: '',
            full_name: '',
            is_active: true
        });
    };

    const clearAllFilters = () => {
        setSearchQuery('');
        setStatusFilter('');
        setRoleFilter('');
    };

    const columns: Column<User>[] = [
        {
            header: 'User',
            cell: (u: User) => (
                <div className="flex items-center gap-3">
                    <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-lg shadow-[rgba(6,182,212,0.2)]"
                    >
                        {u.username.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                        <p className="font-medium text-slate-200">
                            {u.username}
                        </p>
                        <p className="text-xs text-slate-500">
                            {u.email}
                        </p>
                    </div>
                </div>
            )
        },
        { header: 'Full Name', accessorKey: 'full_name' },
        {
            header: 'Status',
            cell: (u: User) => (
                <StatusBadge
                    status={u.is_active ? 'active' : 'inactive'}
                    size="sm"
                    pulse={u.is_active}
                />
            )
        },
        {
            header: 'Role',
            cell: (u: User) => (
                <div className="flex items-center gap-2">
                    {u.is_superuser ? (
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-500 text-xs font-medium">
                            <Shield className="w-3 h-3" />
                            <span>Super Admin</span>
                        </div>
                    ) : (
                        <div className="flex items-center gap-1.5 text-slate-400 text-xs">
                            <UserCircle2 className="w-3.5 h-3.5" />
                            <span>{u.role_name || 'User'}</span>
                        </div>
                    )}
                </div>
            )
        }
    ];

    const filterConfigs: FilterConfig[] = [
        {
            key: 'status',
            label: 'Status',
            options: [
                { label: 'Active', value: 'active' },
                { label: 'Inactive', value: 'inactive' },
            ],
        },
        {
            key: 'role',
            label: 'Role',
            options: [
                { label: 'Super Admin', value: 'superadmin' },
                { label: 'Regular User', value: 'user' },
            ],
        },
    ];

    return (
        <PageContainer>
            <PageHeader
                title="User Management"
                subtitle="Manage administrator accounts, roles, and system access permissions."
                icon={UsersIcon}
                breadcrumbs={[
                    { label: "Settings", href: "/settings" },
                    { label: "Users" }
                ]}
                actions={
                    <Button onClick={openCreate} className="gap-2 shadow-lg shadow-[rgba(6,182,212,0.2)]">
                        <Plus size={16} />
                        Create User
                    </Button>
                }
            />

            <Card className="border-0 bg-transparent shadow-none glass-card p-1">
                <CardContent className="p-0">
                    <DataTable
                        title="Admin Users"
                        data={filteredUsers}
                        columns={columns}
                        loading={loading}
                        onRefresh={fetchUsers}
                        onCreate={openCreate}
                        onEdit={openEdit}
                        onDelete={handleDelete}
                        totalCount={users.length}
                        emptyIcon={<UserCircle2 className="w-10 h-10 text-slate-500" />}
                        emptyTitle="No users found"
                        emptyDescription="Create your first admin user to get started"
                        searchComponent={
                            <SearchFilter
                                searchPlaceholder="Search users..."
                                searchValue={searchQuery}
                                onSearchChange={setSearchQuery}
                                filters={filterConfigs}
                                filterValues={{ status: statusFilter, role: roleFilter }}
                                onFilterChange={(key, val) => {
                                    if (key === 'status') setStatusFilter(val as string);
                                    if (key === 'role') setRoleFilter(val as string);
                                }}
                                onClearAll={clearAllFilters}
                            />
                        }
                    />
                </CardContent>
            </Card>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingUser ? 'Edit User' : 'Create New User'}
            >
                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Username <span className="text-rose-500">*</span></label>
                        <Input
                            required
                            value={formData.username}
                            onChange={e => setFormData({ ...formData, username: e.target.value })}
                            className="bg-[rgba(2,6,23,0.5)] border-[rgba(255,255,255,0.1)]"
                        />
                        {!editingUser && <p className="text-[10px] text-slate-500">Unique identifier for login.</p>}
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Email <span className="text-rose-500">*</span></label>
                        <Input
                            type="email"
                            required
                            value={formData.email}
                            onChange={e => setFormData({ ...formData, email: e.target.value })}
                            className="bg-[rgba(2,6,23,0.5)] border-[rgba(255,255,255,0.1)]"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Full Name</label>
                        <Input
                            value={formData.full_name}
                            onChange={e => setFormData({ ...formData, full_name: e.target.value })}
                            className="bg-[rgba(2,6,23,0.5)] border-[rgba(255,255,255,0.1)]"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{editingUser ? 'New Password' : 'Password'} {!editingUser && <span className="text-rose-500">*</span>}</label>
                        <Input
                            type="password"
                            required={!editingUser}
                            minLength={8}
                            value={formData.password}
                            onChange={e => setFormData({ ...formData, password: e.target.value })}
                            className="bg-[rgba(2,6,23,0.5)] border-[rgba(255,255,255,0.1)]"
                        />
                        {!editingUser && <p className="text-[10px] text-slate-500">Min 8 chars. Secured with Argon2id.</p>}
                    </div>
                    <div className="pt-2">
                        <Checkbox
                            checked={formData.is_active}
                            onCheckedChange={(checked: boolean) => setFormData({ ...formData, is_active: checked })}
                            label="Active Account"
                        />
                    </div>

                    <div className="pt-4">
                        <Button
                            type="submit"
                            variant="default" // primary-glow replacement
                            className="w-full shadow-lg shadow-[rgba(6,182,212,0.2)]"
                        >
                            {editingUser ? 'Update User' : 'Create User'}
                        </Button>
                    </div>
                </form>
            </Modal>
        </PageContainer>
    );
}
