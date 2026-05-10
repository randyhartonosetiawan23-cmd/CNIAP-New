"use client";

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import { IconCircleCheck as CheckCircle, IconPower as Power, IconBoltOff as PowerOff, IconTrash as Trash2, IconX as Close } from '@tabler/icons-react';

interface NasBulkActionsProps {
    selectedCount: number;
    onAction: (action: 'enable' | 'disable' | 'delete') => void;
    onClear: () => void;
    loading?: boolean;
}

export function NasBulkActions({ selectedCount, onAction, onClear, loading = false }: NasBulkActionsProps) {
    return (
        <>
            {selectedCount > 0 && (
                <div className="sticky bottom-0 left-0 right-0 bg-[#0c0c0d] border-t border-zinc-800/80 px-6 py-3 flex items-center justify-between z-50 backdrop-blur-md">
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
                                    {selectedCount === 1 ? 'Node' : 'Nodes'} Identified
                                </span>
                            </div>
                            <span className="text-[9px] font-medium text-zinc-600 tracking-tight leading-none">
                                Pending batch execution in registry
                            </span>
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                        <div className="flex items-center bg-zinc-900/30 border border-zinc-800/50 p-1 rounded-sm">
                            <button 
                                disabled={loading}
                                className="px-3 py-1.5 text-[10px] font-black tracking-tight text-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-400 transition-all flex items-center gap-2 disabled:opacity-30" 
                                onClick={() => onAction('enable')}
                            >
                                <Power size={14} /> Activate
                            </button>
                            <div className="w-px h-4 bg-zinc-800/50" />
                            <button 
                                disabled={loading} 
                                className="px-3 py-1.5 text-[10px] font-black tracking-tight text-amber-500 hover:bg-amber-500/10 hover:text-amber-400 transition-all flex items-center gap-2 disabled:opacity-30" 
                                onClick={() => onAction('disable')}
                            >
                                <PowerOff size={14} /> Suspend
                            </button>
                            <div className="w-px h-4 bg-zinc-800/50" />
                            <button 
                                disabled={loading}
                                className="px-3 py-1.5 text-[10px] font-black tracking-tight text-rose-500 hover:bg-rose-500/10 hover:text-rose-400 transition-all flex items-center gap-2 disabled:opacity-30" 
                                onClick={() => onAction('delete')}
                            >
                                <Trash2 size={14} /> Purge Registry
                            </button>
                        </div>
                        
                        <div className="w-px h-6 bg-zinc-800/60 mx-2" />
                        
                        <button 
                            disabled={loading}
                            className="px-3 py-1.5 text-[10px] font-bold text-zinc-500 hover:text-zinc-200 transition-all flex items-center gap-2" 
                            onClick={onClear}
                        >
                            <Close size={14} /> Abort Action
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}
