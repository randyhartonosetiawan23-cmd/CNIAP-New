import React from 'react';
import { sessionBytes, sessionDuration, sessionTimestamp } from './session-utils';
import { cn } from '@/lib/utils';

export function SessionStatusBadge({ label, tone = 'neutral', title }: { label: string; tone?: 'neutral' | 'success' | 'warning' | 'danger'; title?: string }) {
  const tones = {
    neutral: 'border-border bg-surface-2 text-foreground-secondary',
    success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
    warning: 'border-amber-500/30 bg-amber-500/10 text-amber-400',
    danger: 'border-rose-500/30 bg-rose-500/10 text-rose-400',
  };
  return <span title={title} className={cn('inline-flex min-h-5 shrink-0 items-center whitespace-nowrap rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold leading-none', tones[tone])}>{label}</span>;
}

export function SessionIdentityCell({ name, address, onInspect }: { name?: string | null; address?: string | null; onInspect?: () => void }) {
  return <div className="min-w-40 space-y-0.5 py-0.5">
    {onInspect ? <button type="button" onClick={onInspect} className="text-left text-[13px] font-bold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{name || 'Identity not recorded'}</button> : <strong className="text-[13px] text-foreground">{name || 'Identity not recorded'}</strong>}
    {address && <p className="max-w-48 truncate font-mono text-[10px] text-muted-foreground" title={address}>{address}</p>}
  </div>;
}

export function SessionGatewayCell({ address, sessionId }: { address?: string | null; sessionId?: string | null }) {
  return <div className="min-w-32 space-y-0.5 py-0.5">
    <span className="font-mono text-[12px] font-bold tabular-nums text-foreground-secondary">{address || 'Not recorded'}</span>
    {sessionId && <p className="max-w-44 truncate font-mono text-[10px] text-muted-foreground" title={sessionId}>{sessionId}</p>}
  </div>;
}

export function SessionTimeCell({ duration, start, stop, history = false }: { duration?: number | null; start?: string | null; stop?: string | null; history?: boolean }) {
  return <div className="min-w-40 space-y-0.5 py-0.5">
    <span className="text-[12px] font-semibold tabular-nums text-foreground-secondary">{sessionDuration(duration)}</span>
    <p className="font-mono text-[10px] text-muted-foreground">{sessionTimestamp(start)}</p>
    {history && <div className="flex flex-wrap items-center gap-1.5"><SessionStatusBadge label={stop ? 'Closed' : 'Open accounting record'} title="Stored accounting state; this is not a live connectivity signal" />{stop && <span className="font-mono text-[10px] text-muted-foreground">{sessionTimestamp(stop)}</span>}</div>}
  </div>;
}

export function SessionTransferCell({ download, upload }: { download?: number | null; upload?: number | null }) {
  return <div className="flex items-center justify-end gap-4 whitespace-nowrap py-0.5 text-[12px] tabular-nums">
    <div className="text-right"><strong className="text-emerald-400">{sessionBytes(download)}</strong><p className="text-[10px] text-muted-foreground">Down</p></div>
    <div className="text-right"><strong className="text-sky-400">{sessionBytes(upload)}</strong><p className="text-[10px] text-muted-foreground">Up</p></div>
  </div>;
}
