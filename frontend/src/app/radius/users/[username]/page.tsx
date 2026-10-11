'use client';

import { useRef, useState } from 'react';
import { useParams, useRouter } from '@/lib/next-compat';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useOperationalAction, useOperationalQuery } from '@/hooks/useOperationalQuery';
import { radiusWorkspaceApi as api } from '@/services/radius-workspace-api';
import { disconnectSession, disconnectUserSessions } from '@/services/radius-api';
import { RegistryPageHeader } from '@/components/ui/RegistryPageHeader';
import { RegistryQueryStatus } from '@/components/ui/RegistryQueryStatus';
import { RegistryEditorDialog } from '@/components/ui/RegistryEditorDialog';
import { OperationalTable as DataTable, type Column } from '@/components/features/radius/operations/OperationalTable';
import { Button } from '@/components/ui/Button';
import { UserAvatar, ConnectionTwoWay, DataBase, Layers, Mobile, ChevronLeft } from '@/lib/icons/carbon';
import { OperationalKpis, OperationalPanel, OperationalEmpty, OperationalTabs, OperationalFacts } from '@/components/features/radius/operations/OperationalWorkspace';
import { formatOperationalBytes as bytes, formatOperationalDate as date, formatAccountRate, readQuotaNumber, latestDeviceObservation, workspaceSync, csvDownload } from '@/components/features/radius/operations/radius-operations.utils';
import { SessionStatusBadge } from '@/components/features/radius/sessions/SessionTableCells';
import { sessionTableFooter } from '@/components/features/radius/sessions/SessionTableFooter';
import { SessionFilterSelect } from '@/components/features/radius/sessions/SessionTableToolbar';
import { CoAAuditLog } from '@/components/features/radius/CoAAuditLog';
import type { RadiusSession, AccountingRecord } from '@/types';
import type { UserDevice, UserDomain } from '@/services/radius-api';

type SessionRow = RadiusSession & { id:string };
type DeviceRow = UserDevice & { id:string };
type DomainRow = UserDomain & { id:string };

export default function UserForensicPage() {
  const { username = '' } = useParams(); const { user, loading, hasPermission } = useAuth();
  if (loading) return <p role="status" className="p-5 text-sm text-muted-foreground">Checking account access…</p>;
  if (!hasPermission('radius:read')) return <p role="alert" className="p-5 text-sm text-muted-foreground">RADIUS read permission is required to view this account.</p>;
  return <UserDetails key={`${user?.id}:${username}`} username={username} canWrite={hasPermission('radius:write')} />;
}

