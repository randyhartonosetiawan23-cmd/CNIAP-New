// [2026-05-14] Antigravity
// CHANGE  : Overhauled UserTable with high-density footer and refined typography
// REASON  : User feedback: Fix component inconsistency; Achieve 100% parity with NasTable operational UX
// IMPACT  : RADIUS Users registry presentation
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

import React, { useMemo } from 'react';
import { 
    Zap, 
    Pencil as Edit, 
    Trash2 as Trash, 
    Clock, 
    ExternalLink, 
    ChevronLeft, 
    ChevronRight 
} from 'lucide-react';
import { 
    ActionIcon, 
    StatusIcon
} from '@/components/ui/icons';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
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
            header: 'Identification',
            columns: [
                {
                    header: 'Handle',
                    id: 'username',
                    sortable: true,
                    cell: (user: RadiusUser) => (
                        <div className="flex flex-col gap-0.5 py-1">
                            <span className="text-[11px] font-black text-zinc-100 tracking-tight font-mono">
                                {user.username}
                            </span>
                            {user.comment && (
                                <span className="text-[9px] text-zinc-500 font-bold tracking-tighter truncate max-w-[150px]">
                                    {user.comment}
                                </span>
                            )}
                        </div>
                    )
                },
                {
                    header: 'Name / Entity',
                    id: 'full_name',
                    sortable: true,
                    cell: (user: RadiusUser) => (
                        <span className="text-[10px] font-bold text-zinc-400 tracking-tight">
                            {user.full_name || 'Anonymous Entity'}
                        </span>
                    )
                }
            ]
        },
        {
            header: 'Operational State',
            columns: [
                {
                    header: 'Status',
                    id: 'is_active',
                    sortable: true,
                    width: '120px',
                    cell: (user: RadiusUser) => (
                        <div className="flex items-center gap-3">
                            <StatusIcon 
                                status={user.is_active ? "operational" : "unmanaged"} 
                                pulse={user.is_active} 
                                showLabel 
                                customLabel={user.is_active ? "Authorized" : "Suspended"}
                                className="bg-zinc-900/50 border border-zinc-800/50 px-2 py-0.5 rounded-full"
                            />
                        </div>
                    )
                },
                {
                    header: 'Applied Policies',
                    id: 'groups',
                    sortable: true,
                    cell: (user: RadiusUser) => (
                        <div className="flex flex-wrap gap-1.5 max-w-[200px]">
                            {user.groups && user.groups.length > 0 ? user.groups.map(g => (
                                <Badge 
                                    key={g} 
                                    variant="secondary" 
                                    className="bg-zinc-900 border-zinc-800 text-zinc-500 rounded-none text-[8px] font-bold capitalize tracking-tighter px-2 py-0"
                                >
                                    {g}
                                </Badge>
                            )) : (
                                <span className="text-[9px] text-zinc-700 italic font-bold capitalize tracking-tighter opacity-40">Default Policy</span>
                            )}
                        </div>
                    )
                }
            ]
        },
        {
            header: 'Fleet Telemetry',
            columns: [
                {
                    header: 'Sessions',
                    id: 'active_sessions',
                    sortable: true,
                    width: '60px',
                    cell: (user: RadiusUser) => (
                        <div className="flex items-center justify-center">
                            <span className={cn(
                                "text-[10px] font-black font-mono px-2 py-0.5 rounded-none border border-zinc-800",
                                (user.active_sessions || 0) > 0 ? "text-blue-400 bg-blue-500/5 border-blue-500/20" : "text-zinc-600 bg-zinc-900/50"
                            )}>
                                {(user.active_sessions || 0).toString().padStart(2, '0')}
                            </span>
                        </div>
                    )
                },
                {
                    header: 'Usage (30d)',
                    id: 'total_usage_30d',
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
                }
            ]
        },
        {
            header: 'Registry Meta',
            columns: [
                {
                    header: 'Provisioned',
                    id: 'created_at',
                    sortable: true,
                    width: '140px',
                    cell: (user: RadiusUser) => (
                        <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5 text-zinc-500">
                                <ActionIcon icon={Clock} size={10} className="opacity-40" />
                                <span className="text-[9px] font-bold font-mono tracking-tighter">
                                    {user.created_at ? new Date(user.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : 'Legacy'}
                                </span>
                            </div>
                            {user.created_by && (
                                <span className="text-[7px] text-zinc-700 font-black capitalize tracking-widest ml-4">
                                    {user.created_by}
                                </span>
                            )}
                        </div>
                    )
                }
            ]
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
            emptyTitle="Identity Registry Empty"
            emptyDescription="The identity vault is currently synchronized but contains no active RADIUS users matching this segment."
            hidePagination={hidePagination}
            minRows={10}
            density="compact"
            borderless
            actions={(user: RadiusUser) => (
                <div className="flex items-center justify-end gap-1">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDisconnect?.(user.username)}
                        disabled={!user.is_active}
                        className="h-7 w-7 p-0 rounded-none hover:bg-blue-500/10 hover:text-blue-400 text-zinc-600 transition-all active:scale-90"
                        title="Quick Disconnect (CoA)"
                    >
                        <ActionIcon icon={Zap} size={13} fill="currentColor" className={cn("opacity-70", !user.is_active && "opacity-10")} />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onEdit(user)}
                        className="h-7 w-7 p-0 rounded-none hover:bg-zinc-100 hover:text-zinc-950 text-zinc-600 transition-all active:scale-90"
                        title="Modify Configuration"
                    >
                        <ActionIcon icon={Edit} size={13} />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDeepInspect(user.username)}
                        className="h-7 w-7 p-0 rounded-none hover:bg-emerald-500/10 hover:text-emerald-400 text-zinc-600 transition-all active:scale-90"
                        title="Forensic Analysis"
                    >
                        <ActionIcon icon={ExternalLink} size={13} />
                    </Button>
                    <div className="w-px h-3 bg-zinc-800 mx-1" />
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDelete(user)}
                        className="h-7 w-7 p-0 rounded-none hover:bg-red-500/10 hover:text-red-500 text-zinc-600 transition-all active:scale-90"
                        title="Revoke Identity"
                    >
                        <ActionIcon icon={Trash} size={13} />
                    </Button>
                </div>
            )}
            rowClassName={(user: RadiusUser) => !user.is_active ? 'opacity-60 grayscale-[0.5]' : ''}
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
                                            <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-sm overflow-hidden">
                                                {[10, 20, 50, 100].map((size) => (
                                                    <button
                                                        key={size}
                                                        onClick={() => table.setPageSize(size)}
                                                        className={cn(
                                                            "px-2.5 py-0.5 text-[10px] font-bold transition-all border-r last:border-0 border-zinc-800 tabular-nums",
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
                                                <button
                                                    onClick={() => table.previousPage()}
                                                    disabled={!table.getCanPreviousPage()}
                                                    className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded"
                                                >
                                                    <ActionIcon icon={ChevronLeft} size={14} />
                                                </button>
                                                <button
                                                    onClick={() => table.nextPage()}
                                                    disabled={!table.getCanNextPage()}
                                                    className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded"
                                                >
                                                    <ActionIcon icon={ChevronRight} size={14} />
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
