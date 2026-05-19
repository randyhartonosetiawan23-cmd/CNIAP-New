// [2026-05-18] engineer@sistem.id
// CHANGE  : Flattened column structure to eliminate nested headers and refined column labels (Identity, Entity Name, Status, Access Groups, Sessions, Data Usage (30d), Date Created) for maximum clarity and parity with NAS Table.
// REASON  : User request: "hilangkan nest header dan sesuaikan lagi agar sama seperti halaman NAS, dan selain itu istilahnya coba ganti agar lebih jelas dan konsisten"
// IMPACT  : RADIUS Users main data table layout, header rendering, and term consistency
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN, FLAT-TABLE-HEADER-ALIGN

"use client";

import React, { useMemo } from 'react';
import { 
    Flash as Zap, 
    Edit, 
    TrashCan as Trash, 
    Time as Clock, 
    Launch as ExternalLink, 
    ChevronLeft, 
    ChevronRight,
    UserMultiple as IconUsers
} from '@carbon/icons-react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';
import type { RadiusUser } from '@/types';

interface UserTableProps {
    data: RadiusUser[];
    loading: boolean;
    onEdit: (user: RadiusUser) => void;
    onDelete: (user: RadiusUser) => void;
    onDeepInspect: (username: string) => void;
    selectedUsers: RadiusUser[];
    onSelectionChange: (users: RadiusUser[]) => void;
    onDisconnect?: (username: string) => void;
    hidePagination?: boolean;
}

