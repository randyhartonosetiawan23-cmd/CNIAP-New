// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize bulk-action dialog surfaces, density, and interaction states.
// REASON  : Batch workflows used glassmorphism, oversized controls, heavy depth, and physical hover scaling.
// IMPACT  : Shared bulk-action modal presentation only; progress and item execution behavior remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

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
import { CheckCircle2, AlertCircle, Loader2, XCircle, Zap } from '@/lib/icons';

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
 <DialogContent className="sm:max-w-xl p-0 overflow-hidden border-border bg-surface-1 shadow-none rounded-none">
 <DialogHeader className="p-5 border-b border-border bg-surface-2">
 <div className="flex items-center gap-4">
 <div className="p-2.5 rounded-none bg-primary/10 border border-primary/20">
 <Zap className="w-6 h-6 text-primary" />
 </div>
 <div className="space-y-1">
 <DialogTitle className="text-sm font-semibold tracking-tight text-foreground">{title}</DialogTitle>
 <DialogDescription className="text-xs text-muted-foreground font-medium tracking-tight">{description}</DialogDescription>
 </div>
 </div>
 </DialogHeader>

 <div className="p-5 space-y-5">
 {isProcessing ? (
 <div className="space-y-6 py-4">
 <div className="space-y-3">
 <div className="flex justify-between items-end">
 <span className="text-xs font-semibold tracking-tight text-primary">Batch orchestration progress</span>
 <span className="text-xs font-mono font-bold">{progress.done} / {progress.total}</span>
 </div>
 <div className="relative">
 <Progress value={percentage} className="h-2 rounded-none bg-surface-2" />
 {percentage > 0 && (
 <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
 <span className="text-xs font-semibold text-foreground-secondary">{percentage}%</span>
 </div>
 )}
 </div>
 </div>
 <div className="flex items-center justify-center gap-3 p-4 rounded-none bg-primary/10 border border-primary/20 text-primary animate-pulse">
 <Loader2 className="w-4 h-4 animate-spin" />
 <span className="text-xs font-medium tracking-tight">Synchronizing state across nodes...</span>
 </div>
 </div>
 ) : (
 <div className="max-h-[350px] overflow-y-auto rounded-none border border-border bg-surface-0 custom-scrollbar">
 <table className="w-full text-sm">
 <thead className="bg-surface-1 sticky top-0 z-10 border-b border-border">
 <tr>
 <th className="text-left p-4 text-xs font-semibold tracking-tight text-muted-foreground">Target entity</th>
 <th className="text-right p-4 text-xs font-semibold tracking-tight text-muted-foreground">Orchestration status</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-border/60">
 {items.map((item) => (
 <tr key={item.id} className="group hover:bg-surface-highlight transition-colors">
 <td className="p-4">
 <div className="flex flex-col">
 <span className="text-sm font-semibold text-foreground tracking-tight">{item.label}</span>
 <span className="text-[9px] font-mono text-muted-foreground mt-0.5">{item.id}</span>
 </div>
 </td>
 <td className="p-4 text-right">
 <div className="flex items-center justify-end gap-2">
 {item.status === 'success' && (
 <div className="flex items-center gap-1.5 px-2 py-1 rounded-none bg-success/10 border border-success/20">
 <span className="text-[9px] font-black text-success tracking-tighter">Verified</span>
 <CheckCircle2 className="w-3 h-3 text-success" />
 </div>
 )}
 {item.status === 'error' && (
 <div className="flex items-center gap-1.5 px-2 py-1 rounded-none bg-destructive/10 border border-destructive/20 group-hover:ring-1 ring-destructive/30 transition-colors cursor-help" title={item.error}>
 <span className="text-[9px] font-black text-danger tracking-tighter">Failed</span>
 <XCircle className="w-3 h-3 text-danger" />
 </div>
 )}
 {item.status === 'processing' && (
 <div className="flex items-center gap-1.5 px-2 py-1 rounded-none bg-primary/10 border border-primary/20">
 <Loader2 className="w-3 h-3 text-primary animate-spin" />
 </div>
 )}
 {item.status === 'pending' && (
 <span className="w-2 h-2 rounded-none bg-muted-foreground" />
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
 <div className="p-4 rounded-none border border-destructive/20 bg-destructive/10 flex gap-4 items-start shadow-none">
 <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
 <div className="space-y-1">
 <p className="text-sm font-semibold text-destructive tracking-tight">Anomalies detected</p>
 <p className="text-xs text-muted-foreground leading-relaxed font-medium">
 <span className="text-danger font-bold">{errors.length} target(s)</span> failed to process. Hover over failure indicators for technical details.
 </p>
 </div>
 </div>
 )}
 </div>

 <DialogFooter className="p-5 pt-0 border-t border-border mt-4 bg-surface-2">
 <Button 
 variant="ghost" 
 onClick={onClose} 
 disabled={isProcessing}
 className="h-9 rounded-none text-xs font-medium tracking-tight"
 >
 {isCompleted ? "Dismiss" : "Cancel Orchestration"}
 </Button>
 
 {progress.done === 0 && !isProcessing && (
 <Button 
 variant="default" 
 onClick={onConfirm}
 className="h-9 px-6 rounded-none text-xs font-semibold tracking-tight shadow-none transition-colors hover:bg-primary/90"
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
