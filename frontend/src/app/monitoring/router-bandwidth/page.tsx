'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useWorkspaceLocation } from '@/hooks/useWorkspaceLocation';
import { useOperationalQuery } from '@/hooks/useOperationalQuery';
import { radiusWorkspaceApi as api } from '@/services/radius-workspace-api';
import { RegistryPageHeader } from '@/components/ui/RegistryPageHeader';
import { RegistryQueryStatus } from '@/components/ui/RegistryQueryStatus';
import { Network_2, ConnectionTwoWay, DataBase, Time, ChartLine } from '@/lib/icons/carbon';
import { Button } from '@/components/ui/Button';
import { AdvancedBandwidthChart } from '@/components/features/widgets/charts/AdvancedBandwidthChart';
import { OperationalKpis, OperationalEmpty, OperationalTabs } from '@/components/features/radius/operations/OperationalWorkspace';
import { interfaceUnit } from '@/components/features/radius/operations/bandwidth-series.utils';
import { workspaceSync, csvDownload } from '@/components/features/radius/operations/radius-operations.utils';
import { SessionTableToolbar, SessionFilterSelect } from '@/components/features/radius/sessions/SessionTableToolbar';

export default function RouterBandwidthPage() {
  const { user, loading, hasPermission } = useAuth();
  if (loading) return <p role="status" className="p-5 text-sm text-muted-foreground">Checking monitoring access…</p>;
  if (!hasPermission('monitoring:read')) return <p role="alert" className="p-5 text-sm text-muted-foreground">Monitoring read permission is required to view router bandwidth.</p>;
  return <RouterBandwidth key={user?.id} />;
}

