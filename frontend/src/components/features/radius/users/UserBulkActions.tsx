'use client';

import { Button } from '@/components/ui/Button';
import { useEffect } from 'react';

export function UserBulkActions({ selectedCount, onAction, onClear, loading = false }: {
  selectedCount: number; onAction: (action: 'enable' | 'disable' | 'delete') => void; onClear: () => void; loading?: boolean;
}) {
  useEffect(() => {
    const clearOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading && selectedCount && !document.querySelector('[role="dialog"]')) onClear();
    };
    document.addEventListener('keydown', clearOnEscape);
    return () => document.removeEventListener('keydown', clearOnEscape);
  }, [loading, selectedCount, onClear]);
  if (!selectedCount) return null;
  return <div role="region" aria-label="Selected account actions" className="fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-1 px-4 py-3 shadow-panel-soft sm:px-6 sm:py-4">
    <span role="status" className="text-[11px] font-medium text-foreground-secondary">{selectedCount} account{selectedCount === 1 ? '' : 's'} selected</span>
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="outline" disabled={loading} onClick={() => onAction('enable')}>Enable</Button>
      <Button type="button" size="sm" variant="outline" disabled={loading} onClick={() => onAction('disable')}>Disable</Button>
      <Button type="button" size="sm" variant="outline" disabled={loading} onClick={() => onAction('delete')} className="text-destructive">Delete selected</Button>
      <Button type="button" size="sm" variant="ghost" disabled={loading} onClick={onClear}>Clear selection</Button>
    </div>
  </div>;
}
