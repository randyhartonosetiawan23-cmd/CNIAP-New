'use client';

import { useMemo, useState } from 'react';
import { subHours, subDays, subWeeks, subMonths, subYears, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear } from 'date-fns';
import { apiFetch } from '@/lib/api-client';
import { useOperationalQuery } from '@/hooks/useOperationalQuery';
import { DateRangePicker, type DateRange } from '@/components/ui/DateRangePicker';
import { Button } from '@/components/ui/Button';
import { RegistryQueryStatus } from '@/components/ui/RegistryQueryStatus';
import { OperationalEmpty } from '@/components/features/radius/operations/OperationalWorkspace';
import { OperationalLineChart } from '@/components/features/radius/operations/OperationalLineChart';
import { csvDownload, formatOperationalBytes } from '@/components/features/radius/operations/radius-operations.utils';
import { useAuth } from '@/context/AuthContext';
import type { NetworkUsageTrend } from '@/services/radius-api';

type Granularity = 'hour' | 'day' | 'week' | 'month' | 'year' | 'custom';
export interface TrafficTrendChartProps {
  nasIp?:string; username?:string; groupName?:string; title?:string; height?:number;
  lookbackDays?:7|30|90; granularity?:Granularity; onGranularityChange?:(value:Granularity)=>void;
  customDateRange?:DateRange; showAxes?:boolean; showGrid?:boolean; interactive?:boolean; compact?:boolean; showControls?:boolean;
}

export function TrafficTrendChart({nasIp,username,groupName,title='Recorded traffic',height=280,lookbackDays=30,granularity,onGranularityChange,customDateRange,compact=false,showControls=true}:TrafficTrendChartProps) {
  const {hasPermission}=useAuth();
  const [localGranularity,setLocalGranularity]=useState<Granularity>('day'),[range,setRange]=useState<DateRange|undefined>(customDateRange);
  const selected=granularity??localGranularity;
  const preset=useMemo(()=>{
    const now=new Date();
    if(selected==='hour')return{from:subHours(now,23),to:now};
    if(selected==='week')return{from:startOfWeek(subWeeks(now,11),{weekStartsOn:1}),to:endOfWeek(now,{weekStartsOn:1})};
    if(selected==='month')return{from:startOfMonth(subMonths(now,11)),to:endOfMonth(now)};
    if(selected==='year')return{from:startOfYear(subYears(now,4)),to:endOfYear(now)};
    return{from:startOfDay(subDays(now,lookbackDays-1)),to:endOfDay(now)};
  },[selected,lookbackDays]);
  const custom=range??customDateRange;
  const observation=selected==='custom'&&custom?.from&&custom?.to?{from:custom.from,to:custom.to}:preset;
  const start=observation.from.toISOString(),end=observation.to.toISOString(),validWindow=observation.from<=observation.to;
  const supportedScope=!username&&!groupName;
  const interval=selected==='custom'?'day':selected;
  const query=useOperationalQuery(['traffic-trends',nasIp||'all',interval,start,end],'radius:read',signal=>{
    const params=new URLSearchParams({granularity:interval,limit:'2000',start_date:start,end_date:end});
    if(nasIp)params.set('nas_ip',nasIp);
    return apiFetch<NetworkUsageTrend[]>(`/radius/stats/network/trends?${params}`,{signal});
  },{enabled:supportedScope&&validWindow,interval:60000});
  const samples=(query.data??[]).filter(point=>Number.isFinite(new Date(point.time).getTime())).sort((a,b)=>new Date(a.time).getTime()-new Date(b.time).getTime());
  const change=(value:Granularity)=>{if(granularity===undefined)setLocalGranularity(value);onGranularityChange?.(value);};
  if(!hasPermission('radius:read'))return <OperationalEmpty title="Traffic samples require RADIUS read access" />;
  if(!supportedScope)return <OperationalEmpty title="Scoped traffic timeline unavailable" detail="This endpoint does not provide a verified user or profile filter. Use account accounting history or the profile member view for scoped observations." />;
  return <div className="session-workspace min-w-0 space-y-3 bg-surface-1 text-foreground">
    {showControls&&!compact&&<div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3"><h3 className="text-[12px] font-semibold">{title}</h3><div className="flex flex-wrap gap-2">{(['hour','day','week','month','year','custom']as const).map(value=><Button key={value} type="button" size="sm" variant={selected===value?'secondary':'outline'} aria-pressed={selected===value} onClick={()=>change(value)} className="h-9 text-[11px]">{value==='custom'?'Range':value[0].toUpperCase()+value.slice(1)}</Button>)}<Button type="button" size="sm" variant="outline" disabled={!query.data||query.isError||!samples.length} onClick={()=>csvDownload(['Timestamp','Recorded download bytes','Recorded upload bytes'],samples.map(point=>[point.time,point.download,point.upload]),`traffic-${nasIp||'all-nas'}-${interval}.csv`)} className="h-9 text-[11px]">Export CSV</Button><Button type="button" size="sm" variant="outline" disabled={query.isFetching||!validWindow} onClick={()=>void query.refetch()} className="h-9 text-[11px]">Refresh samples</Button></div></div>}
    {selected==='custom'&&showControls&&!compact&&<DateRangePicker value={custom} onChange={setRange} className="w-full sm:w-auto" />}
    <RegistryQueryStatus name="Traffic samples" failed={query.isError} available={!!query.data} refreshing={query.isFetching} onRetry={()=>void query.refetch()} />
    {!validWindow?<OperationalEmpty title="Choose a valid observation window" detail="The start timestamp must not be after the end timestamp." />:query.isLoading?<OperationalEmpty title="Loading recorded traffic samples…" />:!samples.length?<OperationalEmpty title="No recorded traffic samples" detail="No samples were returned for this NAS and period; missing dates are not filled with invented zero values." />:<><p className="text-[10px] text-muted-foreground">{samples.length} reported {interval} buckets · {nasIp||'All NAS'} · {new Date(start).toLocaleDateString()} – {new Date(end).toLocaleDateString()} · recorded bytes, not instantaneous throughput.</p><OperationalLineChart labels={samples.map(point=>new Date(point.time).toLocaleString())} series={[{name:'Recorded download',values:samples.map(point=>Number.isFinite(point.download)?point.download:null)},{name:'Recorded upload',values:samples.map(point=>Number.isFinite(point.upload)?point.upload:null)}]} height={height} format={formatOperationalBytes} /></>}
  </div>;
}
export default TrafficTrendChart;
