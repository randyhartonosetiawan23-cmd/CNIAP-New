'use client';

import { Button } from '@/components/ui/Button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/DropdownMenu';
import { Add, Renew, DocumentExport, DocumentImport, UserMultiple, SettingsAdjust, ChevronDown } from '@/lib/icons/carbon';
import { cn } from '@/lib/utils';
import type { RegistryKind } from './user-registry.utils';

interface UserControlHeaderProps {
  kind?: RegistryKind;
  onAddUser: () => void;
  onBatchImport?: () => void;
  onOpenSettings?: () => void;
  onRefresh: () => void;
  onExport: () => void;
  onExportAll?: () => void;
  canWrite: boolean;
  isApiHealthy: boolean | null;
  lastSyncTime: string;
  isRefreshing?: boolean;
  isExporting?: boolean;
  exportDisabled?: boolean;
  actionsDisabled?: boolean;
  refreshCadence?: '30' | '45' | '60';
  onRefreshCadenceChange?: (cadence: '30' | '45' | '60') => void;
}

export function UserControlHeader({ kind = 'users', onAddUser, onBatchImport, onOpenSettings, onRefresh, onExport, onExportAll,
  canWrite, isApiHealthy, lastSyncTime, isRefreshing = false, isExporting = false, exportDisabled = false, actionsDisabled = false,
  refreshCadence = '30', onRefreshCadenceChange }: UserControlHeaderProps) {
  return <header data-ui-contract="page-header" className="relative z-10 flex min-h-[72px] flex-wrap items-center justify-between gap-3 border border-border bg-surface-1 px-4 py-3 md:px-5">
    <div className="flex min-w-0 items-center gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-none border border-border bg-surface-1"><UserMultiple size={16} className="text-muted-foreground" /></div>
      <div className="min-w-0">
        <h1 className="truncate text-[18px] font-semibold leading-tight tracking-tight text-foreground">{kind === 'guests' ? 'RADIUS Guests' : 'RADIUS Users'}</h1>
        <div className="mt-0.5 hidden items-center gap-2 sm:flex">
          <span className="text-[10px] font-medium leading-none text-muted-foreground">{kind === 'guests' ? 'Guest authentication accounts' : 'Authentication accounts and access policies'}</span>
          <span className="text-[9px] leading-none text-border">|</span>
          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', isApiHealthy === null ? 'bg-amber-500' : isApiHealthy ? 'bg-emerald-500' : 'bg-rose-500')} />
          <span className="text-[10px] font-medium leading-none text-foreground-secondary">{isApiHealthy === null ? 'Awaiting sync' : isApiHealthy ? 'API active' : 'Sync failed'}</span>
          <span className="text-[9px] leading-none text-border">|</span>
          <span className="font-mono text-[10px] leading-none tabular-nums text-muted-foreground">{lastSyncTime}</span>
        </div>
      </div>
    </div>
    <div className="flex max-w-full shrink-0 items-center gap-1.5 overflow-x-auto">
      <Button type="button" variant="outline" size="sm" aria-label="Refresh identity registry" onClick={onRefresh} disabled={isRefreshing}
        className="h-9 w-9 gap-1.5 px-0 text-[11px] focus-visible:ring-2 sm:w-auto sm:px-4"><Renew size={15} className={cn(isRefreshing && 'animate-spin')} /><span className="hidden md:inline">Refresh</span></Button>
      <div className="hidden sm:block"><Select value={refreshCadence} onValueChange={value => onRefreshCadenceChange?.(value as '30' | '45' | '60')}>
        <SelectTrigger aria-label="Registry refresh cadence" className="h-9 w-auto min-w-[60px] gap-1.5 rounded-none border-border bg-surface-1 px-2 text-[11px] font-medium text-muted-foreground"><SelectValue /></SelectTrigger>
        <SelectContent>{(['30', '45', '60'] as const).map(value => <SelectItem key={value} value={value}>{value}s</SelectItem>)}</SelectContent>
      </Select></div>
      <Button type="button" variant="outline" size="sm" aria-label="Export identities" title="Export visible loaded accounts (CSV)" onClick={onExport} disabled={exportDisabled} isLoading={isExporting}
        className="h-9 w-9 gap-1.5 px-0 text-[11px] sm:w-auto sm:px-4"><DocumentExport size={15} /><span className="hidden md:inline">Export</span></Button>
      {onExportAll && <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="outline" size="icon" aria-label="More export formats" disabled={exportDisabled || isExporting} className="h-9 w-7"><ChevronDown size={12} /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={onExport}>Visible loaded accounts · CSV</DropdownMenuItem><DropdownMenuItem onSelect={onExportAll}>Full user registry · XLSX (up to 10,000)</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
      {canWrite && onBatchImport && <Button type="button" variant="outline" size="sm" aria-label="Batch import identities" onClick={onBatchImport} disabled={actionsDisabled} className="h-9 w-9 gap-1.5 px-0 text-[11px] sm:w-auto sm:px-4"><DocumentImport size={15} /><span className="hidden md:inline">Import</span></Button>}
      {onOpenSettings && <Button type="button" variant="outline" size="sm" aria-label="Guest access settings" onClick={onOpenSettings} className="h-9 w-9 gap-1.5 px-0 text-[11px] sm:w-auto sm:px-4"><SettingsAdjust size={15} /><span className="hidden md:inline">Settings</span></Button>}
      {canWrite && <Button type="button" size="sm" onClick={onAddUser} disabled={actionsDisabled} className="h-9 gap-2 whitespace-nowrap px-4 text-[11px]"><Add size={15} />{kind === 'guests' ? 'Add guest' : 'Add user'}</Button>}
    </div>
  </header>;
}
