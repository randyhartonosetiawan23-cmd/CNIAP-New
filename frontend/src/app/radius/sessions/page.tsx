'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SessionMonitor } from '@/components/features/radius/SessionMonitor';
import { CoAAuditLog, type CoAAuditSnapshot } from '@/components/features/radius/CoAAuditLog';
import { SessionControlHeader } from '@/components/features/radius/sessions/SessionControlHeader';
import { SessionObservabilityGrid, type SessionMetric } from '@/components/features/radius/sessions/SessionObservabilityGrid';
import { SessionRecordDialog } from '@/components/features/radius/sessions/SessionRecordDialog';
import { authOutcome, deviceType, deviceTypeLabels, downloadSessionCsv, recordedTotal, sessionBytes, sessionDuration, sessionTimestamp,
  type SessionDevice, type SessionRecord, type SessionDataState } from '@/components/features/radius/sessions/session-utils';
import { NasTabBar } from '@/components/features/radius/nas/NasTabBar';
import { useActiveSessions } from '@/hooks/useActiveSessions';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { getAccountingRecords, getAuthLogs, reconcileStaleSessions, type AccountingRecord, type PostAuthLog } from '@/services/radius-api';
import { getHotspotDevices, updateHotspotDevice, deleteHotspotDevice } from '@/services/hotspot-api';
import exportService from '@/services/export-api';
import { Button } from '@/components/ui/Button';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ConnectionTwoWay, Time, Identification, Laptop, TrashCan, Search } from '@/lib/icons/carbon';

type MainTab = 'active' | 'history' | 'auth' | 'audit' | 'devices';
type ReplyFilter = 'accept' | 'reject' | 'challenge' | '';
interface LogParams { username: string; nas_ip: string; limit: number; offset: number }
const EMPTY_ACCOUNTING: AccountingRecord[] = [];
const EMPTY_AUTH: PostAuthLog[] = [];
const EMPTY_DEVICES: SessionDevice[] = [];
const INITIAL_LOG_PARAMS: LogParams = { username: '', nas_ip: '', limit: 50, offset: 0 };
const VIEW_LABELS: Record<MainTab, string> = { active: 'Active sessions', history: 'Session history', auth: 'Authentication logs', audit: 'CoA actions audit', devices: 'Hotspot devices' };
const VIEW_DESCRIPTIONS: Record<MainTab, string> = {
  active: 'Latest loaded accounting sessions. Search, selection, and transfer totals describe this snapshot; the active count is global.',
  history: 'Accounting records matching the server filters. Open records are not proof of a current client connection.',
  auth: 'Recorded authentication outcomes. Challenges and unknown replies are distinct from rejected requests.',
  audit: 'CoA request lifecycle, target context, operator provenance, and recorded NAS outcomes.',
  devices: 'Registered hardware and authorization posture. Allowed access is not a live connectivity signal.',
};

function useDebounced<T>(value: T): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = window.setTimeout(() => setSettled(value), 300); return () => window.clearTimeout(timer); }, [value]);
  return settled;
}
function requestParams(params: LogParams) {
  return { limit: params.limit, offset: params.offset, username: params.username.trim() || undefined, nas_ip: params.nas_ip.trim() || undefined };
}
function checkedPage<T>(response: { items: T[]; total: number }, name: string) {
  if (!Array.isArray(response?.items) || !Number.isFinite(response.total) || response.total < 0) throw new Error(`${name} returned an invalid page.`);
  return response;
}

