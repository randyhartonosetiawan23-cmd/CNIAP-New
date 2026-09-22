// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [2026-07-05] OpenCode
// CHANGE : Full redesign of Users page to match NAS Operational Workspace pattern.
// REASON : Align user management with enterprise NOC layout reference (KPI strip, contextual toolbar, filter panel, bulk actions, tabbed detail modal).
// IMPACT : Users page layout, toolbar, table, detail modal, bulk actions.
// REF : USERS-NOC-ALIGN-2026-07-05

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Column } from '@/components/ui/DataTable';
import { DataTable } from '@/components/ui/DataTable';
import { UserFormModal } from '@/components/features/users/UserFormModal';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import type { User, UserCreate, UserUpdate } from '@/types';
import { apiFetch, extractCollection } from '@/lib/api-client';
import { Security, Add, UserMultiple as UsersIcon, Renew as Refresh, Filter as FilterIcon } from '@/lib/icons/carbon';
import { cn } from '@/lib/utils';

import { UsersObservabilityGrid } from '@/components/features/users/UsersObservabilityGrid';
import { UsersFilterPanel, DEFAULT_USERS_FILTERS, type UsersFilters } from '@/components/features/users/UsersFilterPanel';
import { UsersBulkActions } from '@/components/features/users/UsersBulkActions';
import { UserDetailModal } from '@/components/features/users/UserDetailModal';

