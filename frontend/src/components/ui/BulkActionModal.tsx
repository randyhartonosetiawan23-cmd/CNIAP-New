"use client";

import React from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/Dialog";
import { Button } from '@/components/ui/Button';
import { Progress } from '@/components/ui/Progress';
import { CheckCircle2, AlertCircle, Loader2, XCircle, Zap } from 'lucide-react';

export interface BulkActionItem {
    id: string;
    label: string;
    status: 'pending' | 'processing' | 'success' | 'error';
    error?: string;
}

interface BulkActionModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    description: string;
    items: BulkActionItem[];
    onConfirm: () => Promise<void>;
    isProcessing: boolean;
    progress: { done: number; total: number };
}

export function BulkActionModal({
    isOpen,
    onClose,
    title,
    description,
    items,
    onConfirm,
    isProcessing,
    progress
}: BulkActionModalProps) {
    const percentage = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
    const errors = items.filter(i => i.status === 'error');
    const isCompleted = progress.done === progress.total && progress.total > 0;

    const handleOpenChange = (open: boolean) => {
        if (!open && !isProcessing) {
            onClose();
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogContent className="sm:max-w-xl p-0 overflow-hidden border-white/5 bg-surface-subtle/95 backdrop-blur-2xl shadow-2xl">
                <DialogHeader className="p-6 border-b border-white/5 bg-surface-subtle/50">
                    <div className="flex items-center gap-4">
                        <div className="p-3 rounded-2xl bg-primary/10 ring-1 ring-primary/20">
                            <Zap className="w-6 h-6 text-primary" />
                        </div>
                        <div className="space-y-1">
                            <DialogTitle className="text-xl font-black tracking-tight text-white uppercase">{title}</DialogTitle>
                            <DialogDescription className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">{description}</DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <div className="p-6 space-y-6">
                    {isProcessing ? (
                        <div className="space-y-6 py-4">
                            <div className="space-y-3">
                                <div className="flex justify-between items-end">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-primary">Batch Orchestration Progress</span>
                                    <span className="text-xs font-mono font-bold">{progress.done} / {progress.total}</span>
                                </div>
                                <div className="relative">
                                    <Progress value={percentage} className="h-3 rounded-full bg-white/5" />
                                    {percentage > 0 && (
                                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                            <span className="text-[8px] font-black text-white/50">{percentage}%</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center justify-center gap-3 p-4 rounded-xl bg-primary/5 border border-primary/10 text-primary animate-pulse">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span className="text-xs font-bold uppercase tracking-wider">Synchronizing state across nodes...</span>
                            </div>
                        </div>
                    ) : (
                        <div className="max-h-[350px] overflow-y-auto rounded-2xl border border-white/5 bg-black/20 custom-scrollbar">
                            <table className="w-full text-sm">
                                <thead className="bg-surface-subtle/50 sticky top-0 z-10 backdrop-blur-md border-b border-white/5">
                                    <tr>
                                        <th className="text-left p-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Target Entity</th>
                                        <th className="text-right p-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Orchestration Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {items.map((item) => (
                                        <tr key={item.id} className="group hover:bg-white/[0.02] transition-all">
                                            <td className="p-4">
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-black text-white/90 tracking-tight">{item.label}</span>
                                                    <span className="text-[9px] font-mono text-muted-foreground mt-0.5">{item.id}</span>
                                                </div>
                                            </td>
                                            <td className="p-4 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    {item.status === 'success' && (
                                                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-success/10 border border-success/20">
                                                            <span className="text-[9px] font-black text-success uppercase tracking-tighter">Verified</span>
                                                            <CheckCircle2 className="w-3 h-3 text-success" />
                                                        </div>
                                                    )}
                                                    {item.status === 'error' && (
                                                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-danger/10 border border-danger/20 group-hover:ring-1 ring-danger/30 transition-all cursor-help" title={item.error}>
                                                            <span className="text-[9px] font-black text-danger uppercase tracking-tighter">Failed</span>
                                                            <XCircle className="w-3 h-3 text-danger" />
                                                        </div>
                                                    )}
                                                    {item.status === 'processing' && (
                                                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-primary/10 border border-primary/20">
                                                            <Loader2 className="w-3 h-3 text-primary animate-spin" />
                                                        </div>
                                                    )}
                                                    {item.status === 'pending' && (
                                                        <span className="w-2 h-2 rounded-full bg-slate-700" />
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {errors.length > 0 && !isProcessing && (
                        <div className="p-4 rounded-xl border border-danger/20 bg-danger/5 flex gap-4 items-start shadow-lg shadow-danger/5">
                            <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <p className="text-sm font-black text-danger uppercase tracking-tight">Anomalies Detected</p>
                                <p className="text-xs text-muted-foreground leading-relaxed font-medium">
                                    <span className="text-danger font-bold">{errors.length} target(s)</span> failed to process. Hover over failure indicators for technical details.
                                </p>
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="p-6 pt-0 border-t border-white/5 mt-4 bg-white/[0.01]">
                    <Button 
                        variant="ghost" 
                        onClick={onClose} 
                        disabled={isProcessing}
                        className="h-11 rounded-xl text-xs font-black uppercase tracking-widest"
                    >
                        {isCompleted ? "Dismiss" : "Cancel Orchestration"}
                    </Button>
                    
                    {progress.done === 0 && !isProcessing && (
                        <Button 
                            variant="default" 
                            onClick={onConfirm}
                            className="h-11 px-8 rounded-xl text-xs font-black uppercase tracking-widest shadow-xl shadow-primary/20 hover:scale-105 active:scale-95 transition-all"
                        >
                            <Zap className="w-4 h-4 mr-2 fill-current" />
                            Execute for {items.length} Entities
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