function UserDetails({ username, canWrite }: { username: string; canWrite: boolean }) {
  const router = useRouter(), { showSuccess } = useToast(), { hasPermission } = useAuth();
  const [tab, setTab] = useState('overview'), [domainWindow, setDomainWindow] = useState('1d');
  const [target, setTarget] = useState<RadiusSession | 'all' | null>(null), [actionError, setActionError] = useState('');
  const actionLock = useRef(false);
  const mutation = useOperationalAction('radius:write', ['user-details']);
  const userQuery = useOperationalQuery(['user-details', username, 'record'], 'radius:read', signal => api.user(username, signal));
  const sessionQuery = useOperationalQuery(['user-details', username, 'sessions'], 'radius:read', signal => api.sessions(username, signal), { interval: mutation.isPending ? false : 30000 });
  const usageQuery = useOperationalQuery(['user-details', username, 'usage'], 'radius:read', signal => api.usage(username, signal));
  const quotaQuery = useOperationalQuery(['user-details', username, 'quota'], 'radius:read', signal => api.quotas(username, signal));
  const deviceQuery = useOperationalQuery(['user-details', username, 'devices'], 'radius:read', signal => api.devices(username, signal));
  const domainQuery = useOperationalQuery(['user-details', username, 'domains', domainWindow], 'radius:read', signal => api.domains(username, domainWindow, signal), { enabled: tab === 'domains' });
  const accountingQuery = useOperationalQuery(['user-details', username, 'accounting'], 'radius:read', signal => api.accounting(username, signal), { enabled: tab === 'accounting' });
  const record = userQuery.data, sessions:SessionRow[] = (sessionQuery.data ?? []).map((row,index) => ({...row,id:`${row.nas_ip_address}:${row.acct_session_id ?? index}`})), usage = usageQuery.data, busy = mutation.isPending;
  const sync = workspaceSync([userQuery, sessionQuery, usageQuery, quotaQuery, deviceQuery]);
  const refresh = () => { if (busy) return; for (const query of [userQuery, sessionQuery, usageQuery, quotaQuery, deviceQuery]) void query.refetch(); if (tab === 'domains') void domainQuery.refetch(); if (tab === 'accounting') void accountingQuery.refetch(); };
  const count = record?.active_sessions;
  const total = usage ? usage.total_bytes_in + usage.total_bytes_out : null;
  const disconnect = async () => {
    if (!target || !canWrite || busy || actionLock.current) return;
    actionLock.current = true;
    setActionError('');
    try {
      if (target === 'all') { const result = await mutation.mutateAsync(() => disconnectUserSessions(username)) as Awaited<ReturnType<typeof disconnectUserSessions>>; showSuccess('Disconnect result', `${result.disconnected} request acknowledgment(s). The endpoint considers up to 20 open accounting sessions; closure is verified by a later refresh.`); }
      else { const result = await mutation.mutateAsync(() => disconnectSession({ username, nas_ip: target.nas_ip_address!, session_id: target.acct_session_id! })) as Awaited<ReturnType<typeof disconnectSession>>; if (['error','failed'].includes(result.status)) throw new Error(result.message); showSuccess('Disconnect requested', 'The request was submitted to the NAS. Session closure is verified by refresh.'); }
      setTarget(null);
    } catch (error) { setActionError(error instanceof Error ? error.message : 'Could not request session disconnect.'); }
    finally { actionLock.current = false; }
  };
  const sessionColumns: Column<SessionRow>[] = [
    { id: 'device', header: 'Device / session', cell: row => <div className="min-w-0"><strong className="block truncate text-[12px]" title={row.hostname ?? row.vendor ?? undefined}>{row.hostname || row.vendor || 'Device not identified'}</strong><p className="truncate font-mono text-[10px] text-muted-foreground" title={row.acct_session_id ?? undefined}>{row.acct_session_id || 'Session ID not recorded'}</p></div> },
    { header: 'NAS', accessorKey: 'nas_ip_address', size: 180, cell: row => <Button type="button" variant="ghost" size="sm" onClick={() => router.push(`/radius/nas?search=${encodeURIComponent(row.nas_ip_address ?? '')}`)} className="h-9 max-w-full truncate px-0 font-mono text-[11px]">{row.nas_ip_address || 'Not recorded'}</Button> },
    { header: 'Client address', accessorKey: 'framed_ip_address', size: 170 },
    { header: 'Session started', accessorKey: 'acct_start_time', size: 210, cell: row => <span className="text-[11px] text-muted-foreground">{date(row.acct_start_time)}</span> },
  ];
  const accountingColumns: Column<AccountingRecord>[] = [
    { header: 'Session', accessorKey: 'acctsessionid', cell: row => <span className="block truncate font-mono text-[11px]" title={row.acctsessionid ?? undefined}>{row.acctsessionid ?? 'Not recorded'}</span> },
    { header: 'NAS', accessorKey: 'nasipaddress', size: 160 }, { header: 'Started', accessorKey: 'acctstarttime', size: 210, cell: row => <span className="text-[11px]">{date(row.acctstarttime)}</span> },
    { header: 'Recorded volume', id: 'volume', size: 170, cell: row => <span className="font-mono text-[11px]">{bytes(row.acctinputoctets + row.acctoutputoctets)}</span> },
    { header: 'State', id: 'state', size: 130, cell: row => <SessionStatusBadge label={row.acctstoptime ? 'Closed' : 'Open accounting'} /> },
  ];
  const table = <div className="mt-2 [&_table]:min-w-[1000px]"><DataTable data={sessions} columns={sessionColumns} loading={sessionQuery.isLoading} pageSize={10} minRows={6} borderless footerOutside tableLayout="fixed" stickyActions actionsWidth={148} preservePageOnRefresh rowClassName="h-[72px]" emptyTitle={sessionQuery.isError && !sessionQuery.data ? 'Session snapshot unavailable' : 'No open accounting sessions'} emptyDescription="Open accounting records are not a guarantee of current device connectivity." actions={canWrite ? row => <Button type="button" size="sm" variant="outline" aria-label={`Disconnect ${row.acct_session_id}`} disabled={busy || !row.nas_ip_address || !row.acct_session_id} onClick={() => { setActionError(''); setTarget(row); }}>Disconnect</Button> : undefined} footer={value => sessionTableFooter(value, { loaded: sessions.length, scope: 'loaded open records', busy, allowPageJump: true })} /></div>;
  const quota = (key: string, legacy: string) => readQuotaNumber(quotaQuery.data, key, legacy);
  return <div data-testid="user-forensic-page" className="session-workspace min-h-screen min-w-0 overflow-hidden bg-background font-sans text-foreground">
    <RegistryPageHeader title={`User: ${username}`} description="Account configuration and recorded activity" icon={<UserAvatar size={16} />} {...sync} onRefresh={refresh}>
      <Button type="button" size="sm" variant="outline" onClick={() => router.push('/radius/users')} className="h-9 gap-2 text-[11px]"><ChevronLeft size={14} />Users</Button>
      {canWrite && <Button type="button" size="sm" variant="outline" disabled={busy || !record || !sessionQuery.data || sessions.length === 0} onClick={() => { setActionError(''); setTarget('all'); }} className="h-9 text-[11px]">Disconnect all</Button>}
    </RegistryPageHeader>
    <OperationalKpis items={[
      { title: 'Authorization', value: record ? record.is_active ? 'Enabled' : 'Disabled' : '—', icon: <UserAvatar size={16} />, loading: userQuery.isLoading, description: 'Account configuration', color: record?.is_active ? 'success' : 'neutral' },
      { title: 'Open sessions', value: count ?? '—', icon: <ConnectionTwoWay size={16} />, loading: userQuery.isLoading, description: 'Accounting count · account', color: 'info' },
      { title: '30-day usage', value: bytes(total), icon: <DataBase size={16} />, loading: usageQuery.isLoading, description: 'Rolling 30-day accounting', valueClassName: 'text-[18px]' },
      { title: 'Assigned groups', value: record?.groups.length ?? '—', icon: <Layers size={16} />, loading: userQuery.isLoading, description: 'Configured memberships' },
      { title: 'Recorded devices', value: deviceQuery.data?.length ?? '—', icon: <Mobile size={16} />, loading: deviceQuery.isLoading, description: 'Latest 10 device records' },
    ]} />
    <RegistryQueryStatus name="Account" failed={userQuery.isError} available={!!record} refreshing={userQuery.isFetching} onRetry={() => void userQuery.refetch()} />
    <OperationalTabs active={tab} onChange={setTab} tabs={[{ key:'overview',label:'Overview' },{ key:'sessions',label:'Open sessions' },{ key:'devices',label:'Devices' },{ key:'domains',label:'Domain activity' },{ key:'accounting',label:'Accounting history' },...(hasPermission('audit:read') ? [{ key:'audit',label:'CoA audit' }] : [])]}>
      {userQuery.isLoading && !record ? <OperationalEmpty title="Loading account…" /> : !record ? <OperationalEmpty title="Account unavailable" detail="The account could not be loaded. Retry the registry request or return to Users." /> : <>
        {tab === 'overview' && <div className="grid min-w-0 gap-3 p-4 lg:grid-cols-2">
          <OperationalPanel title="Account identity" description="Metadata and configured memberships"><OperationalFacts values={[{ label:'Username',value:record.username },{ label:'Full name',value:record.full_name || 'Not recorded' },{ label:'Department',value:record.department || 'Not recorded' },{ label:'Comment',value:record.comment || 'Not recorded' },{ label:'Access groups',value:record.groups.length ? record.groups.join(', ') : 'No groups assigned' },{ label:'Latest recorded device observation',value:date(latestDeviceObservation(deviceQuery.data)) }]} /></OperationalPanel>
          <OperationalPanel title="Configured account limits" description="Group policy and vendor settings may add limits beyond explicit account overrides."><OperationalFacts values={[{ label:'Download override',value:formatAccountRate(record.bandwidth_limit_kbps) },{ label:'Upload override',value:formatAccountRate(record.upload_limit_kbps) },{ label:'Data quota override',value:record.data_quota_mb == null ? 'Not set on account' : `${record.data_quota_mb} MB` },{ label:'Time quota override',value:record.time_quota_hours == null ? 'Not set on account' : `${record.time_quota_hours} hours` }]} /></OperationalPanel>
          <OperationalPanel title="Usage summary" description="Rolling 30 days; byte counters are displayed using binary units."><RegistryQueryStatus name="Usage summary" failed={usageQuery.isError} available={!!usage} refreshing={usageQuery.isFetching} onRetry={() => void usageQuery.refetch()} /><OperationalFacts values={[{ label:'Reported input',value:bytes(usage?.total_bytes_in) },{ label:'Reported output',value:bytes(usage?.total_bytes_out) },{ label:'Recorded sessions',value:usage?.total_sessions ?? '—' },{ label:'Recorded duration',value:usage ? `${(usage.total_duration_seconds / 3600).toFixed(2)} hours` : '—' }]} /></OperationalPanel>
          <OperationalPanel title="Quota observations" description="Daily and current-calendar-month usage returned by the quota service."><RegistryQueryStatus name="Quota observations" failed={quotaQuery.isError} available={!!quotaQuery.data} refreshing={quotaQuery.isFetching} onRetry={() => void quotaQuery.refetch()} /><OperationalFacts values={[{ label:'Daily data',value:bytes(quota('daily_data_bytes','Usage-Data-Daily-Total')) },{ label:'Monthly data',value:bytes(quota('monthly_data_bytes','Usage-Data-Monthly-Total')) },{ label:'Daily time',value:quota('daily_time_seconds','Usage-Time-Daily') == null ? '—' : `${(quota('daily_time_seconds','Usage-Time-Daily')! / 3600).toFixed(2)} hours` },{ label:'Monthly time',value:quota('monthly_time_seconds','Usage-Time-Monthly') == null ? '—' : `${(quota('monthly_time_seconds','Usage-Time-Monthly')! / 3600).toFixed(2)} hours` }]} /></OperationalPanel>
        </div>}
        {tab === 'sessions' && <><p role="status" className="border-b border-border px-4 py-3 text-[11px] text-muted-foreground">{sessions.length} loaded open records · API limit 200 · session start is not last-seen time.</p><RegistryQueryStatus name="Open sessions" failed={sessionQuery.isError} available={!!sessionQuery.data} refreshing={sessionQuery.isFetching} onRetry={() => void sessionQuery.refetch()} />{table}</>}
        {tab === 'devices' && <><RegistryQueryStatus name="Device history" failed={deviceQuery.isError} available={!!deviceQuery.data} refreshing={deviceQuery.isFetching} onRetry={() => void deviceQuery.refetch()} /><div className="mt-2 [&_table]:min-w-[960px]"><DataTable<DeviceRow> data={(deviceQuery.data ?? []).map((row,index) => ({...row,id:row.mac || String(index)}))} loading={deviceQuery.isLoading} columns={[{ header:'Device',id:'device',cell:row => <div className="min-w-0"><strong className="block truncate text-[12px]">{row.hostname || row.vendor || 'Not identified'}</strong><span className="text-[10px] text-muted-foreground">{row.device_type || 'Unknown type'} · {row.os?.family || 'OS not recorded'}</span></div> },{ header:'MAC address',accessorKey:'mac',size:180 },{ header:'Recorded sessions',accessorKey:'session_count',size:160 },{ header:'Latest observation',accessorKey:'last_seen',size:210,cell:row => <span className="text-[11px]">{date(row.last_seen)}</span> }]} minRows={6} pageSize={10} tableLayout="fixed" borderless rowClassName="h-[72px]" emptyTitle="No device records loaded" /></div></>}
        {tab === 'domains' && <><div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-4 py-3"><p className="text-[11px] text-muted-foreground">Backend-reported domain observations for this username.</p><div className="w-44"><SessionFilterSelect label="Domain time window" value={domainWindow} onChange={setDomainWindow} options={[["1h","Last hour"],["1d","Last 24 hours"],["1w","Last 7 days"],["1m","Last 30 days"]].map(([value,label])=>({value,label}))} /></div></div><RegistryQueryStatus name="Domain telemetry" failed={domainQuery.isError} available={!!domainQuery.data} refreshing={domainQuery.isFetching} onRetry={() => void domainQuery.refetch()} />{domainQuery.isError && !domainQuery.data ? <OperationalEmpty title="Domain telemetry unavailable" detail="The current service did not return domain observations. This does not prove zero activity." /> : <DataTable<DomainRow> data={(domainQuery.data ?? []).map(row => ({...row,id:row.domain}))} loading={domainQuery.isLoading} columns={[{ header:'Domain',accessorKey:'domain',sortable:true },{ header:'Recorded hits',accessorKey:'hits',sortable:true,size:170,align:'right' }]} minRows={6} pageSize={10} borderless rowClassName="h-[72px]" />}</>}
        {tab === 'accounting' && <><div className="flex flex-wrap justify-between gap-3 border-b border-border px-4 py-3"><p className="text-[11px] text-muted-foreground">Newest accounting records · all dates · {accountingQuery.data?.items.length ?? 0} loaded / {accountingQuery.data?.total ?? '—'} reported records · API limit 200.</p><Button type="button" size="sm" variant="outline" disabled={!accountingQuery.data || accountingQuery.isError} onClick={() => csvDownload(['Session','NAS','Started','Stopped','Input bytes','Output bytes'],accountingQuery.data!.items.map(row => [row.acctsessionid,row.nasipaddress,row.acctstarttime,row.acctstoptime,row.acctinputoctets,row.acctoutputoctets]),`accounting-${username}-loaded-all-dates.csv`)}>Export loaded records</Button></div><RegistryQueryStatus name="Accounting history" failed={accountingQuery.isError} available={!!accountingQuery.data} refreshing={accountingQuery.isFetching} onRetry={() => void accountingQuery.refetch()} /><div className="mt-2 [&_table]:min-w-[1000px]"><DataTable data={accountingQuery.data?.items ?? []} loading={accountingQuery.isLoading} columns={accountingColumns} minRows={6} pageSize={10} tableLayout="fixed" borderless rowClassName="h-[72px]" /></div></>}
        {tab === 'audit' && hasPermission('audit:read') && <div className="p-4"><CoAAuditLog username={username} limit={20} /></div>}
      </>}
    </OperationalTabs>
    {target && canWrite && <RegistryEditorDialog open title={target === 'all' ? 'Request account session disconnect' : 'Request session disconnect'} description="Send a disconnect request to the NAS; an accepted request is not proof of closed accounting." busy={busy} dirty={false} error={actionError} onClose={() => setTarget(null)} onSubmit={event => { event.preventDefault(); void disconnect(); }} submitLabel="Request disconnect"><OperationalFacts values={[{ label:'Account',value:username },{ label:'Target',value:target === 'all' ? 'Up to 20 open accounting sessions' : `${target.nas_ip_address} · ${target.acct_session_id}` }]} /></RegistryEditorDialog>}
  </div>;
}
