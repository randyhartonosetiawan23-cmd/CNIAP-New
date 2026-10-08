import React from 'react';
import { cn } from '@/lib/utils';
import type { NasTabItem } from '../nas/NasTabBar';

// This occupies the NAS inventory-view row, after search/filter and before data.
export function SessionViewNavigation({ tabs, activeTab, onChange, disabled = false }: {
  tabs: NasTabItem[]; activeTab: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  const move = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (disabled) return;
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    onChange(tabs[next].id);
  };
  return <div className="border-t border-border"><div data-ui-contract="session-view-strip" className="flex min-w-0 flex-wrap items-center gap-3 border-y border-border bg-surface-1/70 px-4 py-2.5">
    <span className="shrink-0 text-xs font-semibold text-foreground-secondary">Session view</span>
    <div role="tablist" aria-label="Session views" className="flex min-w-0 items-center gap-0.5 overflow-x-auto border border-border bg-surface-0 p-0.5">
      {tabs.map((tab, index) => <button key={tab.id} type="button" id={`session-tab-${tab.id}`} role="tab" disabled={disabled}
        aria-selected={activeTab === tab.id} aria-controls={`session-panel-${tab.id}`} tabIndex={activeTab === tab.id ? 0 : -1}
        onClick={() => onChange(tab.id)} onKeyDown={(event) => move(event, index)}
        className={cn('flex h-8 shrink-0 items-center gap-1.5 border border-transparent px-3 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-wait disabled:opacity-60', activeTab === tab.id ? 'border-primary/40 bg-primary/10 text-foreground' : 'text-muted-foreground hover:bg-surface-highlight hover:text-foreground')}>
        {tab.icon && <span aria-hidden="true">{tab.icon}</span>}<span>{tab.label}</span>
      </button>)}
    </div>
  </div></div>;
}

export function SessionWorkspacePanel({ id, labelId, children }: { id?: string; labelId?: string; children: React.ReactNode }) {
  return <div data-ui-contract={id ? 'session-workspace' : undefined} id={id} role={id ? 'tabpanel' : undefined} aria-labelledby={labelId} tabIndex={id ? 0 : undefined}
    className={cn('flex min-w-0 flex-1 flex-col bg-surface-0 focus-visible:outline-none', id && 'pt-2')}>{children}</div>;
}
