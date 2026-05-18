// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized bulk actions layout, persistent bottom bar, Carbon icons, border roundings, and sentence-casing with NasBulkActions NOC standards.
// REASON  : User request: complete redesign to achieve NOC-grade parity with NAS workspace
// IMPACT  : RADIUS Users bulk operations footer styling and layout
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React, { useEffect } from 'react';
import { 
    CheckmarkFilled as CheckCircle, 
    Play as Power, 
    StopFilled as PowerOff, 
    TrashCan as Trash2, 
    Close 
} from '@carbon/icons-react';

interface UserBulkActionsProps {
    selectedCount: number;
    onAction: (action: 'enable' | 'disable' | 'delete') => void;
    onClear: () => void;
    loading?: boolean;
}

export function UserBulkActions({ selectedCount, onAction, onClear, loading = false }: UserBulkActionsProps) {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && selectedCount > 0) {
                onClear();
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [selectedCount, onClear]);

    return (
        <>
            {selectedCount > 0 && (
                <div className="fixed bottom-0 left-0 right-0 bg-[#0f0f11] border-t border-zinc-800/50 px-6 py-4 flex items-center justify-between z-50 shadow-[0_-10px_30px_rgba(0,0,0,0.5)]">
                    <div className="flex items-center gap-5">
                        <div className="flex items-center justify-center w-8 h-8 bg-emerald-500/5 border border-emerald-500/20 text-emerald-400">
                            {loading ? (
                                <div className="w-3.5 h-3.5 border-2 border-emerald-400 border-t-transparent animate-spin" />
                            ) : (
                                <CheckCircle size={16} className="stroke-[2.5px]" />
                            )}
                        </div>
                        <div className="flex flex-col -gap-0.5">
                            <div className="flex items-center gap-2">
                                <span className="font-mono text-[14px] font-black text-white tabular-nums tracking-tighter">
                                    {selectedCount.toString().padStart(2, '0')}
                                </span>
                                <span className="text-[10px] font-bold text-zinc-400 tracking-wide">
                                    {selectedCount === 1 ? 'Identity' : 'Identities'} tagged
                                </span>
                            </div>
                            <span className="text-[9px] font-medium text-zinc-600 tracking-tight leading-none">
                                Pending orchestration execution
                            </span>
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                        <div className="flex items-center bg-zinc-900/30 border border-zinc-800/50 p-1 rounded">
                            <button 
                                disabled={loading}
                                className="px-3 py-1.5 text-[10px] font-black tracking-tight text-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-400 flex items-center gap-2 disabled:opacity-30 rounded cursor-pointer transition-colors" 
                                onClick={() => onAction('enable')}
                            >
                                <Power size={14} /> Enable identity
                            </button>
                            <div className="w-px h-4 bg-zinc-800/50" />
                            <button 
                                disabled={loading} 
                                className="px-3 py-1.5 text-[10px] font-black tracking-tight text-amber-500 hover:bg-amber-500/10 hover:text-amber-400 flex items-center gap-2 disabled:opacity-30 rounded cursor-pointer transition-colors" 
                                onClick={() => onAction('disable')}
                            >
                                <PowerOff size={14} /> Disable identity
                            </button>
                            <div className="w-px h-4 bg-zinc-800/50" />
                            <button 
                                disabled={loading}
                                className="px-3 py-1.5 text-[10px] font-black tracking-tight text-rose-500 hover:bg-rose-500/10 hover:text-rose-400 flex items-center gap-2 disabled:opacity-30 rounded cursor-pointer transition-colors" 
                                onClick={() => onAction('delete')}
                            >
                                <Trash2 size={14} /> Purge {selectedCount} identity{selectedCount !== 1 ? 'ies' : ''}
                            </button>
                        </div>
                        
                        <div className="w-px h-6 bg-zinc-800/60 mx-2" />
                        
                        <button 
                            disabled={loading}
                            className="px-3 py-1.5 text-[10px] font-bold text-zinc-500 hover:text-zinc-200 flex items-center gap-2 rounded cursor-pointer transition-colors" 
                            onClick={onClear}
                        >
                            <Close size={14} /> Clear selection
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}
