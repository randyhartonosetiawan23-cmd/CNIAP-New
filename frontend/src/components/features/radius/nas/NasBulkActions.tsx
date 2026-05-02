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
        <AnimatePresence>
            {selectedCount > 0 && (
                <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="rounded-none border border-zinc-800 bg-zinc-950 p-7 flex flex-col gap-8 xl:flex-row xl:items-center xl:justify-between shadow-2xl relative z-20"
                >
                    <div className="flex items-center gap-6">
                        <div className="w-12 h-12 rounded-none bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-100">
                            {loading ? (
                                <div className="w-5 h-5 border-2 border-zinc-100 border-t-transparent animate-spin" />
                            ) : (
                                <CheckCircle size={20} className="stroke-[2.5px]" />
                            )}
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <div className="text-[11px] font-black uppercase tracking-[0.2em] text-white leading-none">
                                {selectedCount} Assets Selected
                            </div>
                            <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-zinc-500 leading-none">
                                Batch Operations Pending
                            </div>
                        </div>
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-4">
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            disabled={loading}
                            className="h-11 px-6 text-[10px] font-bold uppercase tracking-widest text-emerald-500 hover:bg-emerald-500/10 border border-transparent hover:border-emerald-500/50 rounded-none transition-all disabled:opacity-50" 
                            onClick={() => onAction('enable')}
                        >
                            <Power className="w-4 h-4 mr-3" /> Enable
                        </Button>
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            disabled={loading} 
                            className="h-11 px-6 text-[10px] font-bold uppercase tracking-widest text-amber-500 hover:bg-amber-500/10 border border-transparent hover:border-amber-500/50 rounded-none transition-all" 
                            onClick={() => onAction('disable')}
                        >
                            <PowerOff className="w-4 h-4 mr-3" /> Disable
                        </Button>
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            disabled={loading}
                            className="h-11 px-6 text-[10px] font-bold uppercase tracking-widest text-rose-500 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/50 rounded-none transition-all disabled:opacity-50" 
                            onClick={() => onAction('delete')}
                        >
                            <Trash2 className="w-4 h-4 mr-3" /> Batch Decommission
                        </Button>
                        
                        <div className="w-px h-8 bg-zinc-800 mx-4 hidden xl:block" />
                        
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            disabled={loading}
                            className="h-11 px-6 text-[10px] font-bold uppercase tracking-widest text-zinc-500 hover:text-white hover:bg-zinc-900 border border-transparent hover:border-zinc-700 rounded-none transition-all disabled:opacity-50" 
                            onClick={onClear}
                        >
                            <Close className="w-4 h-4 mr-3" /> Dismiss
                        </Button>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
