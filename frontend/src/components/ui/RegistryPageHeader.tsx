import type { ReactNode } from 'react';
import { Button } from './Button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './Select';
import { Renew } from '@/lib/icons/carbon';

export function RegistryPageHeader({ title, description, icon, healthy, lastSync, refreshing, onRefresh, cadence, onCadence, children }: {
  title: string; description: string; icon: ReactNode; healthy: boolean | null; lastSync: string;
  refreshing: boolean; onRefresh: () => void; cadence?: '30' | '45' | '60'; onCadence?: (value: '30' | '45' | '60') => void; children?: ReactNode;
}) {
  return <header data-ui-contract="page-header" className="relative z-10 flex min-h-[72px] flex-wrap items-center justify-between gap-3 border border-border bg-surface-1 px-4 py-3 md:px-5">
    <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto sm:flex-1"><div className="flex h-9 w-9 shrink-0 items-center justify-center border border-border text-muted-foreground">{icon}</div>
      <div className="min-w-0"><h1 title={title} className="truncate text-[18px] font-semibold leading-tight tracking-tight text-foreground">{title}</h1>
        <div className="mt-0.5 hidden items-center gap-2 text-[10px] leading-none sm:flex"><span className="text-muted-foreground">{description}</span><span className="text-border">|</span>
          <span className={`h-1.5 w-1.5 rounded-full ${healthy === null ? 'bg-amber-500' : healthy ? 'bg-emerald-500' : 'bg-rose-500'}`} /><span className="text-foreground-secondary">{healthy === null ? 'Awaiting sync' : healthy ? 'API active' : 'Sync failed'}</span><span className="text-border">|</span><span className="font-mono tabular-nums text-muted-foreground">{lastSync}</span>
        </div>
      </div>
    </div>
    <div className="flex max-w-full flex-wrap items-center gap-1.5">
      <Button type="button" size="sm" variant="outline" aria-label={`Refresh ${title.toLowerCase()}`} onClick={onRefresh} disabled={refreshing} className="h-9 w-9 gap-1.5 px-0 text-[11px] focus-visible:ring-2 sm:w-auto sm:px-4"><Renew size={15} className={refreshing ? 'animate-spin' : ''} /><span className="hidden md:inline">Refresh</span></Button>
      {cadence && onCadence && <div className="hidden sm:block"><Select value={cadence} onValueChange={value => onCadence(value as '30' | '45' | '60')}><SelectTrigger aria-label="Workspace refresh cadence" className="h-9 w-16 rounded-none border-border bg-surface-1 px-2 text-[11px] text-muted-foreground"><SelectValue /></SelectTrigger><SelectContent>{['30', '45', '60'].map(value => <SelectItem key={value} value={value}>{value}s</SelectItem>)}</SelectContent></Select></div>}
      {children}
    </div>
  </header>;
}
