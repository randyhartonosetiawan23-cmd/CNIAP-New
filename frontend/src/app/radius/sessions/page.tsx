'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SessionMonitor } from '@/components/features/radius/SessionMonitor';
import { CoAAuditLog, type CoAAuditSnapshot } from '@/components/features/radius/CoAAuditLog';
import { SessionControlHeader } from '@/components/features/radius/sessions/SessionControlHeader';
import { SessionObservabilityGrid, type SessionMetric } from '@/components/features/radius/sessions/SessionObservabilityGrid';
import { SessionRecordDialog } from '@/components/features/radius/sessions/SessionRecordDialog';
import { authOutcome, deviceType, deviceTypeLabels, downloadSessionCsv, recordedTotal, sessionBytes, sessionDuration, sessionTimestamp,
  type SessionDevice, type SessionRecord, type SessionDataState } from '@/components/features/radius/sessions/session-utils';
import { SessionViewNavigation, SessionWorkspacePanel } from '@/components/features/radius/sessions/SessionViewNavigation';
import { SessionFilterInput, SessionFilterSelect, SessionTableToolbar } from '@/components/features/radius/sessions/SessionTableToolbar';
import { SessionGatewayCell, SessionIdentityCell, SessionStatusBadge, SessionTimeCell, SessionTransferCell } from '@/components/features/radius/sessions/SessionTableCells';
import { sessionTableFooter } from '@/components/features/radius/sessions/SessionTableFooter';
import { ApiError } from '@/lib/api-client';
import { useActiveSessions } from '@/hooks/useActiveSessions';
import { useOperationalRefresh } from '@/hooks/useOperationalQuery';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { getAccountingRecords, getAuthLogs, reconcileStaleSessions, type AccountingRecord, type PostAuthLog } from '@/services/radius-api';
import { getHotspotDevices, updateHotspotDevice } from '@/services/hotspot-api';
import exportService from '@/services/export-api';
import { Button } from '@/components/ui/Button';
import { OperationalTable as DataTable, type Column } from '@/components/features/radius/operations/OperationalTable';
import { ConnectionTwoWay, Time, Identification, Laptop, Download, Upload, UserMultiple, Filter } from '@/lib/icons/carbon';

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
  const refreshAudit = useOperationalRefresh('coa-audit', 'audit:read');
  const [mainTab, setMainTab] = useState<MainTab>('active');
  const [accParams, setAccParams] = useState<LogParams>(INITIAL_LOG_PARAMS);
  const [authParams, setAuthParams] = useState<LogParams & { reply: ReplyFilter }>({ ...INITIAL_LOG_PARAMS, reply: '' });
  const [deviceParams, setDeviceParams] = useState({ q: '', limit: 50, offset: 0 });
  const [filterOpen, setFilterOpen] = useState(false);
  const [deviceAuthorization, setDeviceAuthorization] = useState('all');
  const [deviceClassification, setDeviceClassification] = useState('all');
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
      { id: 'active' as const, label: 'Active sessions', icon: <ConnectionTwoWay size={14} /> },
      { id: 'history' as const, label: 'Session history', icon: <Time size={14} /> },
      { id: 'auth' as const, label: 'Authentication logs', icon: <Identification size={14} /> },
    ] : []),
    ...(canAuditRead ? [{ id: 'audit' as const, label: 'CoA actions audit', icon: <Time size={14} /> }] : []),
    ...(canDeviceRead ? [{ id: 'devices' as const, label: 'Hotspot devices', icon: <Laptop size={14} /> }] : []),
  ];
  const currentMainTab = mainTabs.some((tab) => tab.id === mainTab) ? mainTab : mainTabs[0]?.id ?? 'active';
  const restoreNavigationFocus = useRef(false);
  useLayoutEffect(() => {
    if (!restoreNavigationFocus.current) return;
    document.getElementById(`session-tab-${currentMainTab}`)?.focus();
    restoreNavigationFocus.current = false;
  }, [currentMainTab]);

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
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  });
  const accRecords = accounting.data?.items ?? EMPTY_ACCOUNTING;
  const authRecords = authentication.data?.items ?? EMPTY_AUTH;
  const devices: SessionDevice[] = hardware.data?.items ?? EMPTY_DEVICES;
  const deviceEndpointUnavailable = hardware.error instanceof ApiError && hardware.error.status === 404;
  const visibleDevices = devices.filter((device) => (deviceAuthorization === 'all' || (deviceAuthorization === 'blocked' ? device.is_blocked : !device.is_blocked)) && (deviceClassification === 'all' || deviceType(device.device_type) === deviceClassification));
  const accTotal = accounting.data?.total ?? 0;
  const authTotal = authentication.data?.total ?? 0;
  const devicesTotal = hardware.data?.total ?? 0;
  const filterPending = currentMainTab === 'history' ? accParams !== accQueryParams : currentMainTab === 'auth' ? authParams !== authQueryParams : currentMainTab === 'devices' ? deviceParams !== deviceQueryParams : false;
  const viewError = currentMainTab === 'active' ? active.error : currentMainTab === 'history' ? accounting.error : currentMainTab === 'auth' ? authentication.error : currentMainTab === 'devices' ? hardware.error : auditSnapshot.error;
  const viewUpdatedAt = currentMainTab === 'active' ? active.lastUpdatedAt : currentMainTab === 'history' ? accounting.dataUpdatedAt : currentMainTab === 'auth' ? authentication.dataUpdatedAt : currentMainTab === 'devices' ? hardware.dataUpdatedAt : auditSnapshot.updatedAt;
  const metricsLoading = currentMainTab === 'active' ? active.loading : currentMainTab === 'history' ? accounting.isLoading : currentMainTab === 'auth' ? authentication.isLoading : currentMainTab === 'devices' ? hardware.isLoading : auditSnapshot.fetching;
  const isRefreshing = currentMainTab === 'active' ? active.isRefreshing : currentMainTab === 'history' ? accounting.isFetching : currentMainTab === 'auth' ? authentication.isFetching : currentMainTab === 'devices' ? hardware.isFetching : auditSnapshot.fetching;
  useEffect(() => {
    if (filterPending || isRefreshing || viewError) return;
    const response = currentMainTab === 'history' ? accounting.data : currentMainTab === 'auth' ? authentication.data : currentMainTab === 'devices' ? hardware.data : undefined;
    if (!response) return;
    const params = currentMainTab === 'history' ? accQueryParams : currentMainTab === 'auth' ? authQueryParams : deviceQueryParams;
    const offset = Math.max(0, Math.ceil(response.total / params.limit) - 1) * params.limit;
    if (params.offset <= offset) return;
    // The target page may have a fresh but now obsolete cached total. Mark only
    // that page stale before changing the key so the recovered page is refetched.
    let cancelled = false;
    const recover = async () => {
      if (currentMainTab === 'history') {
        const next = { ...accQueryParams, offset };
        await queryClient.invalidateQueries({ queryKey: ['radius', 'accounting', next], exact: true, refetchType: 'none' });
        if (!cancelled) setAccParams((previous) => previous === accQueryParams ? next : previous);
      } else if (currentMainTab === 'auth') {
        const next = { ...authQueryParams, offset };
        await queryClient.invalidateQueries({ queryKey: ['radius', 'authentication-logs', next], exact: true, refetchType: 'none' });
        if (!cancelled) setAuthParams((previous) => previous === authQueryParams ? next : previous);
      } else {
        const next = { ...deviceQueryParams, offset };
        await queryClient.invalidateQueries({ queryKey: ['hotspot', 'devices', next], exact: true, refetchType: 'none' });
        if (!cancelled) setDeviceParams((previous) => previous === deviceQueryParams ? next : previous);
      }
    };
    void recover();
    return () => { cancelled = true; };
  }, [currentMainTab, accounting.data, authentication.data, hardware.data, accQueryParams, authQueryParams, deviceQueryParams, queryClient, filterPending, isRefreshing, viewError]);
  const dataState: SessionDataState = viewError ? 'error' : metricsLoading || filterPending ? 'loading' : viewUpdatedAt ? 'ready' : 'idle';

  const handleRefresh = useCallback(async () => {
    if (currentMainTab === 'active' && canRadiusRead) await active.refresh();
    else if (currentMainTab === 'history' && canRadiusRead) await accounting.refetch();
    else if (currentMainTab === 'auth' && canRadiusRead) await authentication.refetch();
    else if (currentMainTab === 'devices' && canDeviceRead) await hardware.refetch();
    else if (currentMainTab === 'audit' && canAuditRead) await refreshAudit();
  }, [currentMainTab, canRadiusRead, canDeviceRead, canAuditRead, active, accounting, authentication, hardware, refreshAudit]);

  const handleCleanup = () => {
    if (!canRadiusWrite || !canRadiusRead) return;
    confirmAction({ title: 'Reconcile stale accounting records?',
      message: 'Close open accounting records with no update for more than 60 minutes. This updates the accounting ledger; it does not send a disconnect request or confirm that the NAS client disconnected.',
      type: 'warning', confirmLabel: 'Reconcile', onConfirm: async () => {
        try { const result = await reconcileStaleSessions(60); showSuccess('Accounting reconciled', `${result.count} stale records closed.`);
          await Promise.all([active.refresh(), queryClient.invalidateQueries({ queryKey: ['radius', 'accounting'] })]);
        } catch (error) { showError('Reconciliation failed', error instanceof Error ? error.message : 'Could not reconcile accounting records.'); }
      } });
  };

  const mutateDevice = useCallback(async (device: SessionDevice) => {
    if (!canDeviceWrite || hardware.error || deviceInFlight.current.has(device.id)) return;
    deviceInFlight.current.add(device.id); setPendingDevices(new Set(deviceInFlight.current));
    try {
      await updateHotspotDevice(device.id, { is_blocked: !device.is_blocked });
      showSuccess('Authorization updated', `${device.mac_address}: ${device.is_blocked ? 'MAC access allowed' : 'MAC access blocked and auto-login revoked'}.`);
      await queryClient.invalidateQueries({ queryKey: ['hotspot', 'devices'] });
    } catch (error) { showError('Device update failed', error instanceof Error ? error.message : 'Could not update the device record.'); }
    finally { deviceInFlight.current.delete(device.id); setPendingDevices(new Set(deviceInFlight.current)); }
  }, [canDeviceWrite, hardware.error, queryClient, showSuccess, showError]);

  const loadedRows = currentMainTab === 'active' ? active.sessions.length : currentMainTab === 'history' ? accRecords.length : currentMainTab === 'auth' ? authRecords.length : currentMainTab === 'devices' ? visibleDevices.length : auditSnapshot.records.length;
  const canExport = mainTabs.length > 0 && !viewError && !filterPending && !metricsLoading && !isRefreshing && loadedRows > 0;
  const handleExport = async () => {
    if (!canExport || exportInFlight.current) return;
    exportInFlight.current = true; setIsExporting(true);
    try {
      if (currentMainTab === 'active') await exportService.exportSessions({ format: 'csv', activeOnly: true });
      else if (currentMainTab === 'history') downloadSessionCsv('radius-accounting-page.csv', ['Username', 'Session ID', 'NAS', 'Framed IP', 'Start', 'Stop', 'Duration seconds', 'Download bytes', 'Upload bytes', 'Termination cause'],
        accRecords.map((row) => [row.username, row.acctsessionid, row.nasipaddress, row.framedipaddress, row.acctstarttime, row.acctstoptime, row.acctsessiontime, row.acctoutputoctets, row.acctinputoctets, row.acctterminatecause]));
      else if (currentMainTab === 'auth') downloadSessionCsv('radius-authentication-page.csv', ['Username', 'Outcome', 'RADIUS category', 'Recorded reply', 'Timestamp'], authRecords.map((row) => [row.username, authOutcome(row), row.reply_category, row.reply, row.authdate]));
      else if (currentMainTab === 'devices') downloadSessionCsv('hotspot-devices-page.csv', ['MAC', 'Hostname', 'Vendor', 'Identity', 'Authorization', 'Last seen'], visibleDevices.map((row) => [row.mac_address, row.hostname, row.vendor, row.identity_username, row.is_blocked ? 'Blocked' : 'Allowed', row.last_seen]));
      else downloadSessionCsv('radius-coa-loaded.csv', ['Request ID', 'Type', 'Status', 'Username', 'NAS', 'Actor', 'Created', 'Updated', 'Latency ms', 'Engine error'], auditSnapshot.records.map((row) => [row.request_id, row.request_type, row.status, row.username, row.nas_ip, row.created_by, row.created_at, row.updated_at, row.latency_ms, row.error_message]));
      showSuccess('Export complete', currentMainTab === 'active' ? 'Server active-session export downloaded (up to 10,000 records; local search and filters do not limit it).' : `${loadedRows} loaded records exported. Records outside this loaded page/window are not included.`);
    } catch (error) { showError('Export failed', error instanceof Error ? error.message : 'Could not generate the export.'); }
    finally { exportInFlight.current = false; setIsExporting(false); }
  };

  const accountingColumns = useMemo((): Column<AccountingRecord>[] => [
    { header: 'Identity', accessorKey: 'username', sortable: true, cell: (row) => <SessionIdentityCell name={row.username} address={row.framedipaddress} onInspect={() => setDetail({ kind: 'history', data: row, observedAt: accounting.dataUpdatedAt })} /> },
    { header: 'NAS gateway', accessorKey: 'nasipaddress', sortable: true, cell: (row) => <SessionGatewayCell address={row.nasipaddress} sessionId={row.acctsessionid} /> },
    { header: 'Session time', accessorKey: 'acctsessiontime', sortable: true, cell: (row) => <SessionTimeCell duration={row.acctsessiontime} start={row.acctstarttime} stop={row.acctstoptime} history /> },
    { header: 'Transfer totals', align: 'right', cell: (row) => <SessionTransferCell download={row.acctoutputoctets} upload={row.acctinputoctets} /> },
    { header: 'Termination cause', cell: (row) => <span className="text-[11px] text-muted-foreground">{row.acctterminatecause || (row.acctstoptime ? 'Not recorded' : 'Not closed')}</span> },
  ], [accounting.dataUpdatedAt]);
  const authColumns = useMemo((): Column<PostAuthLog>[] => [
    { header: 'Identity', accessorKey: 'username', sortable: true, cell: (row) => <SessionIdentityCell name={row.username} onInspect={() => setDetail({ kind: 'auth', data: row, observedAt: authentication.dataUpdatedAt })} /> },
    { header: 'Outcome', cell: (row) => { const outcome = authOutcome(row); return <SessionStatusBadge label={outcome} tone={outcome === 'Accepted' ? 'success' : outcome === 'Rejected' ? 'danger' : outcome === 'Challenge' ? 'warning' : 'neutral'} />; } },
    { header: 'Timestamp', accessorKey: 'authdate', sortable: true, cell: (row) => <span className="font-mono text-[11px] text-foreground-secondary">{sessionTimestamp(row.authdate)}</span> },
    { header: 'Recorded reply', cell: (row) => <span className="block max-w-96 truncate text-[11px] text-muted-foreground" title={row.reply}>{row.reply || 'No reply recorded'}</span> },
  ], [authentication.dataUpdatedAt]);
  const deviceColumns = useMemo((): Column<SessionDevice>[] => [
    { header: 'Identity', accessorKey: 'hostname', sortable: true, cell: (row) => <div><SessionIdentityCell name={row.hostname || row.mac_address} address={row.mac_address} onInspect={() => setDetail({ kind: 'device', data: row, observedAt: hardware.dataUpdatedAt })} /><p className="text-[10px] text-muted-foreground">{deviceTypeLabels[deviceType(row.device_type)]}{row.is_randomized ? ' · randomized MAC' : ''}</p></div> },
    { header: 'Vendor / OS', cell: (row) => <div className="text-[11px] text-foreground-secondary">{row.vendor || 'Not recorded'}<p className="text-[10px] text-muted-foreground">{row.os?.family || 'OS not recorded'}</p></div> },
    { header: 'Bound user', accessorKey: 'identity_username', sortable: true, cell: (row) => <span className="text-[12px] text-foreground-secondary">{row.identity_username || 'Not bound'}</span> },
    { header: 'Authorization', cell: (row) => <SessionStatusBadge label={row.is_blocked ? 'Blocked' : 'Allowed'} tone={row.is_blocked ? 'danger' : 'success'} title="MAC authorization state; not a live connectivity signal" /> },
    { header: 'Last seen', cell: (row) => <div className="text-[10px] text-foreground-secondary">{sessionTimestamp(row.last_seen)}<p className="font-mono text-muted-foreground">Last IP: {row.last_nas_ip || 'Not recorded'}</p></div> },
    { header: 'Actions', cell: (row) => canDeviceWrite ? <Button type="button" variant="outline" size="sm" title={row.is_blocked ? 'Restore MAC authorization and auto-login' : 'Block MAC authorization and revoke auto-login; the registry record remains'} disabled={!!hardware.error || pendingDevices.has(row.id)} onClick={() => void mutateDevice(row)}>{pendingDevices.has(row.id) ? 'Saving...' : row.is_blocked ? 'Allow access' : 'Block MAC'}</Button> : <span className="text-[10px] text-muted-foreground">Read only</span> },
  ], [canDeviceWrite, hardware.dataUpdatedAt, hardware.error, pendingDevices, mutateDevice]);

  const accepted = authRecords.filter((row) => authOutcome(row) === 'Accepted').length;
  const rejected = authRecords.filter((row) => authOutcome(row) === 'Rejected').length;
  const sessions = active.sessions;
  const metric = (id: string, title: string, value: string | number, description: string, color: SessionMetric['color'] = 'neutral'): SessionMetric => {
    const Icon = id === 'download' ? Download : id === 'upload' ? Upload : id === 'active' ? ConnectionTwoWay : id === 'users' ? UserMultiple : id === 'duration' ? Time : currentMainTab === 'devices' ? Laptop : Identification;
    return { id, title, value, description, color: noSnapshot ? 'neutral' : color, icon: <Icon size={16} /> };
  };
  const noSnapshot = !viewUpdatedAt;
  const sessionMetrics: SessionMetric[] = currentMainTab === 'active' ? [
    metric('active', 'Active sessions', active.countsAvailable ? active.counts.active_sessions : 'No data', 'Global accounting count', active.countsAvailable ? 'success' : 'neutral'),
    metric('users', 'Unique users today', active.countsAvailable ? active.counts.unique_users_today : 'No data', 'Global 24h identity count'),
    metric('download', 'Loaded download', active.sessionsAvailable ? sessionBytes(recordedTotal(sessions, 'acct_output_octets')) : 'No data', 'Loaded counters', 'success'),
    metric('upload', 'Loaded upload', active.sessionsAvailable ? sessionBytes(recordedTotal(sessions, 'acct_input_octets')) : 'No data', 'Loaded counters', 'info'),
  ] : currentMainTab === 'history' ? [
    metric('total', 'Matching records', noSnapshot ? 'No data' : accTotal.toLocaleString(), 'Server-filtered total'),
    metric('download', 'Page download', noSnapshot ? 'No data' : sessionBytes(recordedTotal(accRecords, 'acctoutputoctets')), 'Recorded counters', 'success'),
    metric('upload', 'Page upload', noSnapshot ? 'No data' : sessionBytes(recordedTotal(accRecords, 'acctinputoctets')), 'Recorded counters', 'info'),
    metric('duration', 'Page session time', noSnapshot ? 'No data' : sessionDuration(recordedTotal(accRecords, 'acctsessiontime')), 'Recorded durations'),
  ] : currentMainTab === 'auth' ? [
    metric('total', 'Matching attempts', noSnapshot ? 'No data' : authTotal.toLocaleString(), 'Server-filtered total'),
    metric('accept', 'Page accepts', noSnapshot ? 'No data' : accepted, 'Loaded page', 'success'),
    metric('reject', 'Page rejects', noSnapshot ? 'No data' : rejected, 'Reject decisions only', 'danger'),
    metric('rate', 'Page rejection rate', accepted + rejected ? `${Math.round(rejected / (accepted + rejected) * 100)}%` : 'No decisions', 'Accept/reject decisions'),
  ] : currentMainTab === 'audit' ? [
    metric('total', 'Loaded requests', noSnapshot ? 'No data' : auditSnapshot.records.length, 'Current audit window'),
    metric('accept', 'Successful requests', noSnapshot ? 'No data' : auditSnapshot.records.filter((row) => row.status === 'success').length, 'Recorded NAS outcomes', 'success'),
    metric('pending', 'Pending / sent', noSnapshot ? 'No data' : auditSnapshot.records.filter((row) => row.status === 'pending' || row.status === 'sent').length, 'Outcome not yet confirmed'),
    metric('reject', 'Failed requests', noSnapshot ? 'No data' : auditSnapshot.records.filter((row) => row.status === 'failed' || row.status === 'timeout').length, 'Current audit window', 'danger'),
  ] : [
    metric('total', 'Matching devices', noSnapshot ? 'No data' : devicesTotal.toLocaleString(), 'Server-filtered total'),
    metric('blocked', 'Page blocked', noSnapshot ? 'No data' : devices.filter((row) => row.is_blocked).length, 'Loaded page', 'danger'),
    metric('randomized', 'Randomized MACs', noSnapshot ? 'No data' : devices.filter((row) => row.is_randomized).length, 'Loaded classifications'),
    metric('unknown', 'Unknown types', noSnapshot ? 'No data' : devices.filter((row) => deviceType(row.device_type) === 'unknown').length, 'Loaded classifications'),
  ];
  const logParams = currentMainTab === 'history' ? accParams : authParams;
  const changeLogFilter = (key: keyof LogParams, value: string | number) => {
    if (currentMainTab === 'history') setAccParams((previous) => ({ ...previous, [key]: value, offset: 0 }));
    else setAuthParams((previous) => ({ ...previous, [key]: value, offset: 0 }));
  };
  const canInspect = detail?.kind === 'coa' ? canAuditRead : detail?.kind === 'device' ? canDeviceRead : canRadiusRead;
  const advancedCount = currentMainTab === 'history' ? Number(!!accParams.nas_ip.trim()) : currentMainTab === 'auth' ? Number(!!authParams.reply) : Number(deviceAuthorization !== 'all') + Number(deviceClassification !== 'all');
  const searchValue = currentMainTab === 'devices' ? deviceParams.q : logParams.username;
  const hasFilters = advancedCount > 0 || !!searchValue.trim();
  const resetViewFilters = () => {
    if (currentMainTab === 'history') setAccParams(INITIAL_LOG_PARAMS);
    else if (currentMainTab === 'auth') setAuthParams({ ...INITIAL_LOG_PARAMS, reply: '' });
    else { setDeviceParams({ q: '', limit: 50, offset: 0 }); setDeviceAuthorization('all'); setDeviceClassification('all'); }
  };
  const changePage = (page: number) => {
    if (currentMainTab === 'history') setAccParams((previous) => ({ ...previous, offset: (page - 1) * previous.limit }));
    else if (currentMainTab === 'auth') setAuthParams((previous) => ({ ...previous, offset: (page - 1) * previous.limit }));
    else setDeviceParams((previous) => ({ ...previous, offset: (page - 1) * previous.limit }));
  };
  const changePageSize = (limit: number) => {
    if (currentMainTab === 'history') setAccParams((previous) => ({ ...previous, limit, offset: 0 }));
    else if (currentMainTab === 'auth') setAuthParams((previous) => ({ ...previous, limit, offset: 0 }));
    else setDeviceParams((previous) => ({ ...previous, limit, offset: 0 }));
  };
  const toolbarSummary = deviceEndpointUnavailable ? 'Collection endpoint unavailable' : viewUpdatedAt ? `${loadedRows} visible · ${currentMainTab === 'devices' ? devices.length : loadedRows} loaded` : 'Snapshot unavailable';
  const filterRecovery = hasFilters ? <Button type="button" size="sm" onClick={resetViewFilters}>Clear filters</Button> : undefined;
  const emptyIcon = hasFilters ? <Filter size={28} className="text-border-strong" /> : <Identification size={28} className="text-border-strong" />;
  const navigation = mainTabs.length ? <SessionViewNavigation tabs={mainTabs} activeTab={currentMainTab} disabled={isExporting}
    onChange={(value) => { restoreNavigationFocus.current = true; setMainTab(value as MainTab); }} /> : null;
  return <div data-testid="radius-sessions-page" className="session-workspace flex min-h-screen flex-col gap-0 bg-surface-0 font-sans text-foreground-secondary">
    <SessionControlHeader onRefresh={() => void handleRefresh()} onCleanup={handleCleanup} onExport={() => void handleExport()}
      isRefreshing={isRefreshing || filterPending} isExporting={isExporting} canExport={canExport}
      exportLabel={currentMainTab === 'active' ? 'Export active sessions' : 'Export loaded records'}
      exportDescription={currentMainTab === 'active' ? 'Server CSV export, up to 10,000 active records; local search and filters do not limit it' : 'Export only the current loaded page or audit window'}
      lastSyncTime={viewUpdatedAt ? new Date(viewUpdatedAt) : undefined} activeSessionCount={active.countsAvailable ? active.counts.active_sessions : undefined}
      showActiveCount={false} dataState={dataState} scopeLabel={VIEW_LABELS[currentMainTab]} showCleanup={currentMainTab === 'active' && canRadiusWrite && canRadiusRead} />
    <div role="region" aria-label="Session and audit workspace" className="flex flex-1 flex-col bg-surface-0">
      {mainTabs.length > 0 && !(currentMainTab === 'devices' && deviceEndpointUnavailable) && <section className="border-b border-border bg-surface-0"><SessionObservabilityGrid loading={metricsLoading || filterPending} metrics={sessionMetrics} /></section>}
      <div data-ui-contract="session-control-strip" className="flex flex-1 flex-col bg-surface-0">
        {mainTabs.length === 0 ? <div role="alert" className="m-4 border border-border bg-surface-1 p-4 text-[11px] text-foreground-secondary">You do not have permission to view Session Center data.</div> : <>
          {currentMainTab === 'active' && <SessionMonitor title="Active sessions" sessions={sessions} loading={active.loading} error={active.sessionsError} activeSessionCount={active.countsAvailable ? active.counts.active_sessions : undefined} canWrite={canRadiusWrite} handleDisconnect={active.handleDisconnect} handleDisconnectMany={active.handleDisconnectMany} handleBoost={active.handleBoost} onInspect={(data) => setDetail({ kind: 'active', data, observedAt: active.lastUpdatedAt })} onRetry={active.refresh}
            navigation={navigation} panelId="session-panel-active" panelLabelId="session-tab-active" />}
          {currentMainTab === 'audit' && <CoAAuditLog managedRefresh onSnapshotChange={setAuditSnapshot} navigation={navigation} panelId="session-panel-audit" panelLabelId="session-tab-audit" />}
          {currentMainTab !== 'active' && currentMainTab !== 'audit' && <>
          <SessionTableToolbar title={VIEW_LABELS[currentMainTab]} summary={toolbarSummary}
            search={searchValue} searchLabel={currentMainTab === 'devices' ? 'Search hotspot devices' : 'Search session logs by username'} placeholder={currentMainTab === 'devices' ? 'Search device name, MAC, or identity...' : 'Exact username...'}
            onSearch={(value) => currentMainTab === 'devices' ? setDeviceParams((previous) => ({ ...previous, q: value, offset: 0 })) : changeLogFilter('username', value)}
            filterCount={advancedCount} hasFilters={hasFilters} onReset={resetViewFilters} filterOpen={filterOpen} onFilterOpen={setFilterOpen} disabled={deviceEndpointUnavailable && currentMainTab === 'devices'}
            filterDescription={`${VIEW_DESCRIPTIONS[currentMainTab]} Sorting applies to the loaded page.`}>
            {currentMainTab === 'history' && <SessionFilterInput label="NAS IP address" value={accParams.nas_ip} onChange={(value) => changeLogFilter('nas_ip', value)} placeholder="Exact NAS IP address" />}
            {currentMainTab === 'auth' && <SessionFilterSelect label="Recorded reply (exact match)" value={authParams.reply || 'all'} onChange={(value) => setAuthParams((previous) => ({ ...previous, reply: value === 'all' ? '' : value as ReplyFilter, offset: 0 }))}
              options={[{ value: 'all', label: 'All outcomes' }, { value: 'accept', label: 'Access-Accept' }, { value: 'reject', label: 'Access-Reject' }, { value: 'challenge', label: 'Access-Challenge' }]} />}
            {currentMainTab === 'devices' && <>
              <p className="text-[10px] leading-relaxed text-muted-foreground">Authorization and classification filters apply to this loaded page. Search is sent to the server.</p>
              <SessionFilterSelect label="Authorization on loaded page" value={deviceAuthorization} onChange={setDeviceAuthorization} options={[{ value: 'all', label: 'All authorization states' }, { value: 'allowed', label: 'Allowed' }, { value: 'blocked', label: 'Blocked' }]} />
              <SessionFilterSelect label="Device classification on loaded page" value={deviceClassification} onChange={setDeviceClassification} options={[{ value: 'all', label: 'All device types' }, ...Object.entries(deviceTypeLabels).map(([value, label]) => ({ value, label }))]} />
            </>}
          </SessionTableToolbar>
          {navigation}
          <SessionWorkspacePanel id={`session-panel-${currentMainTab}`} labelId={`session-tab-${currentMainTab}`}>
          {deviceEndpointUnavailable && currentMainTab === 'devices' ? <div role="alert" className="space-y-2 border-b border-border bg-surface-1 px-4 py-5">
            <h3 className="text-sm font-semibold text-foreground">Device registry unavailable on this backend</h3>
            <p className="text-[11px] leading-relaxed text-muted-foreground">The deployed backend does not provide the device collection endpoint (HTTP 404). A backend release with device registry support is required before this view can load records.</p>
          </div> : !!viewError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[11px] text-foreground-secondary"><span>Unable to load {VIEW_LABELS[currentMainTab].toLowerCase()}. {loadedRows ? 'Showing the last successful snapshot.' : 'No verified snapshot is available.'}</span><Button type="button" size="sm" variant="outline" isLoading={isRefreshing} onClick={() => void handleRefresh()}>{currentMainTab === 'history' ? 'Retry session history' : currentMainTab === 'auth' ? 'Retry authentication logs' : 'Retry hotspot devices'}</Button></div>}
          {(!viewError || loadedRows > 0) && currentMainTab === 'history' && <DataTable data={accRecords} columns={accountingColumns} loading={accounting.isLoading || filterPending} totalCount={accTotal} page={Math.floor(accParams.offset / accParams.limit) + 1} pageSize={accParams.limit} onPageChange={changePage} minRows={0} borderless footerOutside emptyTitle="No accounting records match these filters"
            emptyIcon={emptyIcon} emptyAction={filterRecovery} emptyDescription="Adjust the exact username or NAS filter to view accounting records."
            footer={(table) => sessionTableFooter(table, { loaded: accRecords.length, total: accTotal, onPageChange: changePage, onPageSizeChange: changePageSize, sizes: [25, 50, 100], busy: isRefreshing || filterPending })} />}
          {(!viewError || loadedRows > 0) && currentMainTab === 'auth' && <DataTable data={authRecords} columns={authColumns} loading={authentication.isLoading || filterPending} totalCount={authTotal} page={Math.floor(authParams.offset / authParams.limit) + 1} pageSize={authParams.limit} onPageChange={changePage} minRows={0} borderless footerOutside emptyTitle="No authentication events match these filters"
            emptyIcon={emptyIcon} emptyAction={filterRecovery} emptyDescription="Adjust the exact username or recorded-reply filter to view events."
            footer={(table) => sessionTableFooter(table, { loaded: authRecords.length, total: authTotal, onPageChange: changePage, onPageSizeChange: changePageSize, sizes: [25, 50, 100], busy: isRefreshing || filterPending })} />}
          {(!viewError || loadedRows > 0) && currentMainTab === 'devices' && <DataTable data={visibleDevices} columns={deviceColumns} loading={hardware.isLoading || filterPending} totalCount={devicesTotal} page={Math.floor(deviceParams.offset / deviceParams.limit) + 1} pageSize={deviceParams.limit} onPageChange={changePage} minRows={0} borderless footerOutside emptyTitle="No devices match these filters"
            emptyIcon={emptyIcon} emptyAction={filterRecovery} emptyDescription="Adjust the search or loaded-page filters to view registered devices."
            footer={(table) => sessionTableFooter(table, { loaded: devices.length, total: devicesTotal, scope: 'devices', onPageChange: changePage, onPageSizeChange: changePageSize, sizes: [25, 50, 100], busy: isRefreshing || filterPending })} />}
          </SessionWorkspacePanel>
          </>}
        </>}
      </div>
    </div>
    <SessionRecordDialog record={canInspect ? detail : null} onClose={() => setDetail(null)} />
  </div>;
}