function RouterBandwidth() {
  const { params, update } = useWorkspaceLocation();
  const selectedHost = params.get('host') ?? '', rawPeriod = params.get('period') ?? '24h';
  const period = ['1h','24h','7d','30d','365d'].includes(rawPeriod) ? rawPeriod : '24h';
  const tab = params.get('view') === 'vlan' ? 'vlan' : 'physical', search = params.get('search') ?? '';
  const [filterOpen,setFilterOpen] = useState(false);
  const setSelectedHost = (value:string) => update({ host:value === 'unavailable' ? null : value });
  const setPeriod = (value:string) => update({ period:value === '24h' ? null : value });
  const setTab = (value:string) => update({ view:value === 'vlan' ? 'vlan' : null });
  const setSearch = (value:string) => update({ search:value || null });
  const hosts = useOperationalQuery(['router-bandwidth','hosts'], 'monitoring:read', api.hosts);
  const host = selectedHost || hosts.data?.find(item => item.host === 'mikrotik-core' || item.name === 'mikrotik-core')?.hostid || hosts.data?.[0]?.hostid || '';
  const selected = hosts.data?.find(item => item.hostid === host);
  const report = useOperationalQuery(['router-bandwidth','report',host,period], 'monitoring:read', signal => api.bandwidth(host,period,signal), {enabled:!!host,interval:['1h','24h'].includes(period) ? 300000 : false});
  const items = useOperationalQuery(['router-bandwidth','items',host], 'monitoring:read', signal => api.items(host,signal), {enabled:!!host});
  const sync = workspaceSync([hosts,report]);
  const physical = report.data?.physical ?? [], vlan = report.data?.vlan ?? [];
  const current = tab === 'physical' ? physical : vlan;
  const matching = current.filter(series => series.name.toLowerCase().includes(search.trim().toLowerCase()));
  const sampleCount = current.reduce((sum,series) => sum + series.in.length + series.out.length,0);
  const refresh = () => { void hosts.refetch(); if (host) {void report.refetch();void items.refetch();} };
  const filterCount = Number(period !== '24h') + Number(!!selectedHost);
  const exportLoaded = () => csvDownload(['Host ID','Period','Interface','Direction','Timestamp (ms)','Source value','Source units'], matching.flatMap(series => (['in','out'] as const).flatMap(direction => series[direction].map(point => [host,period,series.name,direction,point.timestamp,point.value,interfaceUnit(series.name,items.data) ?? 'unknown']))),`router-bandwidth-${host}-${period}-${tab}.csv`);
  return <div className="session-workspace min-h-screen min-w-0 overflow-hidden bg-surface-0 text-foreground">
    <RegistryPageHeader title="Router Bandwidth" description="Zabbix interface observations and recorded source units" icon={<Network_2 size={16} />} {...sync} onRefresh={refresh}><Button type="button" size="sm" variant="outline" disabled={!report.data || report.isError || !matching.length} onClick={exportLoaded} className="h-9 text-[11px]">Export loaded samples</Button></RegistryPageHeader>
    <OperationalKpis items={[
      {title:'Loaded hosts',value:hosts.data?.length ?? '—',icon:<Network_2 size={16} />,loading:hosts.isLoading,description:'Zabbix inventory · limit 1,000'},
      {title:'Physical interfaces',value:report.data ? physical.length : '—',icon:<ConnectionTwoWay size={16} />,loading:report.isLoading,description:'Reported physical series'},
      {title:'VLAN / virtual',value:report.data ? vlan.length : '—',icon:<DataBase size={16} />,loading:report.isLoading,description:'Server-classified virtual series'},
      {title:'Recorded points',value:report.data ? sampleCount : '—',icon:<ChartLine size={16} />,loading:report.isLoading,description:`${tab} · directional points`},
      {title:'Observation window',value:period,icon:<Time size={16} />,description:'Selected source period'},
    ]} />
    <SessionTableToolbar title="Interface analytics" summary={`${matching.length} matching · ${current.length} loaded series`} search={search} searchLabel="Search router interfaces" placeholder="Search interface name…" onSearch={setSearch} filterCount={filterCount} hasFilters={!!search || !!filterCount} onReset={() => update({ search:null,host:null,period:null })} filterOpen={filterOpen} onFilterOpen={setFilterOpen} filterDescription="Choose a source host and period. Interface search applies to loaded series in the selected view.">
      <SessionFilterSelect label="Source host" value={host || 'unavailable'} onChange={setSelectedHost} options={hosts.data?.length ? hosts.data.map(item => ({value:item.hostid,label:item.name || item.host})) : [{value:'unavailable',label:'No hosts loaded'}]} />
      <SessionFilterSelect label="Observation window" value={period} onChange={setPeriod} options={[['1h','Last hour'],['24h','Last 24 hours'],['7d','Last 7 days'],['30d','Last 30 days'],['365d','Last year']].map(([value,label]) => ({value,label}))} />
    </SessionTableToolbar>
    <RegistryQueryStatus name="Source hosts" failed={hosts.isError} available={!!hosts.data} refreshing={hosts.isFetching} onRetry={() => void hosts.refetch()} />
    <RegistryQueryStatus name="Bandwidth report" failed={report.isError} available={!!report.data} refreshing={report.isFetching} onRetry={() => void report.refetch()} />
    <RegistryQueryStatus name="Interface units" failed={items.isError} available={!!items.data} refreshing={items.isFetching} onRetry={() => void items.refetch()} />
    <OperationalTabs active={tab} onChange={setTab} tabs={[{key:'physical',label:'Physical interfaces'},{key:'vlan',label:'VLAN / virtual interfaces'}]}>
      <p role="status" className="border-b border-border px-4 py-3 text-[11px] text-muted-foreground">{selected ? `${selected.name || selected.host} · host ${host}` : host ? `Host ${host}` : 'Select a source host'} · {period} · RX/TX describe interface direction, not client download/upload.</p>
      {!host && !hosts.isLoading ? <OperationalEmpty title="No source host available" detail="Load the Zabbix host registry or retry its request to choose a router." /> : report.isLoading || hosts.isLoading ? <OperationalEmpty title="Loading interface analytics…" /> : !report.data ? <OperationalEmpty title="Bandwidth snapshot unavailable" detail="Retry the report request; no successful snapshot is available for this host and period." /> : !matching.length ? <OperationalEmpty title="No matching interface series" detail="Change the interface search, view, host, or observation window." /> : <div className="grid min-w-0 gap-3 p-4 xl:grid-cols-2">{matching.map(series => <AdvancedBandwidthChart key={series.name} series={series} unit={interfaceUnit(series.name,items.data)} />)}</div>}
    </OperationalTabs>
  </div>;
}
