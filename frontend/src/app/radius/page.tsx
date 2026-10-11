'use client';

import { useRef, useState } from 'react';
import { useRouter } from '@/lib/next-compat';
import { useWorkspaceLocation } from '@/hooks/useWorkspaceLocation';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useOperationalAction, useOperationalQuery } from '@/hooks/useOperationalQuery';
import { radiusWorkspaceApi as api } from '@/services/radius-workspace-api';
import { enforceQuotas, reconcileStaleSessions, exportNasXlsx } from '@/services/radius-api';
import { RegistryPageHeader } from '@/components/ui/RegistryPageHeader';
import { RegistryQueryStatus } from '@/components/ui/RegistryQueryStatus';
import { RegistryEditorDialog } from '@/components/ui/RegistryEditorDialog';
import { OperationalTable as DataTable, type Column } from '@/components/features/radius/operations/OperationalTable';
import { Button } from '@/components/ui/Button';
import { UserMultiple, ConnectionTwoWay, DataBase, Warning, Network_2 } from '@/lib/icons/carbon';
import { OperationalKpis, OperationalPanel, OperationalEmpty, OperationalFacts } from '@/components/features/radius/operations/OperationalWorkspace';
import { OperationalUsageChart } from '@/components/features/radius/operations/OperationalUsageChart';
import { workspaceSync, formatOperationalBytes as bytes, formatOperationalDate as date, csvDownload } from '@/components/features/radius/operations/radius-operations.utils';
import { SessionTableToolbar, SessionFilterSelect } from '@/components/features/radius/sessions/SessionTableToolbar';
import { SessionStatusBadge } from '@/components/features/radius/sessions/SessionTableCells';
import { sessionTableFooter } from '@/components/features/radius/sessions/SessionTableFooter';
import type { NasHealthResult } from '@/types';
import type { FailedLogin } from '@/services/radius-api';

type HealthRow = NasHealthResult & { id:number };
type FailureRow = FailedLogin & { id:string };

export default function RadiusDashboardPage() {
  const { user, loading, hasPermission } = useAuth();
  if (loading) return <p role="status" className="p-5 text-sm text-muted-foreground">Checking dashboard access…</p>;
  if (!hasPermission('radius:read')) return <p role="alert" className="p-5 text-sm text-muted-foreground">RADIUS read permission is required to view this dashboard.</p>;
  return <RadiusOverview key={user?.id} canWrite={hasPermission('radius:write')} />;
}

