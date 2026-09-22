// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove physical hover and press transforms from enterprise interactions.
// REASON  : Scale and rotate utilities caused layout jitter and inconsistent control affordances.
// IMPACT  : Frontend interaction presentation only; handlers, state, and data flows remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

// [2026-05-18] engineer@sistem.id
// CHANGE : Standardized PolicyTable to use Carbon icons (Security, Flash, ChevronLeft, ChevronRight, Settings) for visual alignment with NOC theme.
// REASON : User requested complete consistency with NAS and Profiles pages.
// IMPACT : Policy Engine management table presentation.
// REF : none

// [2026-05-18] engineer@sistem.id
// CHANGE : Standardized border radius from rounded-sm to rounded (4px level 2 rounding) across all table cells, identity badges, and dropdowns.
// REASON : Satisfy visual parity request with NAS operational dashboard.
// IMPACT : Policy Engine management table styling.
// REF : BORDER-RADIUS-HARMONIZATION-2

"use client";

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Make Policy pagination controls functional and emit valid table footer markup.
// REASON  : Rows-per-page and arrow controls were visual-only, while a div nested directly in tr caused hydration errors.
// IMPACT  : Policy table client-side pagination and semantics; policy API contracts are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import React, { useState } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { 
 Security as IconShieldLock, 
 Flash as IconZap, 
 ChevronLeft as IconChevronLeft,
 ChevronRight as IconChevronRightTabler,
 Settings as IconSettings
} from '@/lib/icons/carbon';
import { cn } from '@/lib/utils';
import type { PolicyRule } from '@/services/policy-api';
import { PolicyEffectBadge } from "@/components/ui/PolicyChip";

interface PolicyTableProps {
 data: PolicyRule[];
 loading: boolean;
 onEdit: (policy: PolicyRule) => void;
 onRefresh: () => void;
}

