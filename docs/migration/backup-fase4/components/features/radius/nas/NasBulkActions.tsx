// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized border radius of modal dialogs, inputs, checkboxes, panels, buttons, and badges from rounded-sm/rounded-t-sm to rounded/rounded-t.
// REASON  : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT  : NAS operational view, forms, detail views, and bulk actions.
// REF     : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE  : Swapped Tabler icons for IBM Carbon icons.
// REASON  : Satisfy user requirements for premium IBM Carbon aesthetics and avoid styling mismatch.
// IMPACT  : NAS operational bulk action footer aesthetics.
// REF     : none

// [2026-05-25] engineer@sistem.id
// CHANGE  : Reworked NAS bulk action bar into a cleaner, lower-noise enterprise control strip.
// REASON  : Make mass actions easier to scan and reduce accidental ambiguity when multiple devices are selected.
// IMPACT  : NAS bulk selection workflow, destructive action clarity, and mobile responsiveness.
// REF     : NAS-ENTERPRISE-BULK-ACTIONS-2026-05-25

// [2026-05-25] Codex
// CHANGE  : Expanded the bulk action bar into a clearer responsive control strip with stronger selection feedback.
// REASON  : Make mass actions easier to understand on first glance and reduce accidental destructive clicks.
// IMPACT  : NasBulkActions visual hierarchy, mobile layout, and action copy.
// REF     : NAS-BULK-ACTIONS-POLISH-2026-05-25

"use client";

import React, { useEffect } from 'react';
import { 
    CheckmarkFilled as CheckCircle, 
    Play as Power, 
    StopFilled as PowerOff, 
    TrashCan as Trash2, 
    Close 
} from '@carbon/icons-react';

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
                <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-zinc-800/70 bg-zinc-950/96 shadow-[0_-12px_32px_rgba(0,0,0,0.45)] backdrop-blur-sm">
                    <div className="flex flex-col gap-3 px-4 py-3 sm:px-6 sm:py-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex items-start gap-3 min-w-0" aria-live="polite">
                            <div className="flex items-center justify-center w-9 h-9 shrink-0 rounded border border-emerald-500/20 bg-emerald-500/5 text-emerald-400">
                                {loading ? (
                                    <div className="w-3.5 h-3.5 border-2 border-emerald-400 border-t-transparent animate-spin" />
                                ) : (
                                    <CheckCircle size={16} className="stroke-[2.5px]" />
                                )}
                            </div>
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono text-[14px] font-black text-zinc-100 tabular-nums tracking-tighter">
                                        {selectedCount.toString().padStart(2, '0')}
                                    </span>
                                    <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-zinc-400">
                                        {selectedCount === 1 ? 'Device selected' : 'Devices selected'}
                                    </span>
                                </div>
                                <p className="mt-1 text-[10px] text-zinc-500 leading-relaxed">
                                    Apply a bulk action to the selected NAS registry items.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:justify-end">
                            <div className="grid grid-cols-1 gap-2 rounded border border-zinc-800/60 bg-zinc-900/40 p-1 sm:grid-cols-3">
                                <button
                                    type="button"
                                    disabled={loading}
                                    className="inline-flex items-center justify-center gap-2 px-3 py-2 text-[10px] font-semibold text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300 disabled:opacity-30 rounded transition-colors"
                                    onClick={() => onAction('enable')}
                                    aria-label="Enable selected devices"
                                >
                                    <Power size={14} />
                                    <span>Enable</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={loading}
                                    className="inline-flex items-center justify-center gap-2 px-3 py-2 text-[10px] font-semibold text-amber-400 hover:bg-amber-500/10 hover:text-amber-300 disabled:opacity-30 rounded transition-colors"
                                    onClick={() => onAction('disable')}
                                    aria-label="Disable selected devices"
                                >
                                    <PowerOff size={14} />
                                    <span>Disable</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={loading}
                                    className="inline-flex items-center justify-center gap-2 px-3 py-2 text-[10px] font-semibold text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-30 rounded transition-colors"
                                    onClick={() => onAction('delete')}
                                    aria-label={`Decommission ${selectedCount} selected devices`}
                                >
                                    <Trash2 size={14} />
                                    <span>Decommission</span>
                                </button>
                            </div>

                            <button
                                type="button"
                                disabled={loading}
                                className="inline-flex items-center justify-center gap-2 rounded border border-zinc-800 bg-zinc-950 px-3 py-2 text-[10px] font-semibold text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-40"
                                onClick={onClear}
                                aria-label="Clear selected devices" title="Clear selection"
                            >
                                <Close size={14} />
                                <span>Clear selection</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
