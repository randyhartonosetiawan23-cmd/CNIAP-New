'use client';

import type { Column} from '@/components/ui/DataTable';
import { DataTable } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import type { FilterConfig} from '@/components/ui/SearchFilter';
import { SearchFilter } from '@/components/ui/SearchFilter';
import { InfoTooltip } from '@/components/ui/tooltip';
import { useToast } from '@/context/ToastContext';
import type { User, UserCreate, UserUpdate } from '@/types';
import { apiFetch } from '@/utils/api';
import { Shield, UserCircle2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';

export default function UsersPage() {
    const { showSuccess, showError } = useToast();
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
        fetchUsers();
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

    const handleDelete = async (user: User) => {
        if (!confirm(`Are you sure you want to delete ${user.username}?`)) return;
        try {
            await apiFetch(`/users/${user.id}`, { method: 'DELETE' });
            showSuccess('User deleted', `${user.username} has been removed`);
            fetchUsers();
        } catch (error) {
            showError('Failed to delete user', (error as Error).message);
        }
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
                        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold"
                        style={{
                            background: 'var(--gradient-accent)',
                            color: 'white'
                        }}
                    >
                        {u.username.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                        <p className="font-medium" style={{ color: 'var(--color-foreground)' }}>
                            {u.username}
                        </p>
                        <p className="text-xs" style={{ color: 'var(--color-foreground-muted)' }}>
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
                <span
                    className="px-2.5 py-1 rounded-full text-xs font-medium"
                    style={{
                        backgroundColor: u.is_active ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                        color: u.is_active ? 'var(--color-success)' : 'var(--color-danger)'
                    }}
                >
                    {u.is_active ? '● Active' : '○ Inactive'}
                </span>
            )
        },
        {
            header: 'Role',
            cell: (u: User) => (
                <div className="flex items-center gap-2">
                    {u.is_superuser ? (
                        <>
                            <Shield className="w-4 h-4" style={{ color: 'var(--color-warning)' }} />
                            <span style={{ color: 'var(--color-warning)' }}>Super Admin</span>
                        </>
                    ) : (
                        <>
                            <UserCircle2 className="w-4 h-4" style={{ color: 'var(--color-foreground-muted)' }} />
                            <span style={{ color: 'var(--color-foreground-muted)' }}>{u.role_name || 'User'}</span>
                        </>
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
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div>
                <h1
                    className="text-2xl font-bold tracking-tight flex items-center gap-3"
                    style={{ color: 'var(--color-foreground)' }}
                >
                    <Shield className="w-7 h-7" style={{ color: 'var(--color-primary)' }} />
                    User Management
                    <InfoTooltip
                        title="User Management"
                        content="Manage admin accounts with role-based access control."
                        detail="Super Admins have full system access"
                    />
                </h1>
                <p className="text-sm mt-1" style={{ color: 'var(--color-foreground-muted)' }}>
                    Manage administrator accounts and permissions
                </p>
            </div>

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
                emptyIcon={<UserCircle2 className="w-10 h-10" style={{ color: 'var(--color-foreground-muted)' }} />}
                emptyTitle="No users found"
                emptyDescription="Create your first admin user to get started"
                searchComponent={
                    <SearchFilter
                        searchPlaceholder="Search by username, email, or name..."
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

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingUser ? 'Edit User' : 'Create New User'}
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium mb-1 flex items-center gap-1.5" style={{ color: 'var(--color-foreground)' }}>
                            Username
                            <InfoTooltip
                                title="Username"
                                content="Unique identifier for login. Cannot be changed after creation."
                                detail="Use lowercase letters and numbers only"
                            />
                        </label>
                        <input
                            type="text"
                            required
                            className="w-full px-3 py-2.5 rounded-xl border outline-none transition-all text-sm"
                            style={{
                                backgroundColor: 'var(--color-background-secondary)',
                                borderColor: 'var(--color-border)',
                                color: 'var(--color-foreground)',
                            }}
                            value={formData.username}
                            onChange={e => setFormData({ ...formData, username: e.target.value })}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-foreground)' }}>
                            Email
                        </label>
                        <input
                            type="email"
                            required
                            className="w-full px-3 py-2.5 rounded-xl border outline-none transition-all text-sm"
                            style={{
                                backgroundColor: 'var(--color-background-secondary)',
                                borderColor: 'var(--color-border)',
                                color: 'var(--color-foreground)',
                            }}
                            value={formData.email}
                            onChange={e => setFormData({ ...formData, email: e.target.value })}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-foreground)' }}>
                            Full Name
                        </label>
                        <input
                            type="text"
                            className="w-full px-3 py-2.5 rounded-xl border outline-none transition-all text-sm"
                            style={{
                                backgroundColor: 'var(--color-background-secondary)',
                                borderColor: 'var(--color-border)',
                                color: 'var(--color-foreground)',
                            }}
                            value={formData.full_name}
                            onChange={e => setFormData({ ...formData, full_name: e.target.value })}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-foreground)' }}>
                            {editingUser ? 'New Password (leave empty to keep current)' : 'Password'}
                        </label>
                        <input
                            type="password"
                            required={!editingUser}
                            minLength={8}
                            className="w-full px-3 py-2.5 rounded-xl border outline-none transition-all text-sm"
                            style={{
                                backgroundColor: 'var(--color-background-secondary)',
                                borderColor: 'var(--color-border)',
                                color: 'var(--color-foreground)',
                            }}
                            value={formData.password}
                            onChange={e => setFormData({ ...formData, password: e.target.value })}
                        />
                        {!editingUser && (
                            <p className="text-xs mt-1 flex items-center gap-1" style={{ color: 'var(--color-foreground-muted)' }}>
                                🔒 Minimum 8 characters. Stored with Argon2id hashing.
                            </p>
                        )}
                    </div>
                    <div className="flex items-center gap-3 pt-2">
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                checked={formData.is_active}
                                onChange={e => setFormData({ ...formData, is_active: e.target.checked })}
                                className="sr-only peer"
                            />
                            <div
                                className="w-11 h-6 rounded-full peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all"
                                style={{
                                    backgroundColor: formData.is_active ? 'var(--color-success)' : 'var(--color-border)',
                                }}
                            />
                        </label>
                        <span className="text-sm font-medium" style={{ color: 'var(--color-foreground)' }}>
                            Active Account
                        </span>
                    </div>

                    <div className="flex justify-end gap-3 pt-4">
                        <button
                            type="button"
                            onClick={() => setIsModalOpen(false)}
                            className="px-4 py-2 text-sm rounded-xl hover:bg-white/5 transition-colors"
                            style={{ color: 'var(--color-foreground-muted)' }}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-4 py-2 rounded-xl text-sm font-medium transition-all"
                            style={{
                                background: 'var(--gradient-primary)',
                                color: 'white',
                            }}
                        >
                            {editingUser ? 'Update User' : 'Create User'}
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
