'use client';

import { Link } from 'react-router';
import { formatTime } from '@/lib/formatters';
import { TrafficTrendChart } from '@/components/widgets/analytics/TrafficTrendChart';
import { formatOperationalBytes } from '@/components/features/radius/operations/radius-operations.utils';
import { Activity, Network_2, ArrowUpRight } from '@/lib/icons/carbon';
import { cn } from '@/lib/utils';
import type { NasRow } from '../nas-inventory.types';

interface NasIntelligenceTabProps {
  liveNas:NasRow;
  analytics?:{total_sessions?:number;unique_users?:number};
  coaMetrics?:{total?:number;success_rate:number;avg_latency_ms:number};
  canReadCoA?:boolean;
  flowSummary?:{bytes:number;flows:number;latest_seen?:string|null;reason?:string|null;top_destinations:Array<{ip:string;bytes:number}>};
}
const number=(value?:number)=>value==null?'—':value.toLocaleString();

export function NasIntelligenceTab({liveNas,analytics,coaMetrics,canReadCoA=true,flowSummary}:NasIntelligenceTabProps) {
  const hasCoASamples=canReadCoA&&!!coaMetrics&&(coaMetrics.total==null||coaMetrics.total>0);
  const coaEmpty=canReadCoA?'No sample':'Audit access required';
  const peers=flowSummary?.top_destinations??[];
  const coaColor=!hasCoASamples?'text-muted-foreground':coaMetrics!.success_rate>=95?'text-emerald-400':coaMetrics!.success_rate>=80?'text-amber-400':'text-rose-400';
  return <div className="min-w-0 space-y-4 pb-6">
    <div className="grid grid-cols-1 gap-3 border border-border bg-surface-1 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
      <div className="space-y-1"><span className="block text-[10px] font-medium text-muted-foreground">Total auth sessions</span><span className="font-mono text-base font-semibold tabular-nums text-foreground">{number(analytics?.total_sessions)}</span></div>
      <div className="space-y-1"><span className="block text-[10px] font-medium text-muted-foreground">Unique users</span><span className="font-mono text-base font-semibold tabular-nums text-foreground">{number(analytics?.unique_users)}</span></div>
      <div className="space-y-1"><span className="block text-[10px] font-medium text-muted-foreground">Fleet-wide CoA success (24h)</span><span className={cn('font-mono text-base font-bold tabular-nums',coaColor)}>{hasCoASamples?`${coaMetrics!.success_rate.toFixed(1)}%`:coaEmpty}</span></div>
      <div className="space-y-1"><span className="block text-[10px] font-medium text-muted-foreground">Fleet-wide avg CoA latency (24h)</span><span className="font-mono text-base font-bold tabular-nums text-foreground-secondary">{hasCoASamples?`${coaMetrics!.avg_latency_ms.toFixed(0)}ms`:coaEmpty}</span></div>
    </div>
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2"><div className="flex min-w-0 items-center gap-2"><Activity size={14} className="shrink-0 text-sky-400"/><h4 className="text-[12px] font-semibold tracking-tight text-foreground">NetFlow &amp; IPFIX Telemetry Summary</h4></div><Link to={`/radius?nas=${encodeURIComponent(liveNas.nasname)}`} className="flex h-9 items-center gap-1.5 rounded-none border border-border-strong bg-surface-highlight px-3 text-[11px] font-semibold text-foreground-secondary transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span>NAS Traffic Overview</span><ArrowUpRight size={12}/></Link></div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1 border border-border bg-surface-1 p-3.5"><span className="block text-[10px] font-medium text-muted-foreground">Total monitored volume</span><span className="font-mono text-base font-semibold tabular-nums text-foreground">{formatOperationalBytes(flowSummary?.bytes)}</span></div>
        <div className="space-y-1 border border-border bg-surface-1 p-3.5"><span className="block text-[10px] font-medium text-muted-foreground">Flow records</span><span className="font-mono text-base font-semibold tabular-nums text-foreground">{number(flowSummary?.flows)}</span></div>
        <div className="space-y-1 border border-border bg-surface-1 p-3.5"><span className="block text-[10px] font-medium text-muted-foreground">Last telemetry flow</span><span className="mt-1 block truncate font-mono text-[11px] font-semibold text-foreground-secondary">{flowSummary?.latest_seen?formatTime(flowSummary.latest_seen):flowSummary?.reason||'No sample'}</span></div>
      </div>
      <div className="space-y-2 border border-border bg-surface-1 p-3.5"><div className="flex items-center gap-2 border-b border-border pb-2"><Network_2 size={13} className="text-sky-400"/><span className="text-[11px] font-semibold text-foreground-secondary">Top Destination IP Endpoints</span></div><div className="flex flex-wrap gap-2 pt-1">{!peers.length?<span className="text-[10px] font-medium text-muted-foreground">No flow records recorded for this NAS window.</span>:peers.map(peer=><span key={peer.ip} className="rounded-none border border-border bg-surface-1 px-2.5 py-1 font-mono text-[10px] font-semibold text-foreground-secondary">{peer.ip} / {formatOperationalBytes(peer.bytes)}</span>)}</div></div>
    </section>
    <section className="min-w-0 space-y-3"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2"><div className="flex items-center gap-2"><Activity size={14} className="text-sky-400"/><h4 className="text-[12px] font-semibold tracking-tight text-foreground">Recorded Traffic Volume</h4></div><span className="border border-border bg-surface-highlight px-2 py-1 text-[10px] text-muted-foreground">Historical samples</span></div><div className="border border-border bg-surface-1 p-4"><TrafficTrendChart nasIp={liveNas.nasname} showControls height={280}/></div></section>
  </div>;
}
