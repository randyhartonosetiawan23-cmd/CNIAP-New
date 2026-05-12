// [2026-05-11] Antigravity
// CHANGE  : Overhauled UserTable to use standardized DataTable with enriched operational data
// REASON  : Standardize identity management UI and improve NOC-grade data density using system common components
// IMPACT  : RADIUS Users registry presentation
// REF     : NOC-OPERATIONAL-REDESIGN

import React, { useMemo } from 'react';
import { 
    IconBolt as Zap,
    IconSearch as Search,
    IconTrash as Trash,
    IconClock as Clock,
    IconActivity as Activity
} from '@tabler/icons-react';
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
                            <span className="text-[11px] font-black text-zinc-100 tracking-tight font-mono capitalize">
                                {user.username}
                            </span>
                            {user.comment && (
                                <span className="text-[9px] text-zinc-500 font-bold capitalize tracking-tighter truncate max-w-[150px]">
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
                        <span className="text-[10px] font-bold text-zinc-400 font-mono capitalize tracking-tight">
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
                            <div className="relative flex items-center justify-center">
                                <div className={cn(
                                    "w-1.5 h-1.5 rounded-full z-10",
                                    user.is_active ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" : "bg-zinc-700"
                                )} />
                                {user.is_active && (
                                    <div className="absolute w-3 h-3 rounded-full bg-emerald-500/20 animate-ping" />
                                )}
                            </div>
                            <Badge 
                                variant="outline" 
                                className={cn(
                                    "text-[9px] capitalize font-black px-1.5 py-0.5 rounded-none border-none tracking-[0.1em]",
                                    user.is_active ? "text-emerald-500 bg-emerald-500/5" : "text-zinc-600 bg-zinc-900"
                                )}
                            >
                                {user.is_active ? "Authorized" : "Suspended"}
                            </Badge>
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
                    header: 'Sess',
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
                        // [2026-05-12] Antigravity
                        // CHANGE  : Replaced placeholder with real 30-day usage from enriched schema
                        // REASON  : Backend now populates total_usage_30d via bulk QuotaService fetch
                        // IMPACT  : UserTable — operational telemetry visibility
                        // REF     : NOC-USER-COMPLETENESS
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
                                <Clock size={10} className="opacity-40" />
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
                        <Zap size={13} fill="currentColor" className={cn("opacity-70", !user.is_active && "opacity-10")} />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onEdit(user)}
                        className="h-7 w-7 p-0 rounded-none hover:bg-zinc-100 hover:text-zinc-950 text-zinc-600 transition-all active:scale-90"
                        title="Modify Configuration"
                    >
                        <Search size={13} strokeWidth={3} />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDeepInspect(user.username)}
                        className="h-7 w-7 p-0 rounded-none hover:bg-emerald-500/10 hover:text-emerald-400 text-zinc-600 transition-all active:scale-90"
                        title="Forensic Analysis"
                    >
                        <Activity size={13} />
                    </Button>
                    <div className="w-px h-3 bg-zinc-800 mx-1" />
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDelete(user)}
                        className="h-7 w-7 p-0 rounded-none hover:bg-red-500/10 hover:text-red-500 text-zinc-600 transition-all active:scale-90"
                        title="Revoke Identity"
                    >
                        <Trash size={13} />
                    </Button>
                </div>
            )}
            rowClassName={(user: RadiusUser) => !user.is_active ? 'opacity-60 grayscale-[0.5]' : ''}
        />
    );
}
