// [2026-07-05] OpenCode
// CHANGE : Created UsersFilterPanel matching NAS filter panel pattern.
// REASON : Align user management filtering with enterprise NOC layout reference.
// IMPACT : Users page advanced filtering.
// REF : USERS-NOC-ALIGN-2026-07-05

"use client";

import React, { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { Close, Reset } from '@carbon/icons-react';

export interface UsersFilters {
 query: string;
 statuses: string[];
 roles: string[];
}

export const DEFAULT_USERS_FILTERS: UsersFilters = {
 query: '',
 statuses: [],
 roles: [],
};

interface UsersFilterPanelProps {
 isOpen: boolean;
 onClose: () => void;
 filters: UsersFilters;
 onFiltersChange: (f: UsersFilters) => void;
 users: { is_active: boolean; is_superuser: boolean; role_name?: string | null }[];
}

export function UsersFilterPanel({ isOpen, onClose, filters, onFiltersChange, users }: UsersFilterPanelProps) {
 const activeFilterCount = useMemo(() => {
 let count = 0;
 if (filters.statuses.length > 0) count += filters.statuses.length;
 if (filters.roles.length > 0) count += filters.roles.length;
 return count;
 }, [filters]);

 const toggleStatus = (status: string) => {
 const newStatuses = filters.statuses.includes(status)
 ? filters.statuses.filter(s => s !== status)
 : [...filters.statuses, status];
 onFiltersChange({ ...filters, statuses: newStatuses });
 };

 const toggleRole = (role: string) => {
 const newRoles = filters.roles.includes(role)
 ? filters.roles.filter(r => r !== role)
 : [...filters.roles, role];
 onFiltersChange({ ...filters, roles: newRoles });
 };

 const clearAll = () => {
 onFiltersChange(DEFAULT_USERS_FILTERS);
 };

 if (!isOpen) return null;

 return (
 <div className="border-b border-zinc-800 bg-zinc-950/95 backdrop-blur-sm">
 <div className="px-4 py-3">
 <div className="flex items-center justify-between mb-3">
 <div className="flex items-center gap-2">
 <span className="text-[10px] font-bold tracking-[0.08em] text-zinc-500">Advanced Filters</span>
 {activeFilterCount > 0 && (
 <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-emerald-500 text-[8px] font-bold text-zinc-950 leading-none">
 {activeFilterCount}
 </span>
 )}
 </div>
 <div className="flex items-center gap-2">
 {activeFilterCount > 0 && (
 <button
 type="button"
 onClick={clearAll}
 className="flex items-center gap-1 text-[10px] font-semibold text-zinc-500 hover:text-zinc-300 transition-colors"
 >
 <Reset size={11} />
 Clear all
 </button>
 )}
 <button
 type="button"
 onClick={onClose}
 className="p-1 text-zinc-500 hover:text-zinc-300 transition-colors"
 >
 <Close size={14} />
 </button>
 </div>
 </div>

 <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
 {/* Status Filter */}
 <div className="space-y-2">
 <span className="text-[10px] font-bold tracking-[0.08em] text-zinc-500">Status</span>
 <div className="flex flex-wrap gap-1.5">
 {['active', 'inactive'].map((status) => {
 const active = filters.statuses.includes(status);
 return (
 <button
 key={status}
 type="button"
 onClick={() => toggleStatus(status)}
 className={cn(
 "px-2 py-1 rounded text-[10px] font-semibold border transition-colors",
 active
 ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
 : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-300 hover:border-zinc-700"
 )}
 >
 {status.charAt(0).toUpperCase() + status.slice(1)}
 </button>
 );
 })}
 </div>
 </div>

 {/* Role Filter */}
 <div className="space-y-2">
 <span className="text-[10px] font-bold tracking-[0.08em] text-zinc-500">Role</span>
 <div className="flex flex-wrap gap-1.5">
 {['superadmin', 'admin', 'operator', 'viewer'].map((role) => {
 const active = filters.roles.includes(role);
 return (
 <button
 key={role}
 type="button"
 onClick={() => toggleRole(role)}
 className={cn(
 "px-2 py-1 rounded text-[10px] font-semibold border transition-colors",
 active
 ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
 : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-300 hover:border-zinc-700"
 )}
 >
 {role.charAt(0).toUpperCase() + role.slice(1)}
 </button>
 );
 })}
 </div>
 </div>

 {/* Quick Stats */}
 <div className="space-y-2">
 <span className="text-[10px] font-bold tracking-[0.08em] text-zinc-500">Summary</span>
 <div className="flex flex-col gap-1 text-[10px] text-zinc-500">
 <span>{users.length} total users</span>
 <span>{users.filter(u => u.is_active).length} active</span>
 <span>{users.filter(u => u.is_superuser).length} super admins</span>
 </div>
 </div>
 </div>
 </div>
 </div>
 );
}
