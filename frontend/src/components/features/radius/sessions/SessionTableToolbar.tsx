import React, { useId, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/Dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Filter, Search, Close } from '@/lib/icons/carbon';

interface SessionTableToolbarProps {
  title: string;
  summary: string;
  search: string;
  searchLabel: string;
  placeholder: string;
  onSearch: (value: string) => void;
  filterCount: number;
  hasFilters: boolean;
  onReset: () => void;
  filterOpen: boolean;
  onFilterOpen: (open: boolean) => void;
  filterDescription: string;
  children: React.ReactNode;
  disabled?: boolean;
  searchDisabled?: boolean;
  actions?: React.ReactNode;
}

// Matches the NAS registry toolbar: named scope, bounded search, filter count, reset.
export function SessionTableToolbar(props: SessionTableToolbarProps) {
  const descriptionId = useId();
  const filterButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  return <>
    <div data-ui-contract="session-table-toolbar" className="flex flex-col gap-3 border-b border-border bg-surface-0 px-4 py-3 lg:flex-row lg:items-center">
      <div className="min-w-40 shrink-0 lg:w-40 lg:max-w-40">
        <h2 className="text-sm font-semibold text-foreground lg:truncate" title={props.title}>{props.title}</h2>
        <p className="mt-0.5 font-mono text-[10px] tabular-nums text-muted-foreground lg:truncate" title={props.summary}>{props.summary}</p>
      </div>
      <div className="group relative w-full min-w-0 lg:max-w-2xl">
        <Search size={13} aria-hidden="true" className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-foreground" />
        <input ref={searchInput} type="search" aria-label={props.searchLabel} placeholder={props.placeholder} value={props.search} disabled={props.disabled || props.searchDisabled}
          onChange={(event) => props.onSearch(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Escape' && props.search && !props.filterOpen) { event.preventDefault(); props.onSearch(''); } }}
          className="h-9 w-full rounded-none border border-border bg-surface-1 pl-7 pr-9 text-[12px] text-foreground transition-colors placeholder:text-muted-foreground focus:border-border-strong focus:bg-surface-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 lg:max-w-2xl [&::-webkit-search-cancel-button]:appearance-none" />
        {!!props.search && !props.disabled && !props.searchDisabled && <button type="button" aria-label={`Clear ${props.searchLabel.toLowerCase()}`} title="Clear search"
          onClick={() => { props.onSearch(''); searchInput.current?.focus(); }} className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Close size={13} /></button>}
      </div>
      <div className="flex shrink-0 items-center gap-2 lg:ml-auto">
        {props.actions}
        <Button ref={filterButton} type="button" size="sm" variant={props.filterOpen ? 'secondary' : 'outline'} disabled={props.disabled}
          className={`relative h-9 shrink-0 gap-1.5 px-3 text-[11px] ${props.filterOpen ? 'text-foreground' : 'text-muted-foreground'}`} title="Advanced filters"
          aria-label={props.filterCount ? `Filter, ${props.filterCount} active` : 'Filter'} aria-expanded={props.filterOpen}
          onClick={() => props.onFilterOpen(!props.filterOpen)}>
          <Filter size={13} /><span>Filter</span>
          {props.filterCount > 0 && <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-none bg-action-primary px-1 text-[8px] font-bold leading-none text-action-primary-foreground">{props.filterCount}</span>}
        </Button>
        {props.hasFilters && <Button type="button" size="sm" variant="outline" className="h-9 px-3 text-[11px] font-semibold text-muted-foreground" onClick={props.onReset}>Reset</Button>}
      </div>
    </div>
    <Dialog open={props.filterOpen} onOpenChange={props.onFilterOpen}>
      <DialogContent aria-describedby={descriptionId} onCloseAutoFocus={(event) => { event.preventDefault(); filterButton.current?.focus(); }}
        className="session-workspace fixed inset-y-0 left-auto right-0 flex h-[100dvh] max-h-[100dvh] w-[min(100vw,320px)] max-w-none translate-x-0 translate-y-0 flex-col rounded-none border-l border-border bg-surface-0 p-0 shadow-panel-soft sm:top-[80px] sm:h-[calc(100dvh-80px)] sm:max-h-[calc(100dvh-80px)] [&>button]:hidden">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2"><Filter size={15} className="text-muted-foreground" /><DialogTitle className="text-[12px] font-semibold tracking-tight text-foreground">Filter {props.title.toLowerCase()}</DialogTitle></div>
            <div id={descriptionId} className="mt-1"><DialogDescription className="text-[10px] leading-relaxed text-muted-foreground">{props.filterDescription}</DialogDescription></div>
          </div>
          <DialogClose aria-label="Close filters" className="flex h-9 w-9 shrink-0 items-center justify-center border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Close size={16} /></DialogClose>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-3 text-[10px] text-muted-foreground">
          <span>{props.filterCount ? `${props.filterCount} filter group${props.filterCount === 1 ? '' : 's'} active` : 'No advanced filters active'}</span>
          {props.hasFilters && <Button type="button" size="sm" variant="ghost" onClick={props.onReset}>Clear all</Button>}
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">{props.children}</div>
        <div className="flex shrink-0 justify-end border-t border-border px-5 py-3"><Button type="button" size="sm" variant="outline" onClick={() => props.onFilterOpen(false)}>Done</Button></div>
      </DialogContent>
    </Dialog>
  </>;
}

export function SessionFilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  return <div className="space-y-2">
    <span className="block text-[11px] font-medium text-muted-foreground">{label}</span>
    <Select value={value} onValueChange={onChange}><SelectTrigger aria-label={label} className="h-9 rounded-none border-border bg-surface-1 text-[11px]"><SelectValue /></SelectTrigger>
      <SelectContent className="z-[70]">{options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
    </Select>
  </div>;
}

export function SessionFilterInput({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <label className="block space-y-2 text-[11px] text-muted-foreground"><span className="block">{label}</span>
    <input type="text" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder}
      className="h-9 w-full rounded-none border border-border bg-surface-1 px-3 text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
  </label>;
}
