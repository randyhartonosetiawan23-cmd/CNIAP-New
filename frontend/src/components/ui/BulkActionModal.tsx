"use client";

import React from 'react';
import { Modal, ModalBody, ModalFooter } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Progress } from '@/components/ui/Progress';
import { CheckCircle2, AlertCircle, Loader2, XCircle } from 'lucide-react';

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

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={title} size="md">
            <ModalBody className="space-y-4">
                <p className="text-sm text-muted-foreground">{description}</p>
                
                {isProcessing ? (
                    <div className="space-y-4 py-4">
                        <div className="flex justify-between items-end mb-1">
                            <span className="text-xs font-bold uppercase tracking-wider text-primary">Progress</span>
                            <span className="text-sm font-mono">{progress.done} / {progress.total}</span>
                        </div>
                        <Progress value={percentage} className="h-2" />
                        <div className="flex items-center gap-2 text-xs text-muted-foreground animate-pulse">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Processing batch request...</span>
                        </div>
                    </div>
                ) : (
                    <div className="max-h-[300px] overflow-y-auto border border-border rounded-lg bg-surface/50">
                        <table className="w-full text-sm">
                            <thead className="bg-surface sticky top-0 border-b border-border">
                                <tr>
                                    <th className="text-left p-2 font-medium text-muted-foreground">Target</th>
                                    <th className="text-right p-2 font-medium text-muted-foreground">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {items.map((item) => (
                                    <tr key={item.id} className="hover:bg-[rgba(255,255,255,0.05)] transition-colors">
                                        <td className="p-2 font-medium">{item.label}</td>
                                        <td className="p-2 text-right">
                                            {item.status === 'success' && <CheckCircle2 className="w-4 h-4 text-success inline" />}
                                            {item.status === 'error' && (
                                                <XCircle 
                                                    className="w-4 h-4 text-danger inline cursor-help" 
                                                    onMouseEnter={() => {/* Tooltip logic if needed */}}
                                                />
                                            )}
                                            {item.status === 'processing' && <Loader2 className="w-4 h-4 text-primary animate-spin inline" />}
                                            {item.status === 'pending' && <span className="w-2 h-2 rounded-full bg-slate-500 inline-block mr-1" />}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {errors.length > 0 && !isProcessing && (
                    <div className="p-3 rounded-lg border border-danger/30 bg-danger/5 flex gap-3 items-start">
                        <AlertCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                        <div className="text-xs text-danger">
                            <p className="font-bold">Errors encountered during operation</p>
                            <p>{errors.length} item(s) failed. Check status indicators above for details.</p>
                        </div>
                    </div>
                )}
            </ModalBody>
            <ModalFooter>
                <Button variant="ghost" onClick={onClose} disabled={isProcessing}>
                    {progress.done === progress.total && progress.total > 0 ? "Close" : "Cancel"}
                </Button>
                {progress.done === 0 && !isProcessing && (
                    <Button variant="default" onClick={onConfirm}>
                        Execute for {items.length} items
                    </Button>
                )}
            </ModalFooter>
        </Modal>
    );
}
