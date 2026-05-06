'use client';

// [2026-05-05] Antigravity
// CHANGE  : Overhauled RADIUS Users page to "Pure Enterprise Zinc" industrial aesthetic
// REASON  : Consistency with high-density NOC/SOC administrative standards
// IMPACT  : RADIUS Users management UI/UX and visual density
// REF     : UI-UX-PROFESSIONALIZATION

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { 
    IconPlus as Plus, 
    IconShieldCheck as Shield,
    IconFileImport as FileImport
} from '@tabler/icons-react';

import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { IndustrialRegistry, IndustrialSectionHeader } from '@/components/ui/IndustrialRegistry';
import { IndustrialForm, IndustrialFormField, IndustrialFormAction } from '@/components/ui/IndustrialForm';
import { TieredBreadcrumbs } from '@/components/features/monitoring/TieredBreadcrumbs';
import { BulkImportModal } from '@/components/features/radius/BulkImportModal';

import { UserStats } from '@/components/features/radius/users/UserStats';
import { UserTable } from '@/components/features/radius/users/UserTable';
import { UserInventoryControls } from '@/components/features/radius/users/UserInventoryControls';
import { UserBulkActions } from '@/components/features/radius/users/UserBulkActions';
import { 
    DEFAULT_USER_FILTERS, 
    type UserFilters 
} from '@/components/features/radius/users/user-management.types';

import { 
    getRadiusUsers, 
    createRadiusUser, 
    updateRadiusUser, 
    deleteRadiusUser, 
    getRadiusProfiles,
    disconnectUserSessions
} from '@/services/radiusApi';
import type { 
    RadiusUser, 
    RadiusUserCreatePayload as RadiusUserCreate, 
    RadiusUserUpdatePayload as RadiusUserUpdate,
    RadiusProfile,
    RadiusAttribute
} from '@/services/radiusApi';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';

const FILTER_STORAGE_KEY = 'user-inventory-filters-v2';
const RECENT_SEARCHES_KEY = 'user-inventory-recent-searches-v2';

function readStoredJson<T>(key: string, fallback: T): T {
    if (typeof window === 'undefined') return fallback;
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) as T : fallback;
    } catch {
        return fallback;
    }
}

function writeStoredJson(key: string, value: unknown) {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch { }
}

