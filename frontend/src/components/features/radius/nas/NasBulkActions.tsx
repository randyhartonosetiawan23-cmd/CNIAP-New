// [2026-05-15] Antigravity / engineer@sistem.id
// CHANGE  : Migrated NasBulkActions from @tabler/icons-react → @carbon/icons-react
// REASON  : ADR-008 Total Carbon compliance
// IMPACT  : NAS bulk action toolbar icons
// REF     : ADR-008
// NOTE    : Carbon has no 'PowerOff' — using 'Unplug' (semantic: disconnect node from network)

"use client";

import React, { useEffect } from 'react';
import { CheckmarkFilled, Power, Unplug, TrashCan, Close } from '@carbon/icons-react';

interface NasBulkActionsProps {
    selectedCount: number;
    onAction: (action: 'enable' | 'disable' | 'delete') => void;
    onClear: () => void;
    loading?: boolean;
}

export function NasBulkActions({ selectedCount, onAction, onClear, loading = false }: NasBulkActionsProps) {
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
                            <CheckmarkFilled size={16} />
                            )}
                        </div>
                        <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                                <span className="font-mono text-[14px] font-black text-white tabular-nums tracking-tighter">
                                    {selectedCount.toString().padStart(2, '0')}
                                </span>
                                <span className="text-[10px] font-bold text-zinc-400 tracking-wide">
                                    {selectedCount === 1 ? 'NAS Asset' : 'NAS Assets'} selected
                                </span>
                            </div>
                            <span className="text-[9px] font-medium text-zinc-600 tracking-tight leading-none uppercase">
                                Batch Operations Pending
                            </span>
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                        <div className="flex items-center bg-zinc-900/30 border border-zinc-800/50 p-1 rounded-sm" role="toolbar" aria-label="Bulk actions toolbar">
                            <button 
                                disabled={loading}
                                className="px-3 py-1.5 text-[10px] font-black tracking-tight text-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-400 flex items-center gap-2 disabled:opacity-30" 
                                onClick={() => onAction('enable')}
                                aria-label={`Enable ${selectedCount} selected NAS nodes`}
                                aria-busy={loading}
                            >
                                <Power size={14} aria-hidden="true" /> Enable node
                            </button>
                            <div className="w-px h-4 bg-zinc-800/50" aria-hidden="true" />
                            <button 
                                disabled={loading}
                                className="px-3 py-1.5 text-[10px] font-black tracking-tight text-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-400 flex items-center gap-2 disabled:opacity-30" 
                                onClick={() => onAction('enable')}
                                aria-label="Enable selected assets"
                            >
                                <Power size={14} aria-hidden="true" /> Enable Service
                            </button>
                            <div className="w-px h-4 bg-zinc-800/50" aria-hidden="true" />
                            <button 
                                disabled={loading}
                                className="px-3 py-1.5 text-[10px] font-black tracking-tight text-amber-500 hover:bg-amber-500/10 hover:text-amber-400 flex items-center gap-2 disabled:opacity-30" 
                                onClick={() => onAction('disable')}
                                aria-label="Disable selected assets"
                            >
                                <Unplug size={14} aria-hidden="true" /> Disable Service
                            </button>
                            <div className="w-px h-4 bg-zinc-800/50" aria-hidden="true" />
                            <button 
                                disabled={loading}
                                className="px-3 py-1.5 text-[10px] font-black tracking-tight text-rose-500 hover:bg-rose-500/10 hover:text-rose-400 flex items-center gap-2 disabled:opacity-30" 
                                onClick={() => onAction('delete')}
                                aria-label="Decommission selected assets"
                            >
                                <TrashCan size={14} aria-hidden="true" /> Decommission Assets
                            </button>
                        </div>
                        
                        <div className="w-px h-6 bg-zinc-800/60 mx-2" aria-hidden="true" />
                        
                        <button 
                            disabled={loading}
                            className="px-3 py-1.5 text-[10px] font-bold text-zinc-500 hover:text-zinc-200 flex items-center gap-2" 
                            onClick={onClear}
                            aria-label="Clear selection"
                            aria-busy={loading}
                        >
                            <Close size={14} aria-hidden="true" /> Clear selection
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}
