'use client';

import { useState } from 'react';
import { useParams, useRouter } from '@/lib/next-compat';
import { useAuth } from '@/context/AuthContext';
import { useOperationalQuery } from '@/hooks/useOperationalQuery';
import { radiusWorkspaceApi as api } from '@/services/radius-workspace-api';
import { RegistryPageHeader } from '@/components/ui/RegistryPageHeader';
import { RegistryQueryStatus } from '@/components/ui/RegistryQueryStatus';
import { OperationalTable as DataTable, type Column } from '@/components/features/radius/operations/OperationalTable';
import { Button } from '@/components/ui/Button';
import { Layers, UserMultiple, ConnectionTwoWay, DataBase, Settings, ChevronLeft } from '@/lib/icons/carbon';
import { OperationalKpis, OperationalPanel, OperationalEmpty, OperationalTabs, OperationalFacts } from '@/components/features/radius/operations/OperationalWorkspace';
import { formatOperationalBytes as bytes, workspaceSync, csvDownload } from '@/components/features/radius/operations/radius-operations.utils';
import { SessionStatusBadge } from '@/components/features/radius/sessions/SessionTableCells';
import { sessionTableFooter } from '@/components/features/radius/sessions/SessionTableFooter';
import type { RadiusUser } from '@/types';

export default function ProfileDetailPage() {
  const { name = '' } = useParams(); const { user, loading, hasPermission } = useAuth();
  if (loading) return <p role="status" className="p-5 text-sm text-muted-foreground">Checking profile access…</p>;
  if (!hasPermission('radius:read')) return <p role="alert" className="p-5 text-sm text-muted-foreground">RADIUS read permission is required to view profile analytics.</p>;
  return <ProfileDetails key={`${user?.id}:${name}`} name={name} />;
}

