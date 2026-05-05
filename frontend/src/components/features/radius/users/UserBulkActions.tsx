// [2026-05-05] Antigravity
// CHANGE  : Created UserBulkActions component for collective identity management
// REASON  : Professional consistency with NAS registry operational patterns
// IMPACT  : RadiusUsersPage bulk operations
// REF     : UI-UX-PROFESSIONALIZATION

import React from 'react';
import { 
    IconTrash as Trash, 
    IconCircleX as CircleX,
    IconCircleCheck as CircleCheck,
    IconX as X,
    IconAlertTriangle as AlertTriangle
} from '@tabler/icons-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

interface UserBulkActionsProps {
    selectedCount: number;
    onAction: (action: 'enable' | 'disable' | 'delete') => void;
    onClear: () => void;
    loading: boolean;
}

export function UserBulkActions({
    selectedCount,
    onAction,
    onClear,
    loading
}: UserBulkActionsProps) {
    if (selectedCount === 0) return null;

    return (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-5 duration-300">
            <div className="bg-zinc-950 border border-zinc-100/20 shadow-[0_0_50px_rgba(0,0,0,0.8),0_0_20px_rgba(255,255,255,0.05)] flex items-center gap-6 px-6 py-4 backdrop-blur-xl">
                <div className="flex items-center gap-4 border-r border-zinc-800 pr-6">
                    <div className="flex items-center justify-center w-8 h-8 bg-zinc-100 text-zinc-950 font-black text-[12px] tabular-nums">
                        {selectedCount}
                    </div>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-100">
                            Identities Selected
                        </span>
                        <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest leading-none mt-0.5">
                            Collective Registry Action
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={loading}
                        onClick={() => onAction('enable')}
                        className="h-9 px-4 rounded-none font-bold uppercase tracking-widest text-[10px] text-emerald-400 hover:text-emerald-300 hover:bg-emerald-400/10 transition-all"
                    >
                        <CircleCheck className="w-4 h-4 mr-2" />
                        Operational Restore
                    </Button>

                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={loading}
                        onClick={() => onAction('disable')}
                        className="h-9 px-4 rounded-none font-bold uppercase tracking-widest text-[10px] text-amber-400 hover:text-amber-300 hover:bg-amber-400/10 transition-all"
                    >
                        <CircleX className="w-4 h-4 mr-2" />
                        Operational Suspend
                    </Button>

                    <div className="h-4 w-px bg-zinc-800 mx-2" />

                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={loading}
                        onClick={() => onAction('delete')}
                        className="h-9 px-4 rounded-none font-bold uppercase tracking-widest text-[10px] text-red-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
                    >
                        <Trash className="w-4 h-4 mr-2" />
                        Revoke Matrix
                    </Button>
                </div>

                <div className="flex items-center gap-2 border-l border-zinc-800 pl-6 ml-2">
                    <button
                        onClick={onClear}
                        className="p-2 text-zinc-600 hover:text-zinc-100 transition-colors"
                        title="Deselect All"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            </div>
            
            <div className="flex justify-center mt-2">
                <div className="flex items-center gap-2 px-3 py-1 bg-amber-500/10 border border-amber-500/20">
                    <AlertTriangle className="w-3 h-3 text-amber-500" />
                    <span className="text-[8px] font-bold text-amber-500 uppercase tracking-[0.2em]">
                        Caution: Actions affect entire selection
                    </span>
                </div>
            </div>
        </div>
    );
}