function RadiusOverview({ canWrite }: { canWrite: boolean }) {
  const { hasPermission } = useAuth(); const canAudit = hasPermission('audit:read');
  const router = useRouter(), { params, update } = useWorkspaceLocation(), { showSuccess, showError } = useToast();
  const [search, setSearch] = useState(''), [status, setStatus] = useState('all'), [filterOpen, setFilterOpen] = useState(false);
  const nas = params.get('nas') ?? '', requestedDays = Number(params.get('days') ?? 30), days = [1,7,30,90].includes(requestedDays) ? requestedDays : 30;
  const setNas = (value:string) => update({ nas:value || null });
  const setDays = (value:number) => update({ days:value === 30 ? null : String(value) });
  const [action, setAction] = useState<'quota' | 'reconcile' | null>(null), [actionError, setActionError] = useState(''), [exporting, setExporting] = useState(false);
  const actionLock = useRef(false), exportLock = useRef(false);
  const mutation = useOperationalAction('radius:write', ['radius-overview']);
  const stats = useOperationalQuery(['radius-overview','stats'], 'radius:read', api.stats, { interval: mutation.isPending ? false : 30000 });
  const health = useOperationalQuery(['radius-overview','health'], 'radius:read', api.nasHealth, { interval: mutation.isPending ? false : 60000 });
  const sla = useOperationalQuery(['radius-overview','sla'], 'radius:read', api.sla);
  const failed = useOperationalQuery(['radius-overview','failed-logins'], 'radius:read', api.failedLogins);
  const coa = useOperationalQuery(['radius-overview','coa'], 'audit:read', api.coa);
  const distribution = useOperationalQuery(['radius-overview','distribution'], 'radius:read', api.distribution);
  const trends = useOperationalQuery(['radius-overview','trends',nas,String(days)], 'radius:read', signal => api.trends(nas, days, signal));
  const sync = workspaceSync([stats, health, sla, failed, ...(canAudit ? [coa] : [])]);
  const refresh = () => { if (mutation.isPending) return; for (const query of [stats,health,sla,failed,distribution,trends,...(canAudit ? [coa] : [])]) void query.refetch(); };
  const rows:HealthRow[] = (health.data?.results ?? []).filter(item => (!search.trim() || [item.nasname,item.shortname].some(value => value?.toLowerCase().includes(search.trim().toLowerCase()))) && (status === 'all' || item.status === status)).map(item => ({...item,id:item.nas_id}));
  const filterCount = Number(status !== 'all') + Number(days !== 30) + Number(!!nas);
  const columns: Column<HealthRow>[] = [
    { header:'NAS',accessorKey:'shortname',sortable:true,cell:item => <div className="min-w-0"><Button type="button" size="sm" variant="ghost" onClick={() => router.push(`/radius/nas?detail=${item.nas_id}`)} className="h-auto max-w-full truncate px-0 py-1 text-[12px] font-semibold">{item.shortname || item.nasname}</Button><p className="font-mono text-[10px] text-muted-foreground">{item.nasname}</p></div> },
    { header:'Reported state',accessorKey:'status',size:160,cell:item => <SessionStatusBadge label={item.status} tone={item.status === 'online' ? 'success' : item.status === 'offline' ? 'danger' : 'neutral'} /> },
    { header:'Latency',accessorKey:'latency_ms',align:'right',size:140,cell:item => <span className="font-mono text-[11px]">{item.latency_ms == null ? '—' : `${item.latency_ms.toLocaleString(undefined,{ maximumFractionDigits:3 })} ms`}</span> },
    { header:'Availability',accessorKey:'availability_pct',align:'right',size:160,cell:item => <span className="font-mono text-[11px]">{item.availability_pct == null ? '—' : `${item.availability_pct.toFixed(3)}%`}</span> },
    { header:'Last check',accessorKey:'last_check',size:210,cell:item => <span className="text-[11px] text-muted-foreground">{date(item.last_check)}</span> },
  ];
  const runAction = async () => {
    if (!action || mutation.isPending || !canWrite || actionLock.current) return;
    actionLock.current = true;
    setActionError('');
    try { const result = await mutation.mutateAsync(() => action === 'quota' ? enforceQuotas() : reconcileStaleSessions(60)) as Record<string, unknown>; const detail = typeof result.count === 'number' ? `${result.count} accounting records processed.` : typeof result.disconnected === 'number' ? `${result.disconnected} disconnect requests reported.` : 'Review refreshed accounting and device state for the outcome.'; showSuccess('Operation completed',detail); setAction(null); }
    catch (error) { setActionError(error instanceof Error ? error.message : 'The operation could not complete.'); }
    finally { actionLock.current = false; }
  };
  const exportNas = async () => { if (exporting || exportLock.current) return; exportLock.current = true; setExporting(true); try { await exportNasXlsx(); showSuccess('NAS export completed','The server inventory was exported as XLSX.'); } catch (error) { showError('Export failed',error instanceof Error ? error.message : 'Could not export the inventory.'); } finally { exportLock.current = false; setExporting(false); } };
  const slaPeriods = [{ label:'24 hours',uptime:sla.data?.overall_uptime_24h,within:sla.data?.within_sla_24h },{ label:'7 days',uptime:sla.data?.overall_uptime_7d,within:sla.data?.within_sla_7d },{ label:'30 days',uptime:sla.data?.overall_uptime_30d,within:sla.data?.within_sla_30d }];
  return <div className="session-workspace min-h-screen min-w-0 overflow-hidden bg-surface-0 text-foreground">
    <RegistryPageHeader title="RADIUS Dashboard" description="Global registry totals and scoped NAS observations" icon={<Network_2 size={16} />} {...sync} onRefresh={refresh}><Button type="button" size="sm" variant="outline" onClick={() => router.push('/radius/nas')} className="h-9 text-[11px]">NAS inventory</Button><Button type="button" size="sm" variant="outline" onClick={() => router.push('/radius/sessions')} className="h-9 text-[11px]">Sessions</Button></RegistryPageHeader>
    <OperationalKpis items={[
      { title:'Registered accounts',value:stats.data?.total_users ?? '—',icon:<UserMultiple size={16} />,loading:stats.isLoading,description:'Global RADIUS registry' },
      { title:'Open sessions',value:stats.data?.active_sessions ?? '—',icon:<ConnectionTwoWay size={16} />,loading:stats.isLoading,description:'Global open accounting',color:'info' },
      { title:'Today\'s volume',value:bytes(stats.data?.today_bandwidth_bytes ?? (stats.data ? stats.data.today_bandwidth_mib * 1048576 : null)),icon:<DataBase size={16} />,loading:stats.isLoading,description:'Global accounting · today',valueClassName:'text-[18px]' },
      { title:'Loaded auth failures',value:failed.data?.length ?? '—',icon:<Warning size={16} />,loading:failed.isLoading,description:'Latest 50 events · global',color:'warning' },
      { title:'Reported NAS',value:health.data?.total ?? '—',icon:<Network_2 size={16} />,loading:health.isLoading,description:'Health registry response' },
    ]} />
    <SessionTableToolbar title="NAS monitoring" summary={`${rows.length} matching · ${health.data?.results.length ?? 0} loaded`} search={search} searchLabel="Search dashboard NAS" placeholder="Search NAS name or address…" onSearch={setSearch} filterCount={filterCount} hasFilters={!!search || !!filterCount} onReset={() => { setSearch(''); setStatus('all'); update({ nas:null,days:null }); }} filterOpen={filterOpen} onFilterOpen={setFilterOpen} filterDescription="Search and reported state filter the NAS table. Traffic NAS and time window affect only recorded traffic charts.">
      <SessionFilterSelect label="Reported NAS state" value={status} onChange={setStatus} options={[{value:'all',label:'All states'},...['online','offline','unknown'].map(value => ({value,label:value}))]} />
      <SessionFilterSelect label="Traffic NAS" value={nas || 'all'} onChange={value => setNas(value === 'all' ? '' : value)} options={[{value:'all',label:'All NAS'},...(health.data?.results ?? []).map(item => ({value:item.nasname,label:item.shortname || item.nasname}))]} />
      <SessionFilterSelect label="Traffic observation window" value={String(days)} onChange={value => setDays(Number(value))} options={[1,7,30,90].map(value => ({value:String(value),label:`Last ${value} days`}))} />
    </SessionTableToolbar>
    <div className="flex min-h-[61px] flex-wrap items-center justify-between gap-3 border-y border-border bg-surface-1/70 px-4 py-2.5"><span className="text-xs font-semibold text-foreground-secondary">NAS health snapshot</span><span role="status" className="text-[10px] text-muted-foreground">Global KPI totals · table state is not an enforcement acknowledgment</span></div>
    <RegistryQueryStatus name="Global statistics" failed={stats.isError} available={!!stats.data} refreshing={stats.isFetching} onRetry={() => void stats.refetch()} />
    <RegistryQueryStatus name="NAS health" failed={health.isError} available={!!health.data} refreshing={health.isFetching} onRetry={() => void health.refetch()} />
    <div className="mt-2 [&_table]:min-w-[1050px]"><DataTable data={rows} columns={columns} loading={health.isLoading} minRows={6} pageSize={10} tableLayout="fixed" borderless footerOutside preservePageOnRefresh density="compact" rowClassName="h-[72px]" emptyTitle="No matching NAS observations" footer={table => sessionTableFooter(table,{loaded:rows.length,scope:'matching NAS observations',busy:health.isFetching,allowPageJump:true})} /></div>
    <div className="grid min-w-0 gap-3 p-4 lg:grid-cols-2">
      <OperationalPanel title="NAS SLA compliance" description="Measured windows from the SLA service; zero monitored NAS is not interpreted as full compliance."><RegistryQueryStatus name="NAS SLA summary" failed={sla.isError} available={!!sla.data} refreshing={sla.isFetching} onRetry={() => void sla.refetch()} />{sla.isLoading ? <p role="status" className="p-4 text-[11px] text-muted-foreground">Loading NAS SLA summary…</p> : !sla.data ? <OperationalEmpty title="SLA summary unavailable" /> : <div className="grid gap-3 p-4 sm:grid-cols-3">{slaPeriods.map(period => <div key={period.label} className="min-w-0 border border-border bg-surface-0 p-3"><h3 className="text-[11px] font-semibold">{period.label}</h3><p className="mt-3 font-mono text-[18px] font-semibold">{sla.data!.monitored_nas > 0 && period.uptime != null ? `${period.uptime.toFixed(3)}%` : '—'}</p><p className="mt-2 text-[10px] text-muted-foreground">{period.within ?? '—'} / {sla.data!.monitored_nas} within target · {sla.data!.sla_target_pct}%</p></div>)}</div>}</OperationalPanel>
      <OperationalPanel title="CoA request outcomes" description="Backend-reported 24-hour request metrics; missing latency is not replaced with a sample value.">{canAudit ? <><RegistryQueryStatus name="CoA metrics" failed={coa.isError} available={!!coa.data} refreshing={coa.isFetching} onRetry={() => void coa.refetch()} /><OperationalFacts values={[{label:'Recorded requests',value:coa.data?.total ?? '—'},{label:'Reported success',value:coa.data && coa.data.total > 0 ? `${coa.data.success_rate}%` : 'No request samples'},{label:'Average latency',value:coa.data && coa.data.total > 0 && coa.data.avg_latency_ms != null ? `${coa.data.avg_latency_ms} ms` : 'No latency samples'},{label:'Recorded failures',value:coa.data?.failure_count ?? '—'}]} /></> : <OperationalEmpty title="CoA metrics require audit access" detail="The backend requires audit:read for this panel. Other dashboard observations remain available." />}</OperationalPanel>
      <OperationalPanel title="Recorded traffic" description={`${nas || 'All NAS'} · last ${days} days · reported byte buckets`}><RegistryQueryStatus name="Traffic samples" failed={trends.isError} available={!!trends.data} refreshing={trends.isFetching} onRetry={() => void trends.refetch()} /><OperationalUsageChart points={trends.data} loading={trends.isLoading} /></OperationalPanel>
      <OperationalPanel title="Group membership distribution" description="Server-reported group counts; membership can span multiple groups."><RegistryQueryStatus name="Group distribution" failed={distribution.isError} available={!!distribution.data} refreshing={distribution.isFetching} onRetry={() => void distribution.refetch()} /><DataTable data={(distribution.data ?? []).map(item => ({...item,id:item.name}))} loading={distribution.isLoading} columns={[{header:'Group',accessorKey:'name',cell:item => <Button type="button" variant="ghost" size="sm" onClick={() => router.push(`/radius/profiles/${encodeURIComponent(item.name)}`)}>{item.name}</Button>},{header:'Reported members',accessorKey:'users',align:'right',size:170,cell:item => <span className="font-mono text-[11px]">{item.users.toLocaleString()}</span>}]} pageSize={10} minRows={4} borderless density="compact" /></OperationalPanel>
      <OperationalPanel title="Latest authentication failures" description="Latest 50 global failed-authentication records; this sample is not a failure-rate denominator." actions={<Button type="button" size="sm" variant="outline" disabled={!failed.data || failed.isError} onClick={() => csvDownload(['Username','Timestamp','Reason'],failed.data!.map(item => [item.username,item.date,item.reason]),'radius-auth-failures.csv')}>Export loaded events</Button>} className="lg:col-span-2"><RegistryQueryStatus name="Authentication failures" failed={failed.isError} available={!!failed.data} refreshing={failed.isFetching} onRetry={() => void failed.refetch()} /><div className="[&_table]:min-w-[800px]"><DataTable<FailureRow> data={(failed.data ?? []).map((item,index) => ({...item,id:`${item.username}:${item.date}:${index}`}))} loading={failed.isLoading} columns={[{header:'Account',accessorKey:'username',size:220},{header:'Timestamp',accessorKey:'date',size:210,cell:item => <span className="text-[11px]">{date(item.date)}</span>},{header:'Reported reason',accessorKey:'reason',cell:item => <span className="block truncate text-[11px]" title={item.reason}>{item.reason}</span>}]} minRows={4} pageSize={10} tableLayout="fixed" borderless rowClassName="h-[72px]" emptyTitle="No failed authentication records loaded" /></div></OperationalPanel>
      <OperationalPanel title="Operator actions" description="Actions use explicit confirmation and retain errors; existing session closure must be verified separately." className="lg:col-span-2"><div className="flex flex-wrap gap-2 p-4"><Button type="button" size="sm" variant="outline" disabled={exporting} onClick={() => void exportNas()}>{exporting ? 'Exporting…' : 'Export NAS inventory'}</Button>{canWrite && <><Button type="button" size="sm" variant="outline" disabled={mutation.isPending} onClick={() => {setActionError('');setAction('reconcile');}}>Reconcile stale accounting</Button><Button type="button" size="sm" variant="outline" disabled={mutation.isPending} onClick={() => {setActionError('');setAction('quota');}}>Request quota enforcement</Button></>}<Button type="button" size="sm" variant="outline" onClick={() => router.push('/radius/users')}>Users</Button><Button type="button" size="sm" variant="outline" onClick={() => router.push('/radius/guests')}>Guests</Button><Button type="button" size="sm" variant="outline" onClick={() => router.push('/radius/profiles')}>Profiles / QoS</Button><Button type="button" size="sm" variant="outline" onClick={() => router.push('/policy')}>Policy</Button></div></OperationalPanel>
    </div>
    {action && canWrite && <RegistryEditorDialog open title={action === 'quota' ? 'Request quota enforcement' : 'Reconcile stale accounting'} description={action === 'quota' ? 'The quota service may send disconnect requests for accounts above configured limits.' : 'Close accounting records older than the 60-minute stale threshold.'} busy={mutation.isPending} dirty={false} error={actionError} onClose={() => setAction(null)} onSubmit={event => {event.preventDefault();void runAction();}} submitLabel={action === 'quota' ? 'Request enforcement' : 'Reconcile accounting'}><p className="text-[12px] text-muted-foreground">Review the scope before submitting. Returned request counts do not establish that every device has disconnected.</p></RegistryEditorDialog>}
  </div>;
}