export function PolicyTable({
 data,
 loading,
 onEdit,
 onRefresh
}: PolicyTableProps) {
 const [pageSize, setPageSize] = useState(20);
 const [pageIndex, setPageIndex] = useState(0);
 const pageCount = Math.max(1, Math.ceil(data.length / pageSize));
 const currentPage = Math.min(pageIndex, pageCount - 1);
 const paginatedData = data.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

 const columns: Column<PolicyRule>[] = [
 {
 header: 'Priority',
 accessorKey: 'priority',
 sortable: true,
 cell: (p) => (
 <div className="flex items-center justify-center w-7 h-7 bg-zinc-900 border border-zinc-800 rounded text-[11px] font-mono font-bold text-zinc-400">
 {p.priority}
 </div>
 )
 },
 {
 header: 'Policy Identity',
 accessorKey: 'name',
 sortable: true,
 cell: (p) => (
 <div className="flex items-center gap-3 group/identity min-w-[240px]">
 <div className="w-8 h-8 bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 rounded shadow-inner">
 <IconShieldLock size={14} className="text-zinc-500 group-hover/identity:text-zinc-300 transition-colors" />
 </div>
 <div className="flex flex-col overflow-hidden">
 <span className="font-bold text-zinc-200 text-[12px] truncate leading-none mb-1 group-hover/identity:text-blue-400 transition-colors">
 {p.name}
 </span>
 <span className="text-[10px] text-zinc-500 font-mono font-medium truncate tracking-tighter">
 {p.slug}
 </span>
 </div>
 </div>
 )
 },
 {
 header: 'Domain Scope',
 accessorKey: 'scope',
 sortable: true,
 cell: (p) => {
 const colors: Record<string, string> = {
 'authorization': 'text-blue-400 bg-blue-500/10 border-blue-500/20',
 'accounting': 'text-amber-400 bg-amber-500/10 border-amber-500/20',
 'coa': 'text-rose-400 bg-rose-500/10 border-rose-500/20',
 'global': 'text-zinc-400 bg-zinc-500/10 border-zinc-500/20',
 };
 return (
 <div className={cn(
 "px-2 py-0.5 border text-[9px] font-bold rounded text-center w-fit tracking-wider",
 colors[p.scope] || colors['global']
 )}>
 {p.scope}
 </div>
 );
 }
 },
 {
 header: 'Rule Effect',
 accessorKey: 'effect',
 cell: (p) => (
 <div className="flex items-center gap-2 min-w-[100px]">
 <PolicyEffectBadge effect={p.effect as 'permit' | 'deny'} size="sm" />
 </div>
 )
 },
 {
 header: 'Real-time Hits',
 accessorKey: 'hit_count',
 sortable: true,
 cell: (p) => (
 <div className="flex items-center gap-2 min-w-[80px]">
 <IconZap size={14} className="text-amber-500/80 animate-pulse" />
 <span className="text-[11px] font-mono font-bold text-zinc-300 tabular-nums">
 {p.hit_count?.toLocaleString() || 0}
 </span>
 </div>
 )
 },
 {
 header: 'Status',
 accessorKey: 'is_active',
 sortable: true,
 cell: (p) => (
 <div className="flex items-center gap-2 min-w-[100px]">
 <div className={cn(
 "h-1.5 w-1.5 rounded-full",
 p.is_active ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]" : "bg-rose-500"
 )} />
 <span className={cn(
 "text-[10px] font-bold tracking-tight",
 p.is_active ? "text-emerald-500" : "text-rose-500"
 )}>
 {p.is_active ? 'Operational' : 'Disabled'}
 </span>
 {p.ab_test_enabled && (
 <span className="px-1 py-0.5 bg-blue-500/10 border border-blue-500/20 text-blue-400 text-[8px] font-black rounded">A/B</span>
 )}
 </div>
 )
 }
 ];

 return (
 <DataTable<PolicyRule>
 data={paginatedData}
 columns={columns}
 loading={loading}
 onRefresh={onRefresh}
 density="compact"
 minRows={10}
 actions={(p) => (
 <button
 onClick={() => onEdit(p)}
 className="h-7 w-7 rounded border border-zinc-800/80 bg-zinc-900/20 flex items-center justify-center hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors "
 title="Edit Rule Configuration"
 >
 <IconSettings size={14} />
 </button>
 )}
 footer={
 <td colSpan={columns.length + 1} className="p-0">
 <div className="h-10 bg-[#111113] border-t border-zinc-800/50 flex items-center justify-between px-4">
 <div className="flex items-center gap-3">
 <span className="text-[10px] font-bold text-zinc-500 tracking-widest">
 {data.length} Rules Enforced
 </span>
 </div>

 <div className="flex items-center gap-6">
 <div className="flex items-center gap-2">
 <label htmlFor="policy-page-size" className="text-[10px] font-bold text-zinc-600 tracking-tighter">Rows</label>
 <select 
 id="policy-page-size"
 aria-label="Rows per page"
 className="bg-zinc-950 border border-zinc-800 text-[10px] font-bold text-zinc-300 px-1.5 py-0.5 rounded focus:outline-none focus:border-zinc-700"
 value={pageSize}
 onChange={(e) => {
 setPageSize(Number(e.target.value));
 setPageIndex(0);
 }}
 >
 <option value={10}>10</option>
 <option value={20}>20</option>
 <option value={50}>50</option>
 <option value={100}>100</option>
 </select>
 </div>

 <div className="flex items-center gap-1">
 <button type="button" aria-label="Previous page" disabled={currentPage === 0} onClick={() => setPageIndex(currentPage - 1)} className="p-1 text-zinc-600 hover:text-zinc-300 disabled:opacity-20 transition-colors">
 <IconChevronLeft size={16} />
 </button>
 <span className="text-[10px] font-mono font-bold text-zinc-400 px-2">
 {String(currentPage + 1).padStart(2, '0')} <span className="text-zinc-700 mx-1">/</span> {pageCount}
 </span>
 <button type="button" aria-label="Next page" disabled={currentPage >= pageCount - 1} onClick={() => setPageIndex(currentPage + 1)} className="p-1 text-zinc-600 hover:text-zinc-300 disabled:opacity-20 transition-colors">
 <IconChevronRightTabler size={16} />
 </button>
 </div>
 </div>
 </div>
 </td>
 }
 />
 );
}
