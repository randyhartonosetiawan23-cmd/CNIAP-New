// [2026-05-05] Antigravity
// CHANGE  : Implemented UserTable with IndustrialRegistry and refined aesthetics
// REASON  : Consistency with high-density NOC/SOC registry standards
// IMPACT  : RadiusUsersPage data presentation
// REF     : UI-UX-PROFESSIONALIZATION

import React from 'react';
import { 
    IconEdit as Edit, 
    IconTrash as Trash, 
    IconActivity as Activity,
    IconShieldLock as Shield,
    IconCalendarTime as Calendar,
    IconUserCircle as UserCircle,
    IconBolt as Zap
} from '@tabler/icons-react';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { 
    RegistryHeader 
} from '@/components/ui/IndustrialRegistry';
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
}

export function UserTable({
    data,
    loading,
    onEdit,
    onDelete,
    onDeepInspect,
    selectedUsers,
    onSelectionChange,
    onDisconnect
}: UserTableProps) {

    const isAllSelected = data.length > 0 && selectedUsers.length === data.length;
    
    const toggleAll = () => {
        if (isAllSelected) {
            onSelectionChange([]);
        } else {
            onSelectionChange([...data]);
        }
    };

    const toggleOne = (user: RadiusUser) => {
        const isSelected = selectedUsers.some(u => u.username === user.username);
        if (isSelected) {
            onSelectionChange(selectedUsers.filter(u => u.username !== user.username));
        } else {
            onSelectionChange([...selectedUsers, user]);
        }
    };

    return (
        <div className="flex flex-col border border-zinc-800 bg-zinc-950 shadow-2xl">
            <RegistryHeader 
                title="Identity Registry"
                statusCount={data.filter(u => u.is_active).length}
                totalCount={data.length}
                statusLabel="Identities Online"
                description="Consolidated authentication table for active network identities and assigned service policies."
            />

            <div className="overflow-x-auto overflow-y-hidden">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-zinc-900/50 border-y border-zinc-800">
                            <th className="px-6 py-4 w-[50px]">
                                <div 
                                    onClick={toggleAll}
                                    className={cn(
                                        "w-4 h-4 border border-zinc-700 cursor-pointer flex items-center justify-center transition-all",
                                        isAllSelected ? "bg-zinc-100 border-zinc-100" : "bg-transparent group-hover:border-zinc-500"
                                    )}
                                >
                                    {isAllSelected && <div className="w-2 h-2 bg-zinc-950" />}
                                </div>
                            </th>
                            <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-500 w-[20%]">
                                <div className="flex items-center gap-2">
                                    <UserCircle className="w-3.5 h-3.5" />
                                    Identity Handle
                                </div>
                            </th>
                            <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-500 w-[20%]">
                                Full Name
                            </th>
                            <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-500 w-[15%] text-center">
                                Status
                            </th>
                            <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-500 w-[25%]">
                                <div className="flex items-center gap-2">
                                    <Shield className="w-3.5 h-3.5" />
                                    Assigned Policies
                                </div>
                            </th>
                            <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-500 w-[10%] text-center">
                                Actions
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-900">
                        {loading ? (
                            Array.from({ length: 5 }).map((_, i) => (
                                <tr key={i} className="animate-pulse">
                                    <td className="px-6 py-4"><div className="w-4 h-4 bg-zinc-800" /></td>
                                    {Array.from({ length: 5 }).map((_, j) => (
                                        <td key={j} className="px-6 py-4">
                                            <div className="h-4 bg-zinc-800 w-full" />
                                        </td>
                                    ))}
                                </tr>
                            ))
                        ) : data.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-6 py-12 text-center">
                                    <div className="flex flex-col items-center gap-2 opacity-30">
                                        <Activity className="w-8 h-8 text-zinc-500" />
                                        <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-400">
                                            Registry Empty / Filtered
                                        </span>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            data.map((user) => {
                                const isSelected = selectedUsers.some(u => u.username === user.username);
                                return (
                                    <tr 
                                        key={user.username}
                                        className={cn(
                                            "group transition-all border-l-2",
                                            isSelected ? "bg-zinc-100/[0.04] border-l-zinc-100" : "hover:bg-zinc-100/[0.02] border-l-transparent hover:border-l-zinc-100"
                                        )}
                                    >
                                        <td className="px-6 py-4">
                                            <div 
                                                onClick={() => toggleOne(user)}
                                                className={cn(
                                                    "w-4 h-4 border cursor-pointer flex items-center justify-center transition-all",
                                                    isSelected ? "bg-zinc-100 border-zinc-100" : "bg-transparent border-zinc-800 group-hover:border-zinc-600"
                                                )}
                                            >
                                                {isSelected && <div className="w-2 h-2 bg-zinc-950" />}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-[11px] font-bold text-zinc-100 uppercase tracking-wider group-hover:text-white transition-colors">
                                                {user.username}
                                            </span>
                                            {user.comment && (
                                                <span className="text-[9px] text-zinc-600 font-medium truncate max-w-[200px]">
                                                    {user.comment}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className="text-[11px] font-medium text-zinc-400 tabular-nums uppercase">
                                            {user.full_name || '-'}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-center">
                                        <StatusBadge 
                                            status={user.is_active ? 'operational' : 'suspended'} 
                                            label={user.is_active ? 'Online' : 'Offline'} 
                                            className="mx-auto"
                                        />
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-wrap gap-1.5">
                                            {user.groups.length > 0 ? (
                                                user.groups.map((group) => (
                                                    <div 
                                                        key={group}
                                                        className="px-2 py-0.5 bg-zinc-900 border border-zinc-800 text-[9px] font-bold text-zinc-500 uppercase tracking-widest"
                                                    >
                                                        {group}
                                                    </div>
                                                ))
                                            ) : (
                                                <span className="text-[9px] text-zinc-700 italic font-medium uppercase tracking-widest">
                                                    No Policies
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center justify-center gap-1">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="w-8 h-8 rounded-none hover:bg-blue-950/20 text-zinc-500 hover:text-blue-400 transition-all"
                                                onClick={() => onDisconnect?.(user.username)}
                                                disabled={!user.is_active}
                                                title="Quick Disconnect (CoA)"
                                            >
                                                <Zap className={cn("w-3.5 h-3.5", !user.is_active && "opacity-20")} />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="w-8 h-8 rounded-none hover:bg-zinc-800 text-zinc-500 hover:text-zinc-100 transition-all"
                                                onClick={() => onDeepInspect(user.username)}
                                                title="Deep Performance Intelligence"
                                            >
                                                <Activity className="w-3.5 h-3.5" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="w-8 h-8 rounded-none hover:bg-zinc-800 text-zinc-500 hover:text-zinc-100 transition-all"
                                                onClick={() => onEdit(user)}
                                                title="Modify Configuration"
                                            >
                                                <Edit className="w-3.5 h-3.5" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="w-8 h-8 rounded-none hover:bg-red-950/30 text-zinc-500 hover:text-red-400 transition-all"
                                                onClick={() => onDelete(user)}
                                                title="Revoke Identity"
                                            >
                                                <Trash className="w-3.5 h-3.5" />
                                            </Button>
                                        </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            <div className="px-6 py-3 border-t border-zinc-900 bg-zinc-950/80 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <Calendar className="w-3 h-3 text-zinc-600" />
                        <span className="text-[9px] font-bold text-zinc-600 uppercase tracking-widest italic">
                            Last Registry Sync: {new Date().toLocaleTimeString()}
                        </span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <span className="text-[9px] font-bold text-zinc-600 uppercase tracking-[0.2em] opacity-40">
                        CNIAP-RADIUS-VAULT-2026
                    </span>
                </div>
            </div>
        </div>
    );
}
