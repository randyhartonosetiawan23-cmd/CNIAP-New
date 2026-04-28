"use client";

import React from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import { IconCircleCheck as CheckCircle, IconPower as Power, IconBoltOff as PowerOff, IconTrash as Trash2 } from '@tabler/icons-react';

interface NasBulkActionsProps {
    selectedCount: number;
    onAction: (action: 'enable' | 'disable' | 'delete') => void;
    onClear: () => void;
}

export function NasBulkActions({ selectedCount, onAction, onClear }: NasBulkActionsProps) {
    if (selectedCount === 0) return null;

    return (
        <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            className="rounded-2xl border border-primary/20 bg-primary/5 p-4 backdrop-blur-xl flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between shadow-[0_0_30px_rgba(34,211,238,0.1)] ring-1 ring-primary/20"
        >
            <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center text-primary shadow-glow-sm shadow-primary/20 animate-pulse">
                    <CheckCircle size={18} />
                </div>
                <div>
                    <div className="text-xs font-bold uppercase tracking-[0.15em] text-foreground">
                        {selectedCount} assets selected
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-primary/70">
                        Ready for bulk orchestration
                    </div>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-emerald-400 hover:bg-emerald-400/10 rounded-xl" 
                    onClick={() => onAction('enable')}
                >
                    <Power className="w-3.5 h-3.5 mr-2" /> Enable
                </Button>
                <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-amber-400 hover:bg-amber-400/10 rounded-xl" 
                    onClick={() => onAction('disable')}
                >
                    <PowerOff className="w-3.5 h-3.5 mr-2" /> Disable
                </Button>
                <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-rose-400 hover:bg-rose-400/10 rounded-xl" 
                    onClick={() => onAction('delete')}
                >
                    <Trash2 className="w-3.5 h-3.5 mr-2" /> Decommission
                </Button>
                <div className="w-[1px] h-6 bg-white/10 mx-2" />
                <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-white/40 hover:text-white hover:bg-white/5 rounded-xl" 
                    onClick={onClear}
                >
                    Clear Selection
                </Button>
            </div>
        </motion.div>
    );
}
