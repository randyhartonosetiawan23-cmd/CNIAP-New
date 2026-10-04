// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add one accessible tab bar for NAS dialogs and detail workspaces.
// REASON  : Four visual-only tab implementations had inconsistent styling and no arrow-key navigation.
// IMPACT  : NAS create/edit, import/export, detail, and operational-log tab interaction.
// REF     : NAS-UI-POLISH-2026-09-20

import React from 'react';

import { cn } from '@/lib/utils';

export interface NasTabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  hasError?: boolean;
}

interface NasTabBarProps {
  tabs: NasTabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  label: string;
  className?: string;
  disabled?: boolean;
  idPrefix?: string;
}

export function NasTabBar({ tabs, activeTab, onChange, label, className, disabled = false, idPrefix = '' }: NasTabBarProps) {
  const tabId = (id: string) => idPrefix ? `${idPrefix}-tab-${id}` : `tab-${id}`;
  const panelId = (id: string) => idPrefix ? `${idPrefix}-panel-${id}` : `panel-${id}`;
  const moveFocus = (event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (disabled) return;
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    else return;

    event.preventDefault();
    const nextTab = tabs[nextIndex];
    onChange(nextTab.id);
    event.currentTarget.parentElement
      ?.querySelector<HTMLButtonElement>(`#${tabId(nextTab.id)}`)
      ?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'flex shrink-0 items-end gap-1 overflow-x-auto border-b border-border bg-surface-0 px-3 pt-2 sm:px-5 sm:pt-3',
        className,
      )}
    >
      {tabs.map((tab, index) => {
        const selected = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            id={tabId(tab.id)}
            type="button"
            disabled={disabled}
            role="tab"
            aria-selected={selected}
            aria-controls={panelId(tab.id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => moveFocus(event, index)}
            className={cn(
              'relative -mb-px flex h-9 shrink-0 items-center gap-2 border px-3 text-[11px] font-semibold tracking-tight transition-colors disabled:cursor-wait disabled:opacity-60 focus-visible:z-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-4',
              selected
                ? 'z-20 border-border-strong border-b-surface-1 bg-surface-1 text-foreground'
                : 'border-transparent text-muted-foreground hover:border-border hover:bg-surface-highlight hover:text-foreground',
            )}
          >
            {tab.icon && (
              <span aria-hidden="true" className={selected ? 'text-foreground' : 'text-muted-foreground'}>
                {tab.icon}
              </span>
            )}
            <span>{tab.label}</span>
            {tab.hasError && <span className="h-1.5 w-1.5 rounded-full bg-rose-400" aria-label="Contains validation errors" />}
          </button>
        );
      })}
    </div>
  );
}