export default function UsersPage() {
 const { showSuccess, showError } = useToast();
 const { confirmDelete } = useConfirmAction();
 const [users, setUsers] = useState<User[]>([]);
 const [loading, setLoading] = useState(true);

 // Modal state
 const [isModalOpen, setIsModalOpen] = useState(false);
 const [editingUser, setEditingUser] = useState<User | null>(null);
 const [detailUser, setDetailUser] = useState<User | null>(null);

 // Filter state
 const [inventoryFilters, setInventoryFilters] = useState<UsersFilters>(DEFAULT_USERS_FILTERS);
 const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);

 // Selection state
 const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
 const [isRefreshing, setIsRefreshing] = useState(false);

 // Form state managed by UserFormModal

 // ── Data Fetching ──────────────────────────────────────────────────────
 const fetchUsers = useCallback(async () => {
 setLoading(true);
 try {
 const data = await apiFetch<User[]>('/users/');
 setUsers(extractCollection<User>(data));
 } catch (error) {
 showError('Failed to load users', (error as Error).message);
 } finally {
 setLoading(false);
 }
 }, [showError]);

 // [2026-07-19] randyhartonosetiawan23@mhs.politala.ac.id
 // CHANGE : Schedule the initial user fetch after the effect commit.
 // REASON : React Compiler rejects state-setting work invoked synchronously in effects.
 // IMPACT : Users UI fetch lifecycle only; no API contract changes.
 // REF : none
 useEffect(() => {
 void Promise.resolve().then(fetchUsers);
 }, [fetchUsers]);

 const handleRefresh = useCallback(async () => {
 setIsRefreshing(true);
 try {
 await fetchUsers();
 } finally {
 setIsRefreshing(false);
 }
 }, [fetchUsers]);

 // ── Derived Data ───────────────────────────────────────────────────────
 const stats = useMemo(() => {
 const total = users.length;
 const active = users.filter(u => u.is_active).length;
 const inactive = total - active;
 const superAdmins = users.filter(u => u.is_superuser).length;
 return { total, active, inactive, superAdmins };
 }, [users]);

 const filteredUsers = useMemo(() => {
 return users.filter(user => {
 const matchesSearch =
 user.username.toLowerCase().includes(inventoryFilters.query.toLowerCase()) ||
 user.email.toLowerCase().includes(inventoryFilters.query.toLowerCase()) ||
 (user.full_name?.toLowerCase().includes(inventoryFilters.query.toLowerCase()));

 const matchesStatus =
 inventoryFilters.statuses.length === 0 ||
 inventoryFilters.statuses.some(s =>
 (s === 'active' && user.is_active) ||
 (s === 'inactive' && !user.is_active)
 );

 const matchesRole =
 inventoryFilters.roles.length === 0 ||
 inventoryFilters.roles.some(r =>
 (r === 'superadmin' && user.is_superuser) ||
 (r === 'admin' && !user.is_superuser && user.role_name?.toLowerCase().includes('admin')) ||
 (r === 'operator' && user.role_name?.toLowerCase().includes('operator')) ||
 (r === 'viewer' && user.role_name?.toLowerCase().includes('viewer'))
 );

 return matchesSearch && matchesStatus && matchesRole;
 });
 }, [users, inventoryFilters]);

 const hasActiveFilters = useMemo(() => {
 return inventoryFilters.statuses.length > 0 || inventoryFilters.roles.length > 0;
 }, [inventoryFilters]);

 // ── Actions ────────────────────────────────────────────────────────────
 const handleBulkAction = useCallback(async (action: 'activate' | 'deactivate' | 'delete') => {
 if (action === 'delete') {
 confirmDelete(
 `${selectedUsers.length} user(s)`,
 async () => {
 try {
 await Promise.all(selectedUsers.map(u =>
 apiFetch(`/users/${u.id}`, { method: 'DELETE' })
 ));
 showSuccess('Batch delete complete.', `${selectedUsers.length} users deleted.`);
 setSelectedUsers([]);
 void fetchUsers();
 } catch {
 showError('Deletion failed.');
 }
 }
 );
 return;
 }

 setIsRefreshing(true);
 try {
 await Promise.all(selectedUsers.map(u =>
 apiFetch(`/users/${u.id}`, {
 method: 'PATCH',
 body: JSON.stringify({ is_active: action === 'activate' })
 })
 ));
 showSuccess(`Batch ${action} complete.`, `${selectedUsers.length} users updated.`);
 setSelectedUsers([]);
 void fetchUsers();
 } catch {
 showError('Batch operation failed.');
 } finally {
 setIsRefreshing(false);
 }
 }, [selectedUsers, confirmDelete, showSuccess, showError, fetchUsers]);

 // ── Form Handlers ──────────────────────────────────────────────────────
 const handleSubmit = async (data: UserCreate | UserUpdate) => {
 try {
 if (editingUser) {
 await apiFetch(`/users/${editingUser.id}`, {
 method: 'PATCH',
 body: JSON.stringify(data)
 });
 showSuccess('User updated', `${data.username || editingUser.username} has been updated`);
 } else {
 await apiFetch('/users/', {
 method: 'POST',
 body: JSON.stringify(data)
 });
 showSuccess('User created', `${data.username} has been created`);
 }
 void fetchUsers();
 resetForm();
 } catch (error) {
 showError('Operation failed', (error as Error).message);
 throw error; // Re-throw so UserFormModal can handle it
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
 setIsModalOpen(true);
 };

 const openEdit = (user: User) => {
 setEditingUser(user);
 setIsModalOpen(true);
 };

 const resetForm = () => {
 // Form state is managed by UserFormModal
 };

 // ── Table Columns ──────────────────────────────────────────────────────
 const columns: Column<User>[] = [
 {
 header: 'Identity',
 accessorKey: 'username',
 sortable: true,
 size: 300,
 cell: (u: User) => (
 <button
 type="button"
 onClick={() => setDetailUser(u)}
 title={`Open details for ${u.username}`}
 className="group/id flex w-full min-w-0 items-center gap-2 rounded-[2px] py-1.5 text-left outline-none transition-colors hover:bg-white/[0.02] focus-visible:ring-2 focus-visible:ring-blue-500/40"
 >
 <div className="h-8 w-8 rounded border border-zinc-700 bg-zinc-800/80 flex items-center justify-center text-[10px] font-bold text-zinc-300 font-mono shrink-0">
 {u.username.substring(0, 2).toUpperCase()}
 </div>
 <div className="flex min-w-0 flex-col gap-0.5">
 <span className="truncate text-[12.5px] font-semibold tracking-tight text-zinc-50 transition-colors group-hover/id:text-blue-300" title={u.username}>
 {u.username}
 </span>
 <span className="truncate text-[10px] font-medium tabular-nums leading-none text-zinc-500">
 {u.email}
 </span>
 </div>
 </button>
 )
 },
 {
 header: 'Full Name',
 accessorKey: 'full_name',
 sortable: true,
 size: 180,
 cell: (u: User) => (
 <span className="text-[11px] text-zinc-400 font-medium">
 {u.full_name || '---'}
 </span>
 )
 },
 {
 header: 'Status',
 accessorKey: 'is_active',
 sortable: true,
 size: 120,
 cell: (u: User) => (
 <div className={cn(
 "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[10px] font-semibold border",
 u.is_active
 ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
 : "bg-zinc-800 text-zinc-500 border-zinc-800"
 )}>
 <div className={cn("w-1.5 h-1.5 rounded-full", u.is_active ? "bg-emerald-400" : "bg-zinc-600")} />
 {u.is_active ? 'Active' : 'Inactive'}
 </div>
 )
 },
 {
 header: 'Role',
 accessorKey: 'is_superuser',
 sortable: true,
 size: 160,
 cell: (u: User) => {
 if (u.is_superuser) {
 return (
 <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[10px] font-bold">
 <Security size={11} />
 <span>Super Admin</span>
 </div>
 );
 }
 return (
 <span className="text-[11px] text-zinc-400 font-medium">
 {u.role_name || 'User'}
 </span>
 );
 }
 },
 {
 header: 'Department',
 accessorKey: 'department',
 size: 140,
 cell: (u: User) => (
 <span className="text-[11px] text-zinc-500 font-medium">
 {u.department || '---'}
 </span>
 )
 }
 ];

 // ── Render ─────────────────────────────────────────────────────────────
 return (
 <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col gap-2">
 {/* Header */}
 <header data-ui-contract="page-header" className="relative z-10 flex min-h-[72px] items-center justify-between gap-4 border border-zinc-800 bg-zinc-900 px-4 py-4 md:px-5">
 <div className="flex items-center gap-2.5 min-w-0">
 <div className="h-9 w-9 bg-zinc-900/80 flex items-center justify-center rounded-md shrink-0">
 <UsersIcon size={16} className="text-zinc-500" />
 </div>
 <div className="flex flex-col min-w-0">
 <h1 className="text-[14px] font-semibold text-zinc-200 tracking-tight leading-none truncate">
 User Management
 </h1>
 <div className="hidden sm:flex items-center gap-2.5 mt-1">
 <span className="text-[10px] text-zinc-500 font-medium truncate">
 Administrator accounts, roles, and system access permissions
 </span>
 <span className="text-zinc-700/60 text-[9px] mx-0.5">|</span>
 <div className="flex items-center gap-1.5">
 <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
 <span className="text-[10px] text-zinc-400 font-medium">Registry Active</span>
 </div>
 <span className="text-zinc-700/60 text-[9px] mx-0.5">|</span>
 <span className="text-[10px] text-zinc-400 font-mono tabular-nums">{users.length} accounts</span>
 </div>
 </div>
 </div>
 <div className="flex items-center gap-1 shrink-0">
 <button
 type="button"
 onClick={handleRefresh}
 className="inline-flex h-8 w-8 items-center justify-center gap-1.5 rounded bg-zinc-900 text-[11px] font-medium text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 sm:w-auto sm:px-2.5"
 title="Refresh user registry"
 aria-label="Refresh user registry"
 >
 <Refresh size={15} className={cn(isRefreshing && "animate-spin [animation-direction:reverse]")} />
 <span className="hidden md:inline">Refresh</span>
 </button>
 <button
 type="button"
 onClick={openCreate}
 className="inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded bg-zinc-200 px-2.5 text-[11px] font-semibold text-zinc-950 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 md:px-3"
 >
 <Add size={15} />
 <span>Create User</span>
 </button>
 </div>
 </header>

 {/* Main Content */}
 <main className="flex-1 overflow-y-auto custom-scrollbar relative bg-zinc-950">
 <div className="flex flex-col min-h-full">
 {/* KPI Strip */}
 <section className="bg-zinc-950 border-b border-zinc-800/50">
 <UsersObservabilityGrid
 total={stats.total}
 active={stats.active}
 inactive={stats.inactive}
 superAdmins={stats.superAdmins}
 />
 </section>

 {/* Filter Panel */}
 <UsersFilterPanel
 isOpen={isFilterPanelOpen}
 onClose={() => setIsFilterPanelOpen(false)}
 filters={inventoryFilters}
 onFiltersChange={setInventoryFilters}
 users={users}
 />

 {/* Table Toolbar */}
 <div className="flex flex-col gap-3 border-b border-zinc-800 bg-zinc-950/95 px-3 py-2.5 backdrop-blur-sm sm:flex-row sm:items-center">
 <div className="hidden w-44 shrink-0 flex-col lg:flex">
 <span className="text-[10px] font-bold tracking-[0.08em] text-zinc-500">Registry controls</span>
 <span className="text-[10px] text-zinc-600 tabular-nums">{filteredUsers.length}/{users.length} users visible</span>
 </div>

 <div className="relative flex-1 min-w-0 group">
 <input
 id="users-table-search"
 type="search"
 placeholder="Search username, email, or name"
 className="h-9 w-full rounded border border-zinc-800 bg-zinc-900 px-3 text-[12px] text-zinc-200 transition-colors placeholder:text-zinc-600 focus:border-zinc-600 focus:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
 value={inventoryFilters.query}
 onChange={(e) => setInventoryFilters({ ...inventoryFilters, query: e.target.value })}
 />
 </div>

 <div className="flex items-center gap-2 shrink-0">
 <button
 type="button"
 onClick={() => setIsFilterPanelOpen((open) => !open)}
 className={cn(
 "relative flex h-9 shrink-0 items-center gap-1.5 rounded border px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
 isFilterPanelOpen
 ? "bg-zinc-800 border-zinc-600 text-zinc-100"
 : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
 )}
 title="Advanced filters"
 aria-expanded={isFilterPanelOpen}
 >
 <FilterIcon size={13} />
 <span>Filter</span>
 {hasActiveFilters && (
 <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-emerald-500 text-[8px] font-bold text-zinc-950 leading-none">
 {inventoryFilters.statuses.length + inventoryFilters.roles.length}
 </span>
 )}
 </button>

 {hasActiveFilters && (
 <button
 type="button"
 onClick={() => setInventoryFilters(DEFAULT_USERS_FILTERS)}
 className="h-9 rounded border border-zinc-800 bg-zinc-950 px-3 text-[11px] font-semibold text-zinc-500 transition-colors hover:border-zinc-700 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
 >
 Reset
 </button>
 )}

 <span className="hidden whitespace-nowrap text-[10px] font-bold tabular-nums text-zinc-500 sm:inline">
 {filteredUsers.length} user{filteredUsers.length !== 1 ? 's' : ''}
 </span>
 </div>
 </div>

 {/* Bulk Actions */}
 <UsersBulkActions
 selectedCount={selectedUsers.length}
 onAction={handleBulkAction}
 onClear={() => setSelectedUsers([])}
 loading={isRefreshing}
 />

 {/* Table */}
 <div className="border-t border-zinc-800/30 overflow-x-auto">
 <DataTable
 data={filteredUsers}
 columns={columns}
 loading={loading}
 onEdit={openEdit}
 onDelete={handleDelete}
 enableRowSelection
 _selectedRows={selectedUsers}
 onSelectionChange={setSelectedUsers}
 density="compact"
 hidePagination={true}
 borderless
 pageSize={10}
 minRows={10}
 emptyIcon={<UsersIcon className="w-8 h-8 text-zinc-700" />}
 emptyTitle={hasActiveFilters ? "No users match current filters" : "No users registered"}
 emptyDescription={hasActiveFilters ? "Try adjusting or clearing your active filters" : "Create your first admin user to get started"}
 emptyAction={hasActiveFilters ? (
 <button
 type="button"
 onClick={() => setInventoryFilters(DEFAULT_USERS_FILTERS)}
 className="mt-2 h-9 px-6 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold rounded transition-colors shadow-lg"
 >
 Clear filters
 </button>
 ) : (
 <button
 type="button"
 onClick={openCreate}
 className="mt-2 h-9 px-6 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold rounded transition-colors shadow-lg"
 >
 Create User
 </button>
 )}
 />
 </div>
 </div>
 </main>

 {/* Detail Modal */}
 <UserDetailModal
 user={detailUser}
 onClose={() => setDetailUser(null)}
 />

 {/* Create/Edit Modal */}
 <UserFormModal
 isOpen={isModalOpen}
 onClose={() => {
 setIsModalOpen(false);
 resetForm();
 }}
 onSubmit={handleSubmit}
 editingUser={editingUser}
 />
 </div>
 );
}
// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Adopt the shared operational page-header geometry.
// REASON  : Users retained a bespoke sticky toolbar that diverged from standard route headers.
// IMPACT  : Users header presentation only.
// REF     : UI-CONSISTENCY-CONTRACT-2026-09-16
