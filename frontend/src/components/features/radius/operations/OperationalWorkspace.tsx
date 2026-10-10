import { useId, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { TrendWidget, type TrendWidgetProps } from '@/components/ui/TrendWidget';

export function OperationalKpis({ items }: { items: TrendWidgetProps[] }) {
  return <section className="border-b border-border bg-surface-0"><div className="grid grid-cols-2 gap-2 p-3 md:grid-cols-3 md:p-4 lg:grid-cols-5">{items.map(item => <TrendWidget key={item.title} {...item} />)}</div></section>;
}

export function OperationalPanel({ title, description, children, actions, className = '' }: { title: string; description?: string; children: ReactNode; actions?: ReactNode; className?: string }) {
  return <section data-ui-contract="operational-panel" className={`min-w-0 rounded-none border border-border bg-surface-1 ${className}`}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-0 px-4 py-3"><div className="min-w-0"><h2 className="text-[12px] font-semibold text-foreground">{title}</h2>{description && <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{description}</p>}</div>{actions}</div>{children}
  </section>;
}

export function OperationalEmpty({ title, detail, action }: { title: string; detail?: string; action?: ReactNode }) {
  return <div className="flex min-h-40 flex-col items-center justify-center gap-2 px-5 py-8 text-center"><p className="text-[12px] font-semibold text-foreground-secondary">{title}</p>{detail && <p className="max-w-lg text-[11px] leading-relaxed text-muted-foreground">{detail}</p>}{action}</div>;
}

export function OperationalTabs({ tabs, active, onChange, children }: { tabs: { key: string; label: string }[]; active: string; onChange: (key: string) => void; children: ReactNode }) {
  const id = useId();
  return <><div role="tablist" aria-label="Workspace sections" className="flex min-h-[61px] flex-wrap items-center gap-1 border-y border-border bg-surface-1/70 px-4 py-2.5">{tabs.map((tab, index) => <Button key={tab.key} id={`${id}-tab-${tab.key}`} type="button" role="tab" size="sm" variant={active === tab.key ? 'secondary' : 'ghost'} aria-selected={active === tab.key} aria-controls={`${id}-panel-${tab.key}`} tabIndex={active === tab.key ? 0 : -1} onClick={() => onChange(tab.key)} onKeyDown={event => {
    if (!['ArrowRight','ArrowLeft','Home','End'].includes(event.key)) return;
    event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    onChange(tabs[next].key); document.getElementById(`${id}-tab-${tabs[next].key}`)?.focus();
  }} className={`h-9 max-w-full border px-3 text-[11px] font-semibold ${active === tab.key ? 'border-border-strong bg-surface-highlight text-foreground' : 'border-transparent text-muted-foreground hover:border-border hover:bg-surface-0'}`}>{tab.label}</Button>)}</div>{tabs.map(tab => <section key={tab.key} id={`${id}-panel-${tab.key}`} role="tabpanel" aria-labelledby={`${id}-tab-${tab.key}`} tabIndex={0} hidden={active !== tab.key} className="min-w-0">{active === tab.key ? children : null}</section>)}</>;
}

export function OperationalFacts({ values }: { values: { label: string; value: ReactNode }[] }) {
  return <dl className="grid min-w-0 gap-x-6 gap-y-4 p-4 sm:grid-cols-2">{values.map(item => <div key={item.label} className="min-w-0"><dt className="text-[10px] text-muted-foreground">{item.label}</dt><dd className="mt-1 break-words text-[12px] text-foreground-secondary">{item.value}</dd></div>)}</dl>;
}
