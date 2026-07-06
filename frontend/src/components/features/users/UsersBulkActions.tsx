// [2026-07-05] OpenCode
// CHANGE : Created UsersBulkActions matching NAS bulk actions pattern.
// REASON : Align user management bulk operations with enterprise NOC layout reference.
// IMPACT : Users page bulk selection actions.
// REF : USERS-NOC-ALIGN-2026-07-05

"use client";

import React, { useEffect } from 'react';
import { cn } from '@/lib/utils';
import { CheckmarkFilled as CheckCircle, Play as Enable, StopFilled as Disable, TrashCan as Trash2, Close } from '@carbon/icons-react';

interface UsersBulkActionsProps {
 selectedCount: number;
 onAction: (action: 'activate' | 'deactivate' | 'delete') => void;
 onClear: () => void;
 loading?: boolean;
}

export function UsersBulkActions({ selectedCount, onAction, onClear, loading = false }: UsersBulkActionsProps) {
 useEffect(() => {
 const handleKeyDown = (e: KeyboardEvent) => {
 if (e.key === 'Escape' && selectedCount > 0) {
 onClear();
 }
 };
 document.addEventListener('keydown', handleKeyDown);
 return () => document.removeEventListener('keydown', handleKeyDown);
 }, [selectedCount, onClear]);

 if (selectedCount === 0) return null;

 return (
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
 <span className="text-[10px] font-bold tracking-[0.08em] text-zinc-400">
 {selectedCount === 1 ? 'User selected' : 'Users selected'}
 </span>
 </div>
 <p className="mt-1 text-[10px] text-zinc-500 leading-relaxed">
 Apply a bulk action to the selected user accounts.
 </p>
 </div>
 </div>

 <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:justify-end">
 <div className="grid grid-cols-1 gap-2 rounded border border-zinc-800/60 bg-zinc-900/40 p-1 sm:grid-cols-3">
 <button
 type="button"
 disabled={loading}
 className="inline-flex items-center justify-center gap-2 px-3 py-2 text-[10px] font-semibold text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300 disabled:opacity-30 rounded transition-colors"
 onClick={() => onAction('activate')}
 aria-label="Activate selected users"
 >
 <Enable size={14} />
 <span>Activate</span>
 </button>
 <button
 type="button"
 disabled={loading}
 className="inline-flex items-center justify-center gap-2 px-3 py-2 text-[10px] font-semibold text-amber-400 hover:bg-amber-500/10 hover:text-amber-300 disabled:opacity-30 rounded transition-colors"
 onClick={() => onAction('deactivate')}
 aria-label="Deactivate selected users"
 >
 <Disable size={14} />
 <span>Deactivate</span>
 </button>
 <button
 type="button"
 disabled={loading}
 className="inline-flex items-center justify-center gap-2 px-3 py-2 text-[10px] font-semibold text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-30 rounded transition-colors"
 onClick={() => onAction('delete')}
 aria-label={`Delete ${selectedCount} selected users`}
 >
 <Trash2 size={14} />
 <span>Delete</span>
 </button>
 </div>

 <button
 type="button"
 disabled={loading}
 className="inline-flex items-center justify-center gap-2 rounded border border-zinc-800 bg-zinc-950 px-3 py-2 text-[10px] font-semibold text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-40"
 onClick={onClear}
 aria-label="Clear selected users"
 >
 <Close size={14} />
 <span>Clear selection</span>
 </button>
 </div>
 </div>
 </div>
 );
}