export default function RadiusUsersPage() {
    const router = useRouter();
    const [users, setUsers] = useState<RadiusUser[]>([]);
    const [profiles, setProfiles] = useState<RadiusProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<RadiusUser | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selectedUsers, setSelectedUsers] = useState<RadiusUser[]>([]);
    
    // [STATE] Advanced Filtering & Inventory Management
    const [filters, setFilters] = useState<UserFilters>(DEFAULT_USER_FILTERS);
    const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
    const [recentSearches] = useState<string[]>([]);
    const [pageSize, setPageSize] = useState(10);
    const [statsTimestamp, setStatsTimestamp] = useState(() => Date.now());

    const { showSuccess, showError } = useToast();
    const { confirmDelete } = useConfirmAction();

    // Form State
    const [formData, setFormData] = useState<RadiusUserCreate & { groups: string[], custom_attributes: RadiusAttribute[] }>({
        username: '',
        password: '',
        full_name: '',
        comment: '',
        groups: [],
        custom_attributes: []
    });
    const [newGroup, setNewGroup] = useState('');

    const usernamePattern = /^[a-zA-Z0-9._@-]{3,64}$/;
    
    // Storage Synchronization
    useEffect(() => { writeStoredJson(FILTER_STORAGE_KEY, filters); }, [filters]);
    useEffect(() => { writeStoredJson(RECENT_SEARCHES_KEY, recentSearches); }, [recentSearches]);

    const fetchData = useCallback(async (options?: { silent?: boolean }) => {
        const silent = options?.silent ?? false;
        if (!silent) setLoading(true);
        else setIsRefreshing(true);

        try {
            const [usersRes, profilesRes] = await Promise.all([
                getRadiusUsers(),
                getRadiusProfiles()
            ]);
            setUsers(usersRes || []);
            setProfiles(profilesRes || []);
        } catch {
            showError('Initialization Failure', 'Could not sync with RADIUS engine');
        } finally {
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [showError]);

    useEffect(() => {
        const load = async () => {
            await fetchData();
            setStatsTimestamp(Date.now());
        };
        void load();
    }, [fetchData]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!usernamePattern.test(formData.username)) {
            showError('Validation Failed', 'Identifier must be 3-64 characters.');
            return;
        }

        setIsSubmitting(true);
        try {
            if (editingUser) {
                const payload: RadiusUserUpdate = {
                    full_name: formData.full_name || undefined,
                    comment: formData.comment || undefined,
                    groups: formData.groups,
                    password: formData.password || undefined
                };
                await updateRadiusUser(editingUser.username, payload);
                showSuccess("User Updated", `Operational context synced for ${editingUser.username}`);
            } else {
                await createRadiusUser(formData);
                showSuccess("User Provisioned", `Identity ${formData.username} established in vault.`);
            }
            setIsModalOpen(false);
            void fetchData();
        } catch (error: unknown) {
            showError("Operation Failed", (error as Error).message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = (user: RadiusUser) => {
        confirmDelete(
            user.username,
            async () => {
                try {
                    await deleteRadiusUser(user.username);
                    showSuccess('Identity Revoked', `${user.username} purged from RADIUS engine.`);
                    void fetchData();
                } catch {
                    showError('Revocation Failed', 'Operational error during purge.');
                }
            },
            `Identities purged cannot be recovered. Ensure all active sessions are terminated.`
        );
    };
    
    const handleQuickDisconnect = async (username: string) => {
        setIsRefreshing(true);
        try {
            const res = await disconnectUserSessions(username);
            showSuccess("Disconnect Sent", `Signaled ${res.disconnected} sessions to terminate for ${username}.`);
        } catch (error) {
            showError("Command Failed", (error as Error).message);
        } finally {
            setIsRefreshing(false);
        }
    };

    const handleBulkAction = async (action: 'enable' | 'disable' | 'delete') => {
        if (action === 'delete') {
            confirmDelete(`${selectedUsers.length} Identities`, async () => {
                setIsRefreshing(true);
                try {
                    await Promise.all(selectedUsers.map(u => deleteRadiusUser(u.username)));
                    showSuccess('Bulk Revocation Complete', `${selectedUsers.length} identities purged.`);
                    setSelectedUsers([]);
                    void fetchData();
                } catch {
                    showError('Partial Failure', 'Some revocation operations failed.');
                } finally {
                    setIsRefreshing(false);
                }
            });
            return;
        }

        setIsRefreshing(true);
        try {
            await Promise.all(selectedUsers.map(u => updateRadiusUser(u.username, { is_active: action === 'enable' })));
            showSuccess('Bulk Update Complete', `Collective status updated to ${action}.`);
            setSelectedUsers([]);
            void fetchData();
        } catch {
            showError('Bulk Operation Failed', 'Registry update interrupted.');
        } finally {
            setIsRefreshing(false);
        }
    };

    const openCreate = () => {
        setEditingUser(null);
        setFormData({ username: '', password: '', full_name: '', comment: '', groups: [], custom_attributes: [] });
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

    const filteredUsers = useMemo(() => {
        return users.filter(u => {
            if (filters.query && !u.username.toLowerCase().includes(filters.query.toLowerCase()) && 
                !(u.full_name || '').toLowerCase().includes(filters.query.toLowerCase()) &&
                !(u.comment || '').toLowerCase().includes(filters.query.toLowerCase())) {
                return false;
            }
            if (filters.statuses.length > 0) {
                const status = u.is_active ? 'online' : 'offline';
                if (!filters.statuses.includes(status)) return false;
            }
            if (filters.groups.length > 0) {
                const hasMatchingGroup = u.groups.some(g => filters.groups.includes(g));
                if (!hasMatchingGroup) return false;
            }
            return true;
        });
    }, [users, filters]);

    const stats = useMemo(() => {
        const total = users.length;
        const active = users.filter(u => u.is_active).length;
        const restricted = users.filter(u => !u.is_active).length;
        const compliance = total > 0 ? Math.round((users.filter(u => u.groups.length > 0).length / total) * 100) : 0;
        
        const last24h = new Date(statsTimestamp - 24 * 60 * 60 * 1000);
        const recentProvisioning = users.filter(u => u.created_at && new Date(u.created_at) > last24h).length;

        return { total, active, restricted, compliance, recentProvisioning };
    }, [users, statsTimestamp]);

    const availableGroups = useMemo(() => profiles.map(p => p.name), [profiles]);
    const activeFiltersCount = useMemo(() => {
        let count = 0;
        if (filters.statuses.length > 0) count++;
        if (filters.groups.length > 0) count++;
        return count;
    }, [filters]);

    return (
        <PageContainer>
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-8 pb-20"
            >
                <div className="flex flex-col gap-1">
                    <TieredBreadcrumbs currentTier="global" />
                    <PageHeader
                        title={
                            <div className="flex items-center gap-4">
                                <div className="p-2.5 rounded-none bg-zinc-950 border border-zinc-800 shadow-none">
                                    <Shield className="w-6 h-6 text-zinc-100" />
                                </div>
                                <div className="flex flex-col">
                                    <div className="flex items-center gap-3">
                                        <span className="text-zinc-100 font-bold tracking-tight text-2xl">
                                            RADIUS Identities
                                        </span>
                                        <div className="px-2 py-0.5 rounded-none bg-zinc-800 border border-zinc-800 text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                                            Vault
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 mt-2">
                                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-emerald-500/10 border border-emerald-500/20">
                                            <div className="h-1.5 w-1.5 rounded-none bg-emerald-500" />
                                            <span className="text-[9px] text-emerald-400 font-bold uppercase tracking-wider">Operational</span>
                                        </div>
                                        <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest ml-1">
                                            Real-time synchronization active
                                        </span>
                                    </div>
                                </div>
                            </div>
                        }
                        subtitle="Consolidated management of network authentication credentials, policy assignments, and service compliance."
                        actions={(
                            <div className="flex items-center gap-3">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setIsBulkModalOpen(true)}
                                    className="h-10 px-6 rounded-none bg-zinc-900 border-zinc-800 text-zinc-400 font-bold uppercase tracking-widest text-[10px] hover:text-zinc-100 hover:bg-zinc-800 transition-all"
                                >
                                    <FileImport className="w-4 h-4 mr-2" /> Bulk Provisioning
                                </Button>
                                <Button
                                    variant="default"
                                    size="sm"
                                    onClick={openCreate}
                                    className="h-10 font-bold tracking-wider px-6 uppercase text-[11px] rounded-none bg-zinc-100 text-zinc-950 hover:bg-zinc-200 transition-all border-none"
                                >
                                    <Plus className="w-4 h-4 mr-2 stroke-[3px]" /> New Identity
                                </Button>
                            </div>
                        )}
                    />
                </div>

                <IndustrialRegistry transparent>
                    <div className="flex flex-col">
                        <IndustrialSectionHeader title="Telemetry Plane" />
                        <UserStats stats={stats} loading={loading} />
                    </div>
                </IndustrialRegistry>

                <IndustrialRegistry transparent className="!p-0">
                    <div className="space-y-6">
                        <IndustrialSectionHeader title="Registry Scope" />
                        <UserInventoryControls
                            filters={filters}
                            setFilters={setFilters}
                            isFilterPanelOpen={isFilterPanelOpen}
                            setIsFilterPanelOpen={setIsFilterPanelOpen}
                            isRefreshing={isRefreshing}
                            onRefresh={() => fetchData({ silent: true })}
                            onClearFilters={() => setFilters(DEFAULT_USER_FILTERS)}
                            activeFiltersCount={activeFiltersCount}
                            filteredCount={filteredUsers.length}
                            totalCount={users.length}
                            pageSize={pageSize}
                            setPageSize={setPageSize}
                            groupOptions={availableGroups}
                        />

                        <UserBulkActions
                            selectedCount={selectedUsers.length}
                            onAction={handleBulkAction}
                            onClear={() => setSelectedUsers([])}
                            loading={isRefreshing}
                        />
                        
                        <div className="flex flex-col">
                            <IndustrialSectionHeader title="Identity Registry" count={filteredUsers.length} />
                            <UserTable
                                data={filteredUsers}
                                loading={loading}
                                onEdit={openEdit}
                                onDelete={handleDelete}
                                onDeepInspect={(username) => router.push(`/radius/users/${username}`)}
                                onDisconnect={handleQuickDisconnect}
                                selectedUsers={selectedUsers}
                                onSelectionChange={setSelectedUsers}
                            />
                        </div>
                    </div>
                </IndustrialRegistry>
            </motion.div>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingUser ? `Identity Configuration: ${editingUser.username}` : "Provision New RADIUS Identity"}
                size="lg"
            >
                <IndustrialForm onSubmit={handleSubmit} className="mt-4">
                    <IndustrialFormField label="Identity Handle (Username)">
                        <Input
                            disabled={!!editingUser}
                            value={formData.username}
                            onChange={e => setFormData({ ...formData, username: e.target.value })}
                            placeholder="e.g. NOC-ADMIN@CNIAP"
                            className="bg-transparent border-none rounded-none uppercase text-[11px] font-bold tracking-widest placeholder:text-zinc-700 h-8 p-0 focus-visible:ring-0"
                        />
                    </IndustrialFormField>
                    <IndustrialFormField label={editingUser ? "Credential Rotation (Optional)" : "Primary Passphrase"}>
                        <Input
                            type="password"
                            value={formData.password}
                            onChange={e => setFormData({ ...formData, password: e.target.value })}
                            placeholder="OPERATIONAL-PASSPHRASE"
                            className="bg-transparent border-none rounded-none text-[11px] placeholder:text-zinc-700 h-8 p-0 focus-visible:ring-0"
                        />
                    </IndustrialFormField>
                    <IndustrialFormField label="Full Operational Name">
                        <Input
                            value={formData.full_name}
                            onChange={e => setFormData({ ...formData, full_name: e.target.value })}
                            placeholder="INDIVIDUAL NAME / SERVICE ROLE"
                            className="bg-transparent border-none rounded-none uppercase text-[11px] font-bold tracking-widest placeholder:text-zinc-700 h-8 p-0 focus-visible:ring-0"
                        />
                    </IndustrialFormField>
                    <IndustrialFormField label="Service Policies (Groups)">
                        <div className="flex gap-2">
                            <select
                                value={newGroup}
                                onChange={e => setNewGroup(e.target.value)}
                                className="flex h-8 w-full rounded-none border border-zinc-900 bg-zinc-950 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-zinc-100 placeholder:text-zinc-700 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <option value="" disabled className="text-zinc-600 font-normal">-- SELECT PROFILE --</option>
                                {availableGroups.filter(g => !formData.groups.includes(g)).map(g => (
                                    <option key={g} value={g}>{g}</option>
                                ))}
                            </select>
                            <Button 
                                type="button" 
                                onClick={() => {
                                    if (newGroup) {
                                        setFormData({ ...formData, groups: [...formData.groups, newGroup] });
                                        setNewGroup('');
                                    }
                                }}
                                className="bg-zinc-800 hover:bg-zinc-700 text-white rounded-none uppercase text-[9px] font-bold px-5 h-8 font-mono"
                            >
                                Assign
                            </Button>
                        </div>
                        <div className="flex flex-wrap gap-2 pt-3 mt-3 border-t border-zinc-900 min-h-[30px]">
                            {formData.groups.length > 0 ? formData.groups.map(g => (
                                <Badge key={g} variant="secondary" className="gap-2 bg-zinc-900 border-zinc-800 text-zinc-400 rounded-none text-[9px] uppercase font-bold tracking-widest">
                                    {g}
                                    <Plus className="w-3 h-3 rotate-45 cursor-pointer text-zinc-600 hover:text-red-400 transition-colors" onClick={() => setFormData({
                                        ...formData,
                                        groups: formData.groups.filter(x => x !== g)
                                    })} />
                                </Badge>
                            )) : (
                                <span className="text-[9px] text-zinc-700 font-bold uppercase tracking-widest italic">No policies assigned</span>
                            )}
                        </div>
                    </IndustrialFormField>
                    <IndustrialFormAction>
                        <Button 
                            type="submit" 
                            disabled={isSubmitting}
                            className="w-full bg-zinc-100 text-zinc-950 hover:bg-zinc-200 rounded-none uppercase text-[11px] font-bold tracking-[0.2em] h-14 border-none shadow-2xl font-mono"
                        >
                            {isSubmitting ? "Processing Registry..." : editingUser ? 'Update Operational Context' : 'Commission Identity'}
                        </Button>
                    </IndustrialFormAction>
                </IndustrialForm>
            </Modal>

            <BulkImportModal 
                isOpen={isBulkModalOpen} 
                onClose={() => setIsBulkModalOpen(false)} 
                onSuccess={fetchData} 
            />
        </PageContainer>
    );
}