export default function SessionsPage() {
  const active = useActiveSessions();
  const { hasPermission } = useAuth();
  const canRadiusRead = hasPermission('radius:read');
  const canRadiusWrite = hasPermission('radius:write');
  const canDeviceRead = hasPermission('device:read');
  const canDeviceWrite = hasPermission('device:write');
  const canAuditRead = hasPermission('audit:read');
  const { showSuccess, showError } = useToast();
  const { confirmAction } = useConfirmAction();
  const queryClient = useQueryClient();
  const [mainTab, setMainTab] = useState<MainTab>('active');
  const [accParams, setAccParams] = useState<LogParams>(INITIAL_LOG_PARAMS);
  const [authParams, setAuthParams] = useState<LogParams & { reply: ReplyFilter }>({ ...INITIAL_LOG_PARAMS, reply: '' });
  const [deviceParams, setDeviceParams] = useState({ q: '', limit: 50, offset: 0 });
  const [detail, setDetail] = useState<SessionRecord | null>(null);
  const [auditSnapshot, setAuditSnapshot] = useState<CoAAuditSnapshot>({ records: [], fetching: false, error: null, updatedAt: 0 });
  const [isExporting, setIsExporting] = useState(false);
  const exportInFlight = useRef(false);
  const [pendingDevices, setPendingDevices] = useState<Set<number>>(new Set());
  const deviceInFlight = useRef(new Set<number>());
  const accQueryParams = useDebounced(accParams);
  const authQueryParams = useDebounced(authParams);
  const deviceQueryParams = useDebounced(deviceParams);

  const mainTabs: { id: MainTab; label: string; icon: React.ReactNode }[] = [
    ...(canRadiusRead ? [
      { id: 'active' as const, label: `Active sessions (${active.countsAvailable ? active.counts.active_sessions : '—'})`, icon: <ConnectionTwoWay size={14} /> },
      { id: 'history' as const, label: 'Session history', icon: <Time size={14} /> },
      { id: 'auth' as const, label: 'Authentication logs', icon: <Identification size={14} /> },
    ] : []),
    ...(canAuditRead ? [{ id: 'audit' as const, label: 'CoA actions audit', icon: <Time size={14} /> }] : []),
    ...(canDeviceRead ? [{ id: 'devices' as const, label: 'Hotspot devices', icon: <Laptop size={14} /> }] : []),
  ];
  const currentMainTab = mainTabs.some((tab) => tab.id === mainTab) ? mainTab : mainTabs[0]?.id ?? 'active';

  const accounting = useQuery({
    queryKey: ['radius', 'accounting', accQueryParams],
    queryFn: async ({ signal }) => checkedPage(await getAccountingRecords({ ...requestParams(accQueryParams), signal }), 'Accounting service'),
    enabled: canRadiusRead && currentMainTab === 'history',
  });
  const authentication = useQuery({
    queryKey: ['radius', 'authentication-logs', authQueryParams],
    queryFn: async ({ signal }) => checkedPage(await getAuthLogs({ ...requestParams(authQueryParams), reply: authQueryParams.reply || undefined, signal }), 'Authentication service'),
    enabled: canRadiusRead && currentMainTab === 'auth',
  });
  const hardware = useQuery({
    queryKey: ['hotspot', 'devices', deviceQueryParams],
    queryFn: async ({ signal }) => checkedPage(await getHotspotDevices({ ...deviceQueryParams, signal }), 'Device service'),
    enabled: canDeviceRead && currentMainTab === 'devices',
  });
  const accRecords = accounting.data?.items ?? EMPTY_ACCOUNTING;
  const authRecords = authentication.data?.items ?? EMPTY_AUTH;
  const devices: SessionDevice[] = hardware.data?.items ?? EMPTY_DEVICES;
  const accTotal = accounting.data?.total ?? 0;
  const authTotal = authentication.data?.total ?? 0;
  const devicesTotal = hardware.data?.total ?? 0;
  const filterPending = currentMainTab === 'history' ? accParams !== accQueryParams : currentMainTab === 'auth' ? authParams !== authQueryParams : currentMainTab === 'devices' ? deviceParams !== deviceQueryParams : false;
  const viewError = currentMainTab === 'active' ? active.error : currentMainTab === 'history' ? accounting.error : currentMainTab === 'auth' ? authentication.error : currentMainTab === 'devices' ? hardware.error : auditSnapshot.error;
  const viewUpdatedAt = currentMainTab === 'active' ? active.lastUpdatedAt : currentMainTab === 'history' ? accounting.dataUpdatedAt : currentMainTab === 'auth' ? authentication.dataUpdatedAt : currentMainTab === 'devices' ? hardware.dataUpdatedAt : auditSnapshot.updatedAt;
  const metricsLoading = currentMainTab === 'active' ? active.loading : currentMainTab === 'history' ? accounting.isLoading : currentMainTab === 'auth' ? authentication.isLoading : currentMainTab === 'devices' ? hardware.isLoading : auditSnapshot.fetching;
  const isRefreshing = currentMainTab === 'active' ? active.isRefreshing : currentMainTab === 'history' ? accounting.isFetching : currentMainTab === 'auth' ? authentication.isFetching : currentMainTab === 'devices' ? hardware.isFetching : auditSnapshot.fetching;
  const dataState: SessionDataState = viewError ? 'error' : metricsLoading || filterPending ? 'loading' : viewUpdatedAt ? 'ready' : 'idle';

  const handleRefresh = useCallback(async () => {
    if (currentMainTab === 'active' && canRadiusRead) await active.refresh();
    else if (currentMainTab === 'history' && canRadiusRead) await accounting.refetch();
    else if (currentMainTab === 'auth' && canRadiusRead) await authentication.refetch();
    else if (currentMainTab === 'devices' && canDeviceRead) await hardware.refetch();
    else if (currentMainTab === 'audit' && canAuditRead) await queryClient.invalidateQueries({ queryKey: ['radius', 'coa-logs'] });
  }, [currentMainTab, canRadiusRead, canDeviceRead, canAuditRead, active, accounting, authentication, hardware, queryClient]);

  const handleCleanup = () => {
    if (!canRadiusWrite || !canRadiusRead) return;
    confirmAction({ title: 'Reconcile stale accounting records?',
      message: 'Close open accounting records with no update for more than 60 minutes. This updates the accounting ledger; it does not send a disconnect request or confirm that the NAS client disconnected.',
      type: 'warning', confirmLabel: 'Reconcile', onConfirm: async () => {
        try { const result = await reconcileStaleSessions(60); showSuccess('Accounting reconciled', `${result.data.count} stale records closed.`);
          await Promise.all([active.refresh(), queryClient.invalidateQueries({ queryKey: ['radius', 'accounting'] })]);
        } catch (error) { showError('Reconciliation failed', error instanceof Error ? error.message : 'Could not reconcile accounting records.'); }
      } });
  };

  const mutateDevice = useCallback(async (device: SessionDevice, remove = false) => {
    if (!canDeviceWrite || hardware.error || deviceInFlight.current.has(device.id)) return;
    deviceInFlight.current.add(device.id); setPendingDevices(new Set(deviceInFlight.current));
    try {
      if (remove) await deleteHotspotDevice(device.id); else await updateHotspotDevice(device.id, { is_blocked: !device.is_blocked });
      showSuccess(remove ? 'Device removed' : 'Authorization updated', device.mac_address);
      await queryClient.invalidateQueries({ queryKey: ['hotspot', 'devices'] });
    } catch (error) { showError('Device update failed', error instanceof Error ? error.message : 'Could not update the device record.'); }
    finally { deviceInFlight.current.delete(device.id); setPendingDevices(new Set(deviceInFlight.current)); }
  }, [canDeviceWrite, hardware.error, queryClient, showSuccess, showError]);
  const removeDevice = useCallback((device: SessionDevice) => {
    if (!canDeviceWrite || hardware.error || deviceInFlight.current.has(device.id)) return;
    confirmAction({ title: 'Remove device from registry?', message: `Block ${device.mac_address} and clean up its RADIUS authorization record. This is not a live-session disconnect confirmation.`,
      type: 'danger', confirmLabel: 'Remove device', onConfirm: () => mutateDevice(device, true) });
  }, [canDeviceWrite, hardware.error, confirmAction, mutateDevice]);

  const loadedRows = currentMainTab === 'active' ? active.sessions.length : currentMainTab === 'history' ? accRecords.length : currentMainTab === 'auth' ? authRecords.length : currentMainTab === 'devices' ? devices.length : auditSnapshot.records.length;
  const canExport = mainTabs.length > 0 && !viewError && !filterPending && !metricsLoading && !isRefreshing && loadedRows > 0;
  const handleExport = async () => {
    if (!canExport || exportInFlight.current) return;
    exportInFlight.current = true; setIsExporting(true);
    try {
      if (currentMainTab === 'active') await exportService.exportSessions({ format: 'csv', activeOnly: true });
      else if (currentMainTab === 'history') downloadSessionCsv('radius-accounting-page.csv', ['Username', 'Session ID', 'NAS', 'Framed IP', 'Start', 'Stop', 'Duration seconds', 'Download bytes', 'Upload bytes', 'Termination cause'],
        accRecords.map((row) => [row.username, row.acctsessionid, row.nasipaddress, row.framedipaddress, row.acctstarttime, row.acctstoptime, row.acctsessiontime, row.acctoutputoctets, row.acctinputoctets, row.acctterminatecause]));
      else if (currentMainTab === 'auth') downloadSessionCsv('radius-authentication-page.csv', ['Username', 'Outcome', 'RADIUS category', 'Recorded reply', 'Timestamp'], authRecords.map((row) => [row.username, authOutcome(row), row.reply_category, row.reply, row.authdate]));
      else if (currentMainTab === 'devices') downloadSessionCsv('hotspot-devices-page.csv', ['MAC', 'Hostname', 'Vendor', 'Identity', 'Authorization', 'Last seen'], devices.map((row) => [row.mac_address, row.hostname, row.vendor, row.identity_username, row.is_blocked ? 'Blocked' : 'Allowed', row.last_seen]));
      else downloadSessionCsv('radius-coa-loaded.csv', ['Request ID', 'Type', 'Status', 'Username', 'NAS', 'Actor', 'Created', 'Updated', 'Latency ms', 'Engine error'], auditSnapshot.records.map((row) => [row.request_id, row.request_type, row.status, row.username, row.nas_ip, row.created_by, row.created_at, row.updated_at, row.latency_ms, row.error_message]));
      showSuccess('Export complete', currentMainTab === 'active' ? 'Server active-session export downloaded (up to 10,000 records; local table search does not limit it).' : `${loadedRows} loaded records exported. Records outside this loaded page/window are not included.`);
    } catch (error) { showError('Export failed', error instanceof Error ? error.message : 'Could not generate the export.'); }
    finally { exportInFlight.current = false; setIsExporting(false); }
  };

  const accountingColumns = useMemo((): Column<AccountingRecord>[] => [
    { header: 'Identity', cell: (row) => <div className="min-w-36"><button type="button" onClick={() => setDetail({ kind: 'history', data: row, observedAt: accounting.dataUpdatedAt })} className="text-left text-xs font-semibold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{row.username}</button><p className="font-mono text-[10px] text-muted-foreground">{row.framedipaddress || 'IP not recorded'}</p></div> },
    { header: 'NAS', cell: (row) => <span className="font-mono text-[11px] text-foreground-secondary">{row.nasipaddress || 'Not recorded'}</span> },
    { header: 'Session timing', cell: (row) => <div className="min-w-36 text-[10px] text-foreground-secondary"><p>{sessionTimestamp(row.acctstarttime)}</p><p className="text-muted-foreground">{row.acctstoptime ? sessionTimestamp(row.acctstoptime) : 'Open accounting record'}</p></div> },
    { header: 'Duration', cell: (row) => <span className="font-mono text-[11px] tabular-nums text-foreground-secondary">{sessionDuration(row.acctsessiontime)}</span> },
    { header: 'Transfer totals', align: 'right', cell: (row) => <div className="whitespace-nowrap font-mono text-[10px] tabular-nums"><p className="text-emerald-400">↓ {sessionBytes(row.acctoutputoctets)}</p><p className="text-sky-400">↑ {sessionBytes(row.acctinputoctets)}</p></div> },
    { header: 'Termination cause', cell: (row) => <span className="text-[11px] text-muted-foreground">{row.acctterminatecause || (row.acctstoptime ? 'Not recorded' : 'Not closed')}</span> },
  ], [accounting.dataUpdatedAt]);
  const authColumns = useMemo((): Column<PostAuthLog>[] => [
    { header: 'Identity', cell: (row) => <button type="button" onClick={() => setDetail({ kind: 'auth', data: row, observedAt: authentication.dataUpdatedAt })} className="text-left text-xs font-semibold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{row.username}</button> },
    { header: 'Outcome', cell: (row) => { const outcome = authOutcome(row); return <span className={`text-[11px] font-semibold ${outcome === 'Accepted' ? 'text-emerald-400' : outcome === 'Rejected' ? 'text-rose-400' : outcome === 'Challenge' ? 'text-amber-400' : 'text-muted-foreground'}`}>{outcome}</span>; } },
    { header: 'Timestamp', cell: (row) => <span className="font-mono text-[10px] text-foreground-secondary">{sessionTimestamp(row.authdate)}</span> },
    { header: 'Recorded reply', cell: (row) => <span className="block max-w-96 truncate text-[11px] text-muted-foreground" title={row.reply}>{row.reply || 'No reply recorded'}</span> },
  ], [authentication.dataUpdatedAt]);
  const deviceColumns = useMemo((): Column<SessionDevice>[] => [
    { header: 'Device', cell: (row) => <div className="min-w-40"><button type="button" onClick={() => setDetail({ kind: 'device', data: row, observedAt: hardware.dataUpdatedAt })} className="text-left text-xs font-semibold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{row.hostname || row.mac_address}</button><p className="font-mono text-[10px] text-muted-foreground">{row.mac_address}</p><p className="text-[10px] text-muted-foreground">{deviceTypeLabels[deviceType(row.device_type)]}{row.is_randomized ? ' · randomized MAC' : ''}</p></div> },
    { header: 'Vendor / OS', cell: (row) => <div className="text-[11px] text-foreground-secondary">{row.vendor || 'Not recorded'}<p className="text-[10px] text-muted-foreground">{row.os?.family || 'OS not recorded'}</p></div> },
    { header: 'Identity', cell: (row) => <span className="text-[11px] text-foreground-secondary">{row.identity_username || 'Not bound'}</span> },
    { header: 'Authorization', cell: (row) => <span className={`text-[11px] font-semibold ${row.is_blocked ? 'text-rose-400' : 'text-foreground-secondary'}`}>{row.is_blocked ? 'Blocked' : 'Allowed'}</span> },
    { header: 'Last seen', cell: (row) => <div className="text-[10px] text-foreground-secondary">{sessionTimestamp(row.last_seen)}<p className="font-mono text-muted-foreground">NAS: {row.last_nas_ip || 'Not recorded'}</p></div> },
    { header: 'Actions', cell: (row) => canDeviceWrite ? <div className="flex items-center gap-1"><Button type="button" variant="outline" size="sm" disabled={!!hardware.error || pendingDevices.has(row.id)} onClick={() => void mutateDevice(row)}>{pendingDevices.has(row.id) ? 'Saving...' : row.is_blocked ? 'Allow access' : 'Block MAC'}</Button><Button type="button" variant="ghost" size="sm" disabled={!!hardware.error || pendingDevices.has(row.id)} aria-label={`Remove device ${row.mac_address}`} onClick={() => removeDevice(row)}><TrashCan size={13} /></Button></div> : <span className="text-[10px] text-muted-foreground">Read only</span> },
  ], [canDeviceWrite, hardware.dataUpdatedAt, hardware.error, pendingDevices, mutateDevice, removeDevice]);

  const accepted = authRecords.filter((row) => authOutcome(row) === 'Accepted').length;
  const rejected = authRecords.filter((row) => authOutcome(row) === 'Rejected').length;
  const sessions = active.sessions;
  const metric = (id: string, title: string, value: string | number, description: string, color: SessionMetric['color'] = 'neutral'): SessionMetric => ({ id, title, value, description, color, icon: <Identification size={16} /> });
  const noSnapshot = !viewUpdatedAt;
  const sessionMetrics: SessionMetric[] = currentMainTab === 'active' ? [
    metric('active', 'Active sessions', active.countsAvailable ? active.counts.active_sessions : 'No data', 'Global accounting count', active.countsAvailable ? 'success' : 'neutral'),
    metric('users', 'Unique users today', active.countsAvailable ? active.counts.unique_users_today : 'No data', 'Global 24h identity count'),
    metric('download', 'Loaded download', active.sessionsAvailable ? sessionBytes(recordedTotal(sessions, 'acct_output_octets')) : 'No data', 'Known output counters on loaded rows', 'success'),
    metric('upload', 'Loaded upload', active.sessionsAvailable ? sessionBytes(recordedTotal(sessions, 'acct_input_octets')) : 'No data', 'Known input counters on loaded rows', 'info'),
  ] : currentMainTab === 'history' ? [
    metric('total', 'Matching records', noSnapshot ? 'No data' : accTotal.toLocaleString(), 'Server total for the current filters'),
    metric('download', 'Page download', noSnapshot ? 'No data' : sessionBytes(recordedTotal(accRecords, 'acctoutputoctets')), 'Known counters on this accounting page', 'success'),
    metric('upload', 'Page upload', noSnapshot ? 'No data' : sessionBytes(recordedTotal(accRecords, 'acctinputoctets')), 'Known counters on this accounting page', 'info'),
    metric('duration', 'Page session time', noSnapshot ? 'No data' : sessionDuration(recordedTotal(accRecords, 'acctsessiontime')), 'Known recorded durations on this page'),
  ] : currentMainTab === 'auth' ? [
    metric('total', 'Matching attempts', noSnapshot ? 'No data' : authTotal.toLocaleString(), 'Server total for the current filters'),
    metric('accept', 'Page accepts', noSnapshot ? 'No data' : accepted, 'Current loaded authentication page', 'success'),
    metric('reject', 'Page rejects', noSnapshot ? 'No data' : rejected, 'Challenges/unknown replies excluded', 'danger'),
    metric('rate', 'Page rejection rate', accepted + rejected ? `${Math.round(rejected / (accepted + rejected) * 100)}%` : 'No decisions', 'Accept/reject decisions on this page'),
  ] : [
    metric('total', 'Matching devices', noSnapshot ? 'No data' : devicesTotal.toLocaleString(), 'Server total for the current search'),
    metric('blocked', 'Page blocked', noSnapshot ? 'No data' : devices.filter((row) => row.is_blocked).length, 'Loaded authorization records', 'danger'),
    metric('randomized', 'Page randomized MACs', noSnapshot ? 'No data' : devices.filter((row) => row.is_randomized).length, 'Loaded hardware classifications'),
    metric('unknown', 'Page unknown types', noSnapshot ? 'No data' : devices.filter((row) => deviceType(row.device_type) === 'unknown').length, 'Unsupported classifications stay neutral'),
  ];
  const controlClass = 'h-9 min-w-0 border border-border bg-surface-1 px-3 text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  const logParams = currentMainTab === 'history' ? accParams : authParams;
  const changeLogFilter = (key: keyof LogParams, value: string | number) => {
    if (currentMainTab === 'history') setAccParams((previous) => ({ ...previous, [key]: value, offset: 0 }));
    else setAuthParams((previous) => ({ ...previous, [key]: value, offset: 0 }));
  };
  const canInspect = detail?.kind === 'coa' ? canAuditRead : detail?.kind === 'device' ? canDeviceRead : canRadiusRead;
  return <div data-testid="radius-sessions-page" className="session-workspace flex min-h-screen flex-col gap-0 bg-surface-0 font-sans text-foreground-secondary">
    <SessionControlHeader onRefresh={() => void handleRefresh()} onCleanup={handleCleanup} onExport={() => void handleExport()}
      isRefreshing={isRefreshing || filterPending} isExporting={isExporting} canExport={canExport}
      exportLabel={currentMainTab === 'active' ? 'Export active sessions' : 'Export loaded records'}
      exportDescription={currentMainTab === 'active' ? 'Server CSV export, up to 10,000 active records; local table search does not limit it' : 'Export only the current loaded page or audit window'}
      lastSyncTime={viewUpdatedAt ? new Date(viewUpdatedAt) : undefined} activeSessionCount={active.countsAvailable ? active.counts.active_sessions : undefined}
      showActiveCount={canRadiusRead} dataState={dataState} scopeLabel={VIEW_LABELS[currentMainTab]} showCleanup={currentMainTab === 'active' && canRadiusWrite && canRadiusRead} />
    <div role="region" aria-label="Session and audit workspace" className="flex flex-1 flex-col bg-surface-0">
      {mainTabs.length > 0 && currentMainTab !== 'audit' && <section className="border-b border-border"><SessionObservabilityGrid loading={metricsLoading || filterPending} metrics={sessionMetrics} /></section>}
      <div data-ui-contract="session-control-strip" className="flex flex-col bg-surface-0">
        <NasTabBar tabs={mainTabs} activeTab={currentMainTab} onChange={(value) => setMainTab(value as MainTab)} label="Session views" idPrefix="session" disabled={isExporting} />
        {mainTabs.length > 0 && currentMainTab !== 'active' && currentMainTab !== 'audit' && <div className="flex flex-wrap items-end gap-2 border-b border-border px-4 py-3">
          <label className="flex min-w-0 flex-1 basis-52 flex-col gap-1 text-[10px] text-muted-foreground"><span>{currentMainTab === 'devices' ? 'Device search' : 'Exact username'}</span>
            <div className="relative"><Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" /><input type="text" className={`${controlClass} w-full pl-8`} aria-label={currentMainTab === 'devices' ? 'Search hotspot devices' : 'Search session logs by username'} placeholder={currentMainTab === 'devices' ? 'Hostname, MAC, or identity' : 'Username'} value={currentMainTab === 'devices' ? deviceParams.q : logParams.username} onChange={(event) => currentMainTab === 'devices' ? setDeviceParams((previous) => ({ ...previous, q: event.target.value, offset: 0 })) : changeLogFilter('username', event.target.value)} /></div>
          </label>
          {currentMainTab === 'history' && <label className="flex min-w-0 basis-40 flex-col gap-1 text-[10px] text-muted-foreground">NAS IP address<input type="text" aria-label="Filter session logs by NAS" className={controlClass} placeholder="NAS IP address" value={accParams.nas_ip} onChange={(event) => changeLogFilter('nas_ip', event.target.value)} /></label>}
          {currentMainTab === 'auth' && <select aria-label="Filter authentication result" className={controlClass} value={authParams.reply} onChange={(event) => setAuthParams((previous) => ({ ...previous, reply: event.target.value as ReplyFilter, offset: 0 }))}><option value="">All outcomes</option><option value="accept">Access-Accept (exact)</option><option value="reject">Access-Reject (exact)</option><option value="challenge">Access-Challenge (exact)</option></select>}
          <select aria-label="Records per page" className={controlClass} value={currentMainTab === 'devices' ? deviceParams.limit : logParams.limit} onChange={(event) => currentMainTab === 'devices' ? setDeviceParams((previous) => ({ ...previous, limit: Number(event.target.value), offset: 0 })) : changeLogFilter('limit', Number(event.target.value))}>{[25, 50, 100].map((value) => <option key={value} value={value}>{value} / page</option>)}</select>
          <Button type="button" size="sm" variant="outline" onClick={() => { if (currentMainTab === 'history') setAccParams(INITIAL_LOG_PARAMS); else if (currentMainTab === 'auth') setAuthParams({ ...INITIAL_LOG_PARAMS, reply: '' }); else setDeviceParams({ q: '', limit: 50, offset: 0 }); }}>Reset filters</Button>
        </div>}
      </div>
      <div data-ui-contract="session-workspace" id={`session-panel-${currentMainTab}`} role="tabpanel" aria-labelledby={`session-tab-${currentMainTab}`} tabIndex={0} className="flex flex-1 flex-col bg-surface-0 focus-visible:outline-none">
        {mainTabs.length === 0 ? <div role="alert" className="m-4 border border-border bg-surface-1 p-4 text-[11px] text-foreground-secondary">You do not have permission to view Session Center data.</div> : <>
          <header className="space-y-1 border-b border-border px-4 py-3"><h2 className="text-sm font-semibold text-foreground">{VIEW_LABELS[currentMainTab]}</h2><p className="text-[11px] leading-relaxed text-muted-foreground">{VIEW_DESCRIPTIONS[currentMainTab]}</p></header>
          {viewError && currentMainTab !== 'active' && currentMainTab !== 'audit' && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[11px] text-foreground-secondary"><span>Unable to load {VIEW_LABELS[currentMainTab].toLowerCase()}. {loadedRows ? 'Showing the last successful snapshot.' : 'No verified snapshot is available.'}</span><Button type="button" size="sm" variant="outline" isLoading={isRefreshing} onClick={() => void handleRefresh()}>{currentMainTab === 'history' ? 'Retry session history' : currentMainTab === 'auth' ? 'Retry authentication logs' : 'Retry hotspot devices'}</Button></div>}
          {currentMainTab === 'active' && <SessionMonitor title="Loaded session snapshot" sessions={sessions} loading={active.loading} error={active.sessionsError} activeSessionCount={active.countsAvailable ? active.counts.active_sessions : undefined} canWrite={canRadiusWrite} handleDisconnect={active.handleDisconnect} handleDisconnectMany={active.handleDisconnectMany} handleBoost={active.handleBoost} onInspect={(data) => setDetail({ kind: 'active', data, observedAt: active.lastUpdatedAt })} onRetry={active.refresh} />}
          {currentMainTab === 'audit' && <CoAAuditLog managedRefresh onSnapshotChange={setAuditSnapshot} />}
          {(!viewError || loadedRows > 0) && currentMainTab === 'history' && <DataTable title="Accounting records" data={accRecords} columns={accountingColumns} loading={accounting.isLoading || filterPending} totalCount={accTotal} page={Math.floor(accParams.offset / accParams.limit) + 1} pageSize={accParams.limit} onPageChange={(page) => setAccParams((previous) => ({ ...previous, offset: (page - 1) * previous.limit }))} minRows={0} borderless emptyTitle="No accounting records match these filters" />}
          {(!viewError || loadedRows > 0) && currentMainTab === 'auth' && <DataTable title="Authentication events" data={authRecords} columns={authColumns} loading={authentication.isLoading || filterPending} totalCount={authTotal} page={Math.floor(authParams.offset / authParams.limit) + 1} pageSize={authParams.limit} onPageChange={(page) => setAuthParams((previous) => ({ ...previous, offset: (page - 1) * previous.limit }))} minRows={0} borderless emptyTitle="No authentication events match these filters" />}
          {(!viewError || loadedRows > 0) && currentMainTab === 'devices' && <DataTable title="Device authorization registry" data={devices} columns={deviceColumns} loading={hardware.isLoading || filterPending} totalCount={devicesTotal} page={Math.floor(deviceParams.offset / deviceParams.limit) + 1} pageSize={deviceParams.limit} onPageChange={(page) => setDeviceParams((previous) => ({ ...previous, offset: (page - 1) * previous.limit }))} minRows={0} borderless emptyTitle="No devices match this search" />}
        </>}
      </div>
    </div>
    <SessionRecordDialog record={canInspect ? detail : null} onClose={() => setDetail(null)} />
  </div>;
}
