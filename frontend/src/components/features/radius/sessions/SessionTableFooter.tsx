import React from 'react';
import type { Table } from '@tanstack/react-table';
import { ChevronLeft, ChevronRight } from '@/lib/icons/carbon';
import { cn } from '@/lib/utils';
import { formatOperationalNumber } from '@/lib/formatters';

export function sessionTableFooter<T>(table: Table<T>, { loaded, total, scope = 'records', onPageChange, onPageSizeChange, sizes = [10, 20, 50, 100], busy = false, allowPageJump = false, summary, hidePagination = false }: {
  loaded: number; total?: number; scope?: string; onPageChange?: (page: number) => void;
  onPageSizeChange?: (size: number) => void; sizes?: number[]; busy?: boolean; allowPageJump?: boolean; summary?: React.ReactNode; hidePagination?: boolean;
}) {
  const page = table.getState().pagination.pageIndex + 1;
  const pages = Math.max(1, table.getPageCount());
  return <td colSpan={table.getVisibleFlatColumns().length} className="border-t border-border bg-surface-1 px-4 py-3">
    <div data-ui-contract="session-table-footer" className="flex flex-wrap items-center justify-between gap-3">
      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{summary ?? <><strong className="text-foreground-secondary">{formatOperationalNumber(loaded)}</strong> loaded {scope}{total != null ? ` · ${formatOperationalNumber(total)} matching` : ''} · Page {page} of {pages}</>}</span>
      {!hidePagination && <div className="flex flex-wrap items-center gap-3 sm:gap-6">
        <div className="flex items-center gap-2"><span className="text-[10px] font-bold tracking-wider text-muted-foreground">Rows per page</span>
          <div className="flex overflow-hidden rounded-none border border-border bg-surface-0">{sizes.map((size) => <button key={size} type="button" disabled={busy} aria-label={`${size} rows per page`} aria-pressed={table.getState().pagination.pageSize === size}
            onClick={() => onPageSizeChange ? onPageSizeChange(size) : table.setPageSize(size)}
            className={cn('h-8 min-w-8 border-r border-border px-2.5 text-[11px] font-semibold tabular-nums transition-colors last:border-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50', table.getState().pagination.pageSize === size ? 'bg-surface-highlight text-foreground' : 'text-muted-foreground hover:bg-surface-1 hover:text-foreground')}>{size}</button>)}</div>
        </div>
        <div className="flex items-center gap-1 border-l border-border pl-3 sm:pl-6">
          {allowPageJump && pages > 1 && <label className="mr-2 flex items-center gap-2 text-[10px] text-muted-foreground">Page
            <input key={`${page}-${pages}`} aria-label="Go to page" type="number" min={1} max={pages} defaultValue={page} disabled={busy}
              onKeyDown={event => { if (event.key === 'Enter') { const value = Number(event.currentTarget.value); if (Number.isInteger(value) && value >= 1 && value <= pages) { if (onPageChange) onPageChange(value); else table.setPageIndex(value - 1); } else event.currentTarget.value = String(page); } }}
              onBlur={event => { const value = Number(event.currentTarget.value); if (Number.isInteger(value) && value >= 1 && value <= pages) { if (onPageChange) onPageChange(value); else table.setPageIndex(value - 1); } else event.currentTarget.value = String(page); }}
              className="h-8 w-14 rounded-none border border-border bg-surface-0 px-2 text-center font-mono text-[11px] text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </label>}
          <button type="button" aria-label="Previous page" disabled={busy || !table.getCanPreviousPage()} onClick={() => onPageChange ? onPageChange(page - 1) : table.previousPage()}
            className="flex h-8 w-8 items-center justify-center rounded-none border border-border text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"><ChevronLeft size={14} /></button>
          <button type="button" aria-label="Next page" disabled={busy || !table.getCanNextPage()} onClick={() => onPageChange ? onPageChange(page + 1) : table.nextPage()}
            className="flex h-8 w-8 items-center justify-center rounded-none border border-border text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"><ChevronRight size={14} /></button>
        </div>
      </div>}
    </div>
  </td>;
}