function ProfileDetails({ name }: { name: string }) {
  const router = useRouter(); const [tab, setTab] = useState('overview');
  const analytics = useOperationalQuery(['profile-details', name, 'analytics'], 'radius:read', signal => api.profileAnalytics(name, signal));
  const inventory = useOperationalQuery(['radius-profiles'], 'radius:read', api.profiles);
  const members = useOperationalQuery(['profile-details', name, 'members'], 'radius:read', api.users, { enabled: tab === 'members' });
  const record = inventory.data?.find(profile => profile.name === name), totals = analytics.data;
  const rows = (members.data ?? []).filter(user => user.groups.includes(name));
  const sync = workspaceSync([analytics, inventory]);
  const refresh = () => { void analytics.refetch(); void inventory.refetch(); if (tab === 'members') void members.refetch(); };
  const columns: Column<RadiusUser>[] = [
    { header:'Account',accessorKey:'username',sortable:true,cell:user => <div className="min-w-0"><Button type="button" size="sm" variant="ghost" onClick={() => router.push(`/radius/users/${encodeURIComponent(user.username)}`)} className="h-auto max-w-full truncate px-0 py-1 text-left font-mono text-[12px]">{user.username}</Button><p className="truncate text-[10px] text-muted-foreground">{user.full_name || 'Name not recorded'}</p></div> },
    { header:'Department',accessorKey:'department',size:230,cell:user => <span className="block truncate text-[11px]" title={user.department ?? undefined}>{user.department || 'Not recorded'}</span> },
    { header:'Open sessions',accessorKey:'active_sessions',align:'center',size:150,cell:user => <span className="font-mono text-[11px]">{user.active_sessions.toLocaleString()}</span> },
    { header:'Monthly usage',accessorKey:'total_usage_30d',size:180,cell:user => <span className="font-mono text-[11px]">{bytes(user.total_usage_30d)}</span> },
    { header:'Authorization',accessorKey:'is_active',size:140,cell:user => <SessionStatusBadge label={user.is_active ? 'Enabled' : 'Disabled'} tone={user.is_active ? 'success' : 'warning'} /> },
  ];
  return <div className="session-workspace min-h-screen min-w-0 overflow-hidden bg-surface-0 text-foreground">
    <RegistryPageHeader title={`Profile: ${name}`} description="Configured access policy and recorded membership activity" icon={<Layers size={16} />} {...sync} onRefresh={refresh}>
      <Button type="button" size="sm" variant="outline" onClick={() => router.push('/radius/profiles')} className="h-9 gap-2 text-[11px]"><ChevronLeft size={14} />Profiles</Button>
      <Button type="button" size="sm" variant="outline" onClick={() => router.push(`/radius/profiles?search=${encodeURIComponent(name)}`)} className="h-9 gap-2 text-[11px]"><Settings size={14} />View configuration</Button>
    </RegistryPageHeader>
    <OperationalKpis items={[
      { title:'Accounted members',value:totals?.active_users ?? '—',icon:<UserMultiple size={16} />,loading:analytics.isLoading,description:'Distinct members in accounting' },
      { title:'Recorded sessions',value:totals?.total_sessions ?? '—',icon:<ConnectionTwoWay size={16} />,loading:analytics.isLoading,description:'Cumulative accounting records',color:'info' },
      { title:'Recorded volume',value:bytes(totals?.total_bytes),icon:<DataBase size={16} />,loading:analytics.isLoading,description:'Cumulative group accounting',valueClassName:'text-[18px]' },
      { title:'Configuration',value:record ? record.is_active ? 'Enabled' : 'Disabled' : '—',icon:<Settings size={16} />,loading:inventory.isLoading,description:'Loaded profile definition',color:record?.is_active ? 'success' : 'neutral' },
      { title:'QoS assignment',value:record ? record.bandwidth_profile_id == null ? 'Unassigned' : `#${record.bandwidth_profile_id}` : '—',icon:<Layers size={16} />,loading:inventory.isLoading,description:'Configured template link',valueClassName:'text-[18px]' },
    ]} />
    <RegistryQueryStatus name="Profile analytics" failed={analytics.isError} available={!!totals} refreshing={analytics.isFetching} onRetry={() => void analytics.refetch()} />
    <RegistryQueryStatus name="Profile configuration" failed={inventory.isError} available={!!inventory.data} refreshing={inventory.isFetching} onRetry={() => void inventory.refetch()} />
    <OperationalTabs active={tab} onChange={setTab} tabs={[{ key:'overview',label:'Overview' },{ key:'members',label:'Members' }]}>
      {tab === 'overview' && <div className="grid min-w-0 gap-3 p-4 lg:grid-cols-2">
        <OperationalPanel title="Service policy" description="Values from the loaded profile definition.">{record ? <OperationalFacts values={[{ label:'Profile name',value:record.name },{ label:'Description',value:record.description || 'Not recorded' },{ label:'Device limit per user',value:record.simultaneous_use ?? 'No explicit profile limit' },{ label:'Session timeout',value:record.session_timeout == null ? 'Not configured' : `${record.session_timeout} seconds` },{ label:'Tracking mode',value:record.tracking_mode },{ label:'Configuration version',value:record.version }]} /> : <OperationalEmpty title={inventory.isLoading ? 'Loading profile configuration…' : 'No definition in the loaded registry'} detail="Historical accounting can remain available even when a profile definition is absent." />}</OperationalPanel>
        <OperationalPanel title="Schedule and vendor settings" description="Configuration is distinct from live session or device enforcement.">{record ? <OperationalFacts values={[{ label:'Access days',value:record.schedule_days == null ? 'Not configured' : record.schedule_days.length ? record.schedule_days.join(', ') : 'No days selected' },{ label:'Access window',value:`${record.schedule_start_time || 'Not configured'} – ${record.schedule_end_time || 'Not configured'}` },{ label:'MikroTik group',value:record.mikrotik_group || 'Not configured' },{ label:'MikroTik address list',value:record.mikrotik_address_list || 'Not configured' },{ label:'Disconnect oldest',value:record.auto_disconnect_oldest ? 'Configured' : 'Not configured' },{ label:'Bandwidth splitting',value:record.dynamic_bandwidth_split ? 'Configured' : 'Not configured' }]} /> : <OperationalEmpty title="Configuration snapshot unavailable" />}</OperationalPanel>
        <OperationalPanel title="Accounting scope" description="The profile endpoint reports cumulative counts, not real-time member connectivity."><div className="space-y-3 p-4 text-[11px] leading-relaxed text-muted-foreground"><p>Accounted members count distinct configured group members with accounting records. Recorded sessions and volume are cumulative and do not carry a time window.</p><p>Open-session counts and current calendar-month usage are available in the Members view for loaded accounts. No growth percentage, quota-consumption ratio, or active-member estimate is inferred.</p><Button type="button" size="sm" variant="outline" onClick={() => setTab('members')}>Review members</Button></div></OperationalPanel>
        <OperationalPanel title="Related workspaces" description="Continue the operator workflow without losing profile context."><div className="flex flex-wrap gap-2 p-4"><Button type="button" size="sm" variant="outline" onClick={() => router.push(`/radius/users?search=${encodeURIComponent(name)}`)}>Find member accounts</Button><Button type="button" size="sm" variant="outline" onClick={() => router.push('/radius/profiles?view=qos')}>View QoS templates</Button><Button type="button" size="sm" variant="outline" onClick={() => router.push('/policy')}>Policy engine</Button></div></OperationalPanel>
      </div>}
      {tab === 'members' && <><div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3"><p role="status" className="text-[11px] text-muted-foreground">{rows.length} matching accounts · source limit 10,000 · monthly usage is current calendar month UTC.</p><Button type="button" size="sm" variant="outline" disabled={!members.data || members.isError} onClick={() => csvDownload(['Username','Name','Department','Open accounting sessions','Current month bytes'],rows.map(user => [user.username,user.full_name,user.department,user.active_sessions,user.total_usage_30d]),`profile-${name}-members.csv`)}>Export loaded members</Button></div><RegistryQueryStatus name="Profile members" failed={members.isError} available={!!members.data} refreshing={members.isFetching} onRetry={() => void members.refetch()} /><div className="mt-2 [&_table]:min-w-[1040px]"><DataTable data={rows} columns={columns} loading={members.isLoading} pageSize={10} minRows={6} borderless footerOutside tableLayout="fixed" preservePageOnRefresh rowClassName="h-[72px]" emptyTitle="No matching member accounts loaded" emptyDescription="Only the loaded account snapshot is searched for this exact group membership." footer={value => sessionTableFooter(value,{ loaded:rows.length,scope:'matching loaded members',busy:members.isFetching,allowPageJump:true })} /></div></>}
    </OperationalTabs>
  </div>;
}