export function UserTable({
    data,
    loading,
    onEdit,
    onDelete,
    onDeepInspect,
    selectedUsers,
    onSelectionChange,
    onDisconnect,
    hidePagination = false
}: UserTableProps) {
    const columns = useMemo((): Column<RadiusUser>[] => [
        {
            header: 'Identity',
            id: 'username',
            accessorKey: 'username',
            sortable: true,
            className: 'w-full',
            // [2026-05-19] engineer@sistem.id
            // CHANGE  : Reorganized identity sub-text to display full_name and moved comment to a dedicated column.
            // REASON  : User request to place entityname under identity and make entityname column show comments.
            // IMPACT  : UserTable Column Layout
            // REF     : none
            cell: (user: RadiusUser) => (
                <div className="flex flex-col gap-0.5 py-1">
                    <span className="text-[11px] font-black text-zinc-100 tracking-tight font-mono">
                        {user.username}
                    </span>
                    <span className="text-[9px] text-zinc-500 font-bold tracking-tighter truncate max-w-[150px]">
                        {user.full_name || 'Anonymous Entity'}
                    </span>
                </div>
            )
        },
        {
            header: 'Comment',
            id: 'comment',
            accessorKey: 'comment',
            sortable: true,
            cell: (user: RadiusUser) => (
                <span className="text-[10px] font-bold text-zinc-400 tracking-tight whitespace-nowrap">
                    {user.comment || '—'}
                </span>
            )
        },
        {
            header: 'Department',
            id: 'department',
            accessorKey: 'department',
            sortable: true,
            cell: (user: RadiusUser) => (
                <span className="text-[10px] font-black text-zinc-400 tracking-tight whitespace-nowrap font-mono">
                    {user.department || '—'}
                </span>
            )
        },
        {
            header: 'Status',
            id: 'is_active',
            accessorKey: 'is_active',
            sortable: true,
            width: '120px',
            cell: (user: RadiusUser) => (
                <div className={cn(
                    "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border border-zinc-800/50",
                    user.is_active 
                        ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
                        : "bg-rose-500/10 border-rose-500/20 text-rose-400"
                )}>
                    <div className={cn(
                        "w-1 h-1 rounded-full",
                        user.is_active 
                            ? "bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.5)] animate-heartbeat" 
                            : "bg-rose-400"
                    )} />
                    {user.is_active ? "Authorized" : "Suspended"}
                </div>
            )
        },
        {
            header: 'Access Groups',
            id: 'groups',
            accessorKey: 'groups',
            sortable: true,
            cell: (user: RadiusUser) => (
                <div className="flex flex-wrap gap-1.5 max-w-[200px]">
                    {user.groups && user.groups.length > 0 ? user.groups.map(g => (
                        <Badge 
                            key={g} 
                            variant="secondary" 
                            className="bg-zinc-900 border-zinc-800 text-zinc-500 rounded text-[8px] font-bold capitalize tracking-tighter px-2 py-0"
                        >
                            {g}
                        </Badge>
                    )) : (
                        <span className="text-[9px] text-zinc-700 italic font-bold capitalize tracking-tighter opacity-40">Default Policy</span>
                    )}
                </div>
            )
        },
        {
            header: 'Sessions',
            id: 'active_sessions',
            accessorKey: 'active_sessions',
            sortable: true,
            width: '60px',
            cell: (user: RadiusUser) => (
                <div className="flex items-center justify-center">
                    <span className={cn(
                        "text-[10px] font-black font-mono px-2 py-0.5 rounded border border-zinc-800",
                        (user.active_sessions || 0) > 0 ? "text-amber-500 bg-amber-500/5 border-amber-500/20" : "text-zinc-600 bg-zinc-900/50"
                    )}>
                        {(user.active_sessions || 0).toString().padStart(2, '0')}
                    </span>
                </div>
            )
        },
        {
            header: 'Data Usage (30d)',
            id: 'total_usage_30d',
            accessorKey: 'total_usage_30d',
            sortable: true,
            width: '110px',
            cell: (user: RadiusUser) => {
                const bytes = user.total_usage_30d || 0;
                let display = '—';
                if (bytes > 0) {
                    const mb = bytes / (1024 * 1024);
                    display = mb > 1024
                        ? `${(mb / 1024).toFixed(1)} GB`
                        : `${mb.toFixed(0)} MB`;
                }
                return (
                    <div className="flex flex-col items-end gap-0.5 pr-2">
                        <span className={cn(
                            "text-[10px] font-mono font-bold",
                            bytes > 0 ? "text-emerald-400" : "text-zinc-600"
                        )}>
                            {display}
                        </span>
                        {bytes === 0 && (
                            <span className="text-[8px] font-bold text-zinc-700 capitalize tracking-tighter opacity-60">
                                No Data
                            </span>
                        )}
                    </div>
                );
            }
        },
        {
            header: 'Date Created',
            id: 'created_at',
            accessorKey: 'created_at',
            sortable: true,
            width: '140px',
            cell: (user: RadiusUser) => (
                <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5 text-zinc-500">
                        <Clock size={10} className="opacity-40" />
                        <span className="text-[9px] font-bold font-mono tracking-tighter">
                            {user.created_at ? new Date(user.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : 'Legacy'}
                        </span>
                    </div>
                    {user.created_by && (
                        <span className="text-[7px] text-zinc-700 font-black capitalize tracking-widest ml-4 mt-0.5">
                            {user.created_by}
                        </span>
                    )}
                </div>
            )
        }
    ], []);

    return (
        <DataTable<RadiusUser>
            data={data}
            columns={columns}
            loading={loading}
            enableRowSelection
            _selectedRows={selectedUsers}
            onSelectionChange={onSelectionChange}
            emptyTitle="Identity Management Empty"
            emptyDescription="The identity vault is currently synchronized but contains no active RADIUS users matching this segment."
            hidePagination={hidePagination}
            minRows={10}
            density="compact"
            borderless
            actions={(user: RadiusUser) => (
                <div className="flex items-center justify-center gap-1 opacity-40 group-hover:opacity-100 transition-all duration-200">
                    <button
                        onClick={() => onDisconnect?.(user.username)}
                        disabled={!user.is_active}
                        className="p-1.5 text-zinc-500 hover:text-amber-500 hover:bg-zinc-800 disabled:opacity-20 transition-all rounded cursor-pointer"
                        title="Quick Disconnect (CoA)"
                    >
                        <Zap size={14} />
                    </button>
                    <button
                        onClick={() => onEdit(user)}
                        className="p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition-all rounded cursor-pointer"
                        title="Modify Configuration"
                    >
                        <Edit size={14} />
                    </button>
                    <button
                        onClick={() => onDeepInspect(user.username)}
                        className="p-1.5 text-zinc-500 hover:text-emerald-400 hover:bg-zinc-800 transition-all rounded cursor-pointer"
                        title="Forensic Analysis"
                    >
                        <ExternalLink size={14} />
                    </button>
                    <div className="w-px h-3 bg-zinc-800 mx-1" />
                    <button
                        onClick={() => onDelete(user)}
                        className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-all rounded cursor-pointer"
                        title="Revoke Identity"
                    >
                        <Trash size={14} />
                    </button>
                </div>
            )}
            rowClassName={(user: RadiusUser) => !user.is_active ? 'opacity-60 grayscale-[0.5]' : ''}
            emptyIcon={<IconUsers size={28} className="text-zinc-700" />}
            footer={(table) => (
                <td colSpan={10} className="px-4 py-3 bg-[#0f0f11] border-t border-zinc-800/50">
                    {data.length > 0 && (
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-500 tracking-wider">
                                <span>Registry navigation</span>
                                <div className="w-1 h-1 rounded-full bg-zinc-800" />
                                <span className="text-zinc-300 font-mono">
                                    {table.getPageCount() > 1
                                        ? `Page ${table.getState().pagination.pageIndex + 1} / ${table.getPageCount()}`
                                        : `${data.length} identities synchronized`
                                    }
                                </span>
                            </div>

                            <div className="flex items-center gap-6">
                                {!hidePagination && (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-bold text-zinc-500 tracking-wider">Rows per page</span>
                                            <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded overflow-hidden">
                                                {[10, 20, 50, 100].map((size) => (
                                                    <button
                                                        key={size}
                                                        type="button"
                                                        onClick={() => table.setPageSize(size)}
                                                        className={cn(
                                                            "px-2.5 py-0.5 text-[10px] font-bold transition-all border-r last:border-0 border-zinc-800 tabular-nums cursor-pointer",
                                                            table.getState().pagination.pageSize === size
                                                                ? "bg-zinc-800 text-zinc-100"
                                                                : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900"
                                                        )}
                                                    >
                                                        {size}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        {table.getPageCount() > 1 && (
                                            <div className="flex items-center gap-1 border-l border-zinc-800/60 pl-6">
                                                {/* [2026-05-19] engineer@sistem.id
                                                    CHANGE  : Integrated a high-fidelity uncontrolled numeric page jump input.
                                                    --
                                                    REASON  : Enable immediate navigation across large datasets (e.g., 1,773 users, 89 pages) without tapping the next arrow 80 times.
                                                    --
                                                    IMPACT  : RADIUS User list table navigation user experience.
                                                    --
                                                    REF     : none */}
                                                <div className="flex items-center gap-2 mr-3">
                                                    <span className="text-[10px] font-bold text-zinc-500 tracking-wider">Page</span>
                                                    <input
                                                        key={table.getState().pagination.pageIndex}
                                                        type="number"
                                                        min={1}
                                                        max={table.getPageCount()}
                                                        defaultValue={table.getState().pagination.pageIndex + 1}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') {
                                                                const val = Number((e.target as HTMLInputElement).value);
                                                                if (val >= 1 && val <= table.getPageCount()) {
                                                                    table.setPageIndex(val - 1);
                                                                }
                                                            }
                                                        }}
                                                        onBlur={(e) => {
                                                            const val = Number(e.target.value);
                                                            if (val >= 1 && val <= table.getPageCount()) {
                                                                table.setPageIndex(val - 1);
                                                            }
                                                        }}
                                                        className="w-10 h-6 px-1 bg-zinc-950 border border-zinc-800 rounded text-center text-zinc-100 font-mono text-[10px] focus:outline-none focus:border-zinc-600 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                                    />
                                                    <span className="text-[10px] font-bold text-zinc-600">/ {table.getPageCount()}</span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => table.previousPage()}
                                                    disabled={!table.getCanPreviousPage()}
                                                    className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded cursor-pointer"
                                                >
                                                    <ChevronLeft size={14} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => table.nextPage()}
                                                    disabled={!table.getCanNextPage()}
                                                    className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded cursor-pointer"
                                                >
                                                    <ChevronRight size={14} />
                                                </button>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    )}
                </td>
            )}
        />
    );
}
