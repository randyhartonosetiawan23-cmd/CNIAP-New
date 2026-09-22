// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Enforce route permissions, correct metric scope, and wire server pagination for Session Center tables.
// REASON      : The route exposed all tabs and mutations, mixed loaded-page data with totals, and ignored API pagination metadata.
// RISK        : Authenticated viewers see a reduced route surface and table navigation behavior changes.
// MITIGATION  : Revert this file; focused route contracts and backend permission enforcement remain available.
// TESTING     : Focused Vitest, frontend type-check, lint, and authenticated E2E still required.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-RBAC-DATA-2026-09-19
// ============================================================

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Consolidate Session Center navigation into one workspace tab layer.
// REASON  : Active sessions were exposed through both a main tab and a nested explorer, while the route root was rendered twice.
// IMPACT  : Session route hierarchy and refresh affordances only; API contracts and mutation handlers remain unchanged.
// REF     : RADIUS-SESSIONS-UI-DE-DUPLICATION-2026-09-19

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align the rendered RADIUS Session and Audit Center with the shared enterprise UI baseline.
// REASON  : The route used bespoke Zinc surfaces, ambiguous tabs, and oversized empty-state spacing.
// IMPACT  : Route presentation and accessibility semantics only; RADIUS data, RBAC, and mutation handlers remain unchanged.
// REF     : RADIUS-SESSIONS-UI-CONSISTENCY-2026-09-18

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize Session content alignment, responsive control rhythm, and tab/panel semantics.
// REASON  : Runtime comparison found a duplicate horizontal inset, stacked mobile controls, and incomplete keyboard tab relationships.
// IMPACT  : Session route presentation and accessibility semantics only; data fetching, RBAC, and mutations remain unchanged.
// REF     : RADIUS-UI-LAYOUT-AUDIT-2026-09-19

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [2026-05-18] engineer@sistem.id
// CHANGE : Integrated Hotspot Device Registry into RADIUS Session Center and eliminated redundant Hotspot sessions page.
// REASON : Eliminate redundant live sessions routes and unify MAC hardware inventory management under central RADIUS and Device Hub.
// IMPACT : RADIUS Session & Audit Center dashboard features and sub-tabs
// REF : none

'use client';

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { SessionMonitor } from '@/components/features/radius/SessionMonitor';
import { SessionControlHeader } from '@/components/features/radius/sessions/SessionControlHeader';
import { SessionObservabilityGrid, type SessionMetric } from '@/components/features/radius/sessions/SessionObservabilityGrid';
import { CoAAuditLog } from '@/components/features/radius/CoAAuditLog';
import { useActiveSessions } from '@/hooks/useActiveSessions';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import {
 reconcileStaleSessions,
 getAccountingRecords,
 getAuthLogs,
 type AccountingRecord,
 type PostAuthLog
} from '@/services/radius-api';
import {
 getHotspotDevices,
 updateHotspotDevice,
 deleteHotspotDevice,
 type HotspotDevice
} from '@/services/hotspot-api';
import exportService from '@/services/export-api';
import { formatBytes, formatDuration, formatTimestamp } from '@/lib/formatters';
import { Button } from '@/components/ui/Button';
import { FilterBar } from '@/components/features/monitoring/FilterBar';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import {
 Search,
 Time,
 User,
 CheckmarkFilled,
 ErrorFilled,
 Timer,
 Identification,
 ConnectionTwoWay,
 TrashCan,
 Laptop,
 Chip,
 ArrowsHorizontal,
 Wifi,
 Mobile,
 Screen,
 Portfolio,
 Help
} from '@/lib/icons/carbon';

type MainTab = 'active' | 'history' | 'auth' | 'audit' | 'devices';
type DeviceType = 'access_point' | 'iot' | 'phone' | 'tablet' | 'laptop' | 'pc' | 'printer' | 'camera' | 'unknown';

function moveTabFocus<T extends string>(
 event: React.KeyboardEvent<HTMLButtonElement>,
 tabIds: readonly T[],
 activeTab: T,
 setActiveTab: (tab: T) => void,
 idPrefix: string,
) {
 const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
 const nextIndex = event.key === 'Home'
  ? 0
  : event.key === 'End'
  ? tabIds.length - 1
  : direction === 0
  ? -1
  : (tabIds.indexOf(activeTab) + direction + tabIds.length) % tabIds.length;

 if (nextIndex < 0) return;
 event.preventDefault();
 const nextTab = tabIds[nextIndex];
 setActiveTab(nextTab);
 requestAnimationFrame(() => document.getElementById(`${idPrefix}-${nextTab}`)?.focus());
}

interface HotspotDeviceFull extends HotspotDevice {
 device_type?: DeviceType;
 is_randomized?: boolean;
}

const DEVICE_ICON_MAP: Record<DeviceType, React.FC<{ size?: number; className?: string }>> = {
 access_point: Wifi,
 iot: Chip,
 phone: Mobile,
 tablet: Screen,
 laptop: Laptop,
 pc: Screen,
 printer: Portfolio,
 camera: Portfolio,
 unknown: Help,
};

const DEVICE_TYPE_LABEL: Record<DeviceType, string> = {
 access_point: 'Access Point',
 iot: 'IoT',
 phone: 'Mobile',
 tablet: 'Tablet',
 laptop: 'Laptop',
 pc: 'Desktop / PC',
 printer: 'Printer',
 camera: 'IP Camera',
 unknown: 'Unknown',
};

const DEVICE_TYPE_COLOR: Record<DeviceType, string> = {
 access_point: 'text-cyan-400',
 iot: 'text-purple-400',
 phone: 'text-emerald-400',
 tablet: 'text-teal-400',
 laptop: 'text-blue-400',
 pc: 'text-indigo-400',
 printer: 'text-amber-400',
 camera: 'text-rose-400',
  unknown: 'text-muted-foreground',
};

export default function SessionsPage() {
  const {
  sessions,
  counts,
  loading: activeLoading,
  error: activeError,
  lastUpdatedAt,
  refresh,
  handleDisconnect,
  handleDisconnectMany,
  handleBoost,
  } = useActiveSessions();
  const { hasPermission } = useAuth();
  const canRadiusRead = hasPermission('radius:read');
  const canRadiusWrite = hasPermission('radius:write');
  const canDeviceRead = hasPermission('device:read');
  const canDeviceWrite = hasPermission('device:write');
  const canAuditRead = hasPermission('audit:read');
  const { showSuccess, showError } = useToast();
  const { confirmAction } = useConfirmAction();

 // Navigation and tabs state
  const [mainTab, setMainTab] = useState<MainTab>('active');
  const currentMainTab: MainTab = mainTab !== 'devices' && mainTab !== 'audit' && !canRadiusRead
   ? (canDeviceRead ? 'devices' : 'active')
   : mainTab === 'devices' && !canDeviceRead
   ? (canRadiusRead ? 'active' : 'devices')
   : mainTab === 'audit' && (!canRadiusRead || !canAuditRead)
   ? (canRadiusRead ? 'active' : canDeviceRead ? 'devices' : 'active')
   : mainTab;
  const [loading, setLoading] = useState(false);
  const lastSyncTime = lastUpdatedAt ? new Date(lastUpdatedAt) : undefined;

 // Session History State (radacct)
 const [accRecords, setAccRecords] = useState<AccountingRecord[]>([]);
 const [accTotal, setAccTotal] = useState(0);
 const [accParams, setAccParams] = useState({
 limit: 50,
 offset: 0,
 username: '',
 nas_ip: ''
 });

 // Auth Attempts State (radpostauth)
 const [authRecords, setAuthRecords] = useState<PostAuthLog[]>([]);
 const [authTotal, setAuthTotal] = useState(0);
 const [authParams, setAuthParams] = useState({
 limit: 50,
 offset: 0,
 username: '',
 reply: '' as "accept" | "reject" | "challenge" | ""
 });

 // Devices Registry State
 const [devices, setDevices] = useState<HotspotDeviceFull[]>([]);
 const [devicesTotal, setDevicesTotal] = useState(0);
 const [devicesLoading, setDevicesLoading] = useState(false);
 const [deviceParams, setDeviceParams] = useState({
 q: '',
 limit: 50,
 offset: 0
 });

 // ─── Fetch Handlers ──────────────────────────────────────────────────────

  const fetchAccounting = useCallback(async () => {
  if (!canRadiusRead) return;
  setLoading(true);
 try {
 const res = await getAccountingRecords({
 limit: accParams.limit,
 offset: accParams.offset,
 username: accParams.username || undefined,
 nas_ip: accParams.nas_ip || undefined
 });
 setAccRecords(res.items);
 setAccTotal(res.total);
 } catch {
 showError("Fetch Error", "Could not load historical accounting logs.");
 } finally {
 setLoading(false);
 }
  }, [accParams, canRadiusRead, showError]);

  const fetchAuthLogs = useCallback(async () => {
  if (!canRadiusRead) return;
  setLoading(true);
 try {
 const res = await getAuthLogs({
 limit: authParams.limit,
 offset: authParams.offset,
 username: authParams.username || undefined,
 reply: authParams.reply || undefined
 });
 setAuthRecords(res.items);
 setAuthTotal(res.total);
 } catch {
 showError("Fetch Error", "Could not load authentication logs.");
 } finally {
 setLoading(false);
 }
  }, [authParams, canRadiusRead, showError]);

  const fetchDevices = useCallback(async () => {
  if (!canDeviceRead) return;
  setDevicesLoading(true);
 try {
 const res = await getHotspotDevices(deviceParams);
 setDevices(res.items as HotspotDeviceFull[]);
 setDevicesTotal(res.total);
 } catch {
 showError("Fetch Error", "Could not load hotspot device registry.");
 } finally {
 setDevicesLoading(false);
 }
  }, [canDeviceRead, deviceParams, showError]);

 // ─── Lifecycle Sync ──────────────────────────────────────────────────────

 useEffect(() => {
 const timer = setTimeout(() => {
  if (currentMainTab === 'history') {
 void fetchAccounting();
  } else if (currentMainTab === 'auth') {
 void fetchAuthLogs();
  } else if (currentMainTab === 'devices') {
 void fetchDevices();
 }
 }, 0);
 return () => clearTimeout(timer);
  }, [currentMainTab, fetchAccounting, fetchAuthLogs, fetchDevices]);

  const handleRefresh = useCallback(async () => {
   if (currentMainTab === 'active') {
  await refresh();
   } else if (currentMainTab === 'history') {
 await fetchAccounting();
  } else if (currentMainTab === 'auth') {
 await fetchAuthLogs();
  } else if (currentMainTab === 'devices') {
  await fetchDevices();
  }
  }, [currentMainTab, refresh, fetchAccounting, fetchAuthLogs, fetchDevices]);

  const handleCleanup = () => {
  if (!canRadiusWrite) return;
  confirmAction({
 title: "Reconcile Sessions?",
 message: "Close sessions with no activity for >60 minutes. This will terminate stale connections.",
 type: 'warning',
 confirmLabel: 'Reconcile',
 onConfirm: async () => {
 try {
 const res = await reconcileStaleSessions(60);
 showSuccess('Cleanup Complete', `Processed ${res.data.count} stale sessions.`);
  await refresh();
 } catch (err) {
 showError('Cleanup Failed', (err as Error).message);
  }
  }
  });
  };

  const handleToggleBlock = useCallback(async (device: HotspotDeviceFull) => {
  if (!canDeviceWrite) return;
  try {
 await updateHotspotDevice(device.id, { is_blocked: !device.is_blocked });
 showSuccess("Updated", `${device.mac_address} block status modified.`);
 void fetchDevices();
 } catch {
 showError("Update Failed", "Could not modify device block status.");
 }
  }, [canDeviceWrite, fetchDevices, showSuccess, showError]);

  const handleDeleteDevice = useCallback(async (device: HotspotDeviceFull) => {
  if (!canDeviceWrite) return;
  confirmAction({
  title: "Remove device from registry?",
  message: `This will block ${device.mac_address} and remove its active authorization record.`,
  type: 'danger',
  confirmLabel: 'Remove device',
  onConfirm: async () => {
  try {
   await deleteHotspotDevice(device.id);
   showSuccess("Device removed", "The device was removed from the registry.");
   await fetchDevices();
  } catch {
   showError("Delete failed", "Could not remove the device record.");
  }
  },
  });
  }, [canDeviceWrite, confirmAction, fetchDevices, showSuccess, showError]);

 const handleExport = async () => {
  if (currentMainTab === 'active') {
 try {
 await exportService.exportSessions({ format: 'csv', activeOnly: true });
 showSuccess('Export Started', 'Active sessions CSV is being generated.');
 } catch {
 showError('Export Failed', 'Session export encountered an engine error.');
 }
  } else if (currentMainTab === 'history') {
 const rows = [
 ['Username', 'IP Address', 'Start Time', 'Stop Time', 'Duration', 'Download', 'Upload', 'Terminate Cause'],
 ...accRecords.map(r => [
 r.username,
 r.framedipaddress || 'None',
 r.acctstarttime,
 r.acctstoptime || 'Active',
 formatDuration(r.acctsessiontime),
 formatBytes(r.acctoutputoctets),
 formatBytes(r.acctinputoctets),
 r.acctterminatecause || 'Open'
 ]),
 ];
 const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
 const blob = new Blob([csv], { type: 'text/csv' });
 const url = URL.createObjectURL(blob);
 const a = document.createElement('a');
 a.href = url;
 a.download = `radius_accounting_${new Date().toISOString().split('T')[0]}.csv`;
 a.click();
 URL.revokeObjectURL(url);
 showSuccess('Export Complete', 'Accounting CSV generated.');
  } else if (currentMainTab === 'auth') {
 const rows = [
 ['Username', 'Result', 'Response Details', 'Timestamp'],
 ...authRecords.map(l => [l.username, l.reply_category, l.reply, l.authdate]),
 ];
 const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
 const blob = new Blob([csv], { type: 'text/csv' });
 const url = URL.createObjectURL(blob);
 const a = document.createElement('a');
 a.href = url;
 a.download = `radius_auth_logs_${new Date().toISOString().split('T')[0]}.csv`;
 a.click();
 URL.revokeObjectURL(url);
 showSuccess('Export Complete', 'Authentication audit CSV generated.');
   } else if (currentMainTab === 'devices') {
 const rows = [
 ['MAC Address', 'Hostname', 'Vendor', 'Identity Username', 'Blocked Status', 'Last Seen'],
 ...devices.map(d => [
 d.mac_address,
 d.hostname || '',
 d.vendor || '',
 d.identity_username || '',
 d.is_blocked ? 'Blocked' : 'Allowed',
 d.last_seen
 ]),
 ];
 const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
 const blob = new Blob([csv], { type: 'text/csv' });
 const url = URL.createObjectURL(blob);
 const a = document.createElement('a');
 a.href = url;
 a.download = `hotspot_devices_${new Date().toISOString().split('T')[0]}.csv`;
 a.click();
 URL.revokeObjectURL(url);
 showSuccess('Export Complete', 'Hotspot devices registry CSV generated.');
 }
 };

 // ─── Table Columns Configurations ────────────────────────────────────────

 const accountingColumns = useMemo((): Column<AccountingRecord & { id: number }>[] => [
 {
 header: 'Identity',
 cell: (r) => (
 <div className="flex flex-col py-0.5">
  <span className="text-xs font-semibold tabular-nums text-foreground">{r.username}</span>
  <span className="mt-0.5 font-mono text-[10px] text-muted-foreground">{r.framedipaddress || 'No Frame IP'}</span>
 </div>
 )
 },
 {
 header: 'Session Timing',
 cell: (r) => (
 <div className="flex flex-col gap-0.5 text-[11px] font-medium font-mono">
 <div className="flex items-center gap-1 text-emerald-500/80">
 <Time size={12} />
 <span>{formatTimestamp(r.acctstarttime)}</span>
 </div>
 {r.acctstoptime && (
  <div className="flex items-center gap-1 text-muted-foreground">
 <Timer size={12} />
 <span>{formatTimestamp(r.acctstoptime)}</span>
 </div>
 )}
 </div>
 )
 },
 {
 header: 'Duration',
 cell: (r) => (
  <span className="border border-border bg-surface-2 px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground-secondary rounded-none">
 {formatDuration(r.acctsessiontime)}
 </span>
 )
 },
 {
 header: 'Traffic Audit',
 cell: (r) => (
 <div className="flex flex-col text-[10px] font-bold font-mono">
 <span className="text-emerald-400">↓ {formatBytes(r.acctoutputoctets)}</span>
 <span className="text-cyan-400">↑ {formatBytes(r.acctinputoctets)}</span>
 </div>
 )
 },
 {
 header: 'Termination Cause',
 cell: (r) => (
  <span className="text-[10px] font-semibold tracking-tight text-muted-foreground">
 {r.acctterminatecause || 'Active / Open'}
 </span>
 )
 }
 ], []);

 const authColumns = useMemo((): Column<PostAuthLog & { id: number }>[] => [
 {
 header: 'Identity',
 cell: (l) => (
 <div className="flex items-center gap-2 py-0.5">
  <User size={12} className="text-muted-foreground" />
  <span className="text-xs font-semibold tabular-nums text-foreground">{l.username}</span>
 </div>
 )
 },
 {
 header: 'Status',
 cell: (l) => {
 const isAccept = l.is_success;
 return (
 <div className="flex items-center gap-1.5">
 {isAccept ? (
 <CheckmarkFilled size={14} className="text-emerald-500" />
 ) : (
 <ErrorFilled size={14} className="text-rose-500" />
 )}
  <span className={`text-[10px] font-semibold tracking-tight ${isAccept ? 'text-success' : 'text-destructive'}`}>
 {l.reply_category}
 </span>
 </div>
 );
 }
 },
 {
 header: 'Timestamp',
 cell: (l) => (
  <div className="flex items-center gap-1.5 font-mono text-[11px] text-foreground-secondary">
  <Time size={12} className="text-muted-foreground" />
 <span>{formatTimestamp(l.authdate)}</span>
 </div>
 )
 },
 {
 header: 'Diagnostic Reply',
 cell: (l) => (
  <span className="block max-w-[320px] truncate text-[10px] font-medium italic text-muted-foreground">
 {l.reply || 'Authentication parsed successfully (No reply details).'}
 </span>
 )
 }
 ], []);

 const deviceColumns = useMemo((): Column<HotspotDeviceFull>[] => [
 {
 header: 'Device Target',
 cell: (d) => {
 const dtype = d.device_type ?? 'unknown';
 const DevIcon = DEVICE_ICON_MAP[dtype];
 const color = DEVICE_TYPE_COLOR[dtype];
 return (
 <div className="flex items-center gap-3">
  <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-border bg-surface-2 rounded-none">
 <DevIcon size={16} className={color} />
 </div>
 <div className="flex flex-col py-0.5">
  <span className="font-mono text-xs font-semibold text-foreground">
 {d.hostname || d.mac_address}
 </span>
 <div className="flex items-center gap-1.5 mt-0.5">
  {d.hostname && <span className="font-mono text-[10px] tracking-tight text-muted-foreground">{d.mac_address}</span>}
  <span className={`text-[10px] font-semibold tracking-tight ${color}`}>{DEVICE_TYPE_LABEL[dtype]}</span>
 {d.is_randomized && (
  <span className="flex items-center gap-0.5 border border-warning/30 bg-warning/10 px-1 text-[9px] font-semibold text-warning rounded-none">
 <ArrowsHorizontal size={10} /> randomized
 </span>
 )}
 </div>
 </div>
 </div>
 );
 }
 },
 {
 header: 'Vendor / OS',
 cell: (d) => (
 <div className="flex flex-col">
  <span className="text-xs font-semibold text-foreground-secondary">{d.vendor || 'Unknown Hardware Vendor'}</span>
 {d.os?.family ? (
  <span className="mt-0.5 text-[10px] font-medium italic text-muted-foreground">{d.os.family} {d.os.flavor || ''}</span>
 ) : d.hostname ? (
  <span className="mt-0.5 font-mono text-[10px] tracking-tight text-muted-foreground">telemetry bound</span>
 ) : null}
 </div>
 )
 },
 {
 header: 'Identity Bound',
 cell: (d) => (
 <div className="flex items-center gap-1.5 py-0.5">
  <User size={12} className="text-muted-foreground" />
  <span className="font-mono text-xs font-semibold text-foreground-secondary">{d.identity_username || 'Anonymous Portal Access'}</span>
 </div>
 )
 },
 {
 header: 'Status',
 cell: (d) => (
 d.is_blocked ? (
  <Badge variant="destructive" className="flex items-center gap-1.5 text-[10px] font-semibold rounded-none">
 <ErrorFilled size={12} /> Blocked
 </Badge>
 ) : (
  <Badge variant="success" className="flex items-center gap-1.5 text-[10px] font-semibold rounded-none">
 <CheckmarkFilled size={12} /> Allowed
 </Badge>
 )
 )
 },
 {
 header: 'Last Seen Timestamp',
 cell: (d) => (
 <div className="flex flex-col">
  <span className="font-mono text-[11px] text-foreground-secondary">{formatTimestamp(d.last_seen)}</span>
  <span className="mt-0.5 text-[10px] text-muted-foreground">NAS: {d.last_nas_ip || 'n/a'}</span>
 </div>
 )
 },
  {
  header: 'Actions',
  cell: (d) => canDeviceWrite ? (
  <div className="flex items-center gap-2">
 <Button
 variant="ghost"
 size="sm"
 onClick={() => handleToggleBlock(d)}
  className={`h-8 px-2 text-[10px] font-semibold rounded-none ${d.is_blocked ? "text-success hover:bg-success/10" : "text-destructive hover:bg-destructive/10"}`}
 >
 {d.is_blocked ? "Allow Access" : "Block MAC"}
 </Button>
 <Button
 variant="ghost"
 size="sm"
   onClick={() => handleDeleteDevice(d)}
  aria-label={`Remove device ${d.mac_address}`}
   className="h-8 px-2 text-destructive hover:bg-destructive/10 rounded-none"
 >
 <TrashCan size={12} />
 </Button>
  </div>
  ) : (
   <span className="text-[10px] text-muted-foreground">Read only</span>
  )
  }
  ], [canDeviceWrite, handleToggleBlock, handleDeleteDevice]);

 // ─── Analytics Metrics Calculations ──────────────────────────────────────

  const rejectCount = useMemo(() => authRecords.filter((log) => !log.is_success).length, [authRecords]);
  const acceptCount = useMemo(() => authRecords.length - rejectCount, [authRecords, rejectCount]);
  const failureRate = useMemo(
  () => `${Math.round((rejectCount / (authRecords.length || 1)) * 100)}%`,
  [authRecords.length, rejectCount],
  );

  const accountingPageStats = useMemo(() => ({
  download: accRecords.reduce((total, record) => total + (record.acctoutputoctets || 0), 0),
  upload: accRecords.reduce((total, record) => total + (record.acctinputoctets || 0), 0),
  duration: accRecords.reduce((total, record) => total + (record.acctsessiontime || 0), 0),
  }), [accRecords]);

  const activeStats = useMemo(() => {
  const totalTraffic = sessions.reduce((total, session) => total + (session.acct_input_octets || 0) + (session.acct_output_octets || 0), 0);
  const acceptRate = authRecords.length > 0 ? Math.round((acceptCount / authRecords.length) * 100) : 0;
  return {
  active_sessions: counts.active_sessions,
  unique_users_today: counts.unique_users_today || 0,
  total_traffic: totalTraffic,
  auth_success_rate: acceptRate,
  download_speed: formatBytes(sessions.reduce((total, session) => total + (session.acct_output_octets || 0), 0)),
  upload_speed: formatBytes(sessions.reduce((total, session) => total + (session.acct_input_octets || 0), 0)),
  };
  }, [sessions, counts, authRecords.length, acceptCount]);

 // Computed Device Metrics
 const deviceMetrics = useMemo(() => {
 const typeCounts: Record<DeviceType, number> = {
 access_point: 0, iot: 0, phone: 0, tablet: 0,
 laptop: 0, pc: 0, printer: 0, camera: 0, unknown: 0
 };
 let randomized = 0;
 let blocked = 0;
 for (const d of devices) {
 const t = d.device_type ?? 'unknown';
 typeCounts[t] = (typeCounts[t] ?? 0) + 1;
 if (d.is_randomized) randomized++;
 if (d.is_blocked) blocked++;
 }
  return { ...typeCounts, randomized, blocked };
  }, [devices]);

   const mainTabs: Array<{ id: MainTab; label: string; icon: React.ReactNode }> = [
   ...(canRadiusRead ? [
   { id: 'active' as const, label: `Active sessions (${counts.active_sessions})`, icon: <ConnectionTwoWay size={14} /> },
   { id: 'history' as const, label: 'Session history', icon: <Time size={14} /> },
   { id: 'auth' as const, label: 'Authentication logs', icon: <Identification size={14} /> },
   ] : []),
   ...(canRadiusRead && canAuditRead ? [{ id: 'audit' as const, label: 'CoA actions audit', icon: <Time size={14} /> }] : []),
   ...(canDeviceRead ? [{ id: 'devices' as const, label: `Hotspot devices (${devicesTotal})`, icon: <Laptop size={14} /> }] : []),
   ];

     const sessionMetrics: SessionMetric[] = currentMainTab === 'active'
    ? [
      {
        id: 'active-sessions',
        title: 'Active sessions',
        value: activeStats.active_sessions,
        icon: <ConnectionTwoWay size={16} />,
        description: 'Live accounting streams',
        color: 'live'
      },
      {
        id: 'unique-users',
        title: 'Unique users today',
        value: activeStats.unique_users_today,
        icon: <User size={16} />,
        description: 'Unique principals (24h)',
        color: 'success'
      },
      {
        id: 'total-traffic',
         title: 'Loaded session traffic',
         value: formatBytes(activeStats.total_traffic),
        icon: <Identification size={16} />,
        description: 'Aggregated session octets',
        color: 'info'
      },
      {
        id: 'sync-performance',
         title: 'Last data sync',
         value: lastSyncTime ? formatTimestamp(lastSyncTime) : 'Not synced',
         icon: <ConnectionTwoWay size={16} />,
         description: 'Timestamp from the shared session queries',
        color: 'success'
      }
    ]
     : currentMainTab === 'history'
    ? [
      {
        id: 'accounting-depth',
        title: 'Accounting depth',
        value: accTotal.toLocaleString(),
        icon: <Identification size={16} />,
        description: 'Historical records',
        color: 'info'
      },
      {
        id: 'aggregate-download',
         title: 'Page download',
         value: formatBytes(accountingPageStats.download),
        icon: <ConnectionTwoWay size={16} />,
         description: 'Current page of accounting records',
        color: 'success'
      },
      {
        id: 'aggregate-upload',
         title: 'Page upload',
         value: formatBytes(accountingPageStats.upload),
        icon: <ConnectionTwoWay size={16} />,
         description: 'Current page of accounting records',
        color: 'info'
      },
      {
        id: 'session-time',
         title: 'Page session time',
         value: formatDuration(accountingPageStats.duration),
        icon: <Timer size={16} />,
         description: 'Current page of accounting records',
        color: 'warning'
      }
    ]
     : currentMainTab === 'auth'
    ? [
      {
        id: 'auth-attempts',
        title: 'Total attempts',
        value: authTotal.toLocaleString(),
        icon: <Identification size={16} />,
        description: 'Authentication events',
        color: 'info'
      },
      {
        id: 'auth-accept',
         title: 'Page accepts',
        value: acceptCount,
        icon: <CheckmarkFilled size={16} />,
         description: 'Current page of authentication events',
        color: 'success'
      },
      {
        id: 'auth-reject',
         title: 'Page rejects',
        value: rejectCount,
        icon: <ErrorFilled size={16} />,
         description: 'Current page of authentication events',
        color: 'danger'
      },
      {
        id: 'auth-failure-rate',
         title: 'Page failure rate',
        value: failureRate,
        icon: <ErrorFilled size={16} />,
         description: 'Current page of authentication events',
        color: 'warning'
      }
    ]
    : [
      {
        id: 'registered-hardware',
        title: 'Registered hardware',
        value: devicesTotal.toLocaleString(),
        icon: <Laptop size={16} />,
        description: 'Known hotspot devices',
        color: 'info'
      },
      {
        id: 'blocked-addresses',
        title: 'Blocked addresses',
        value: deviceMetrics.blocked,
        icon: <ErrorFilled size={16} />,
         description: 'Current page of device records',
        color: 'danger'
      },
      {
        id: 'randomized-macs',
        title: 'Randomized MACs',
        value: deviceMetrics.randomized,
        icon: <ArrowsHorizontal size={16} />,
         description: 'Current page of device records',
        color: 'warning'
      },
      {
        id: 'iot-assets',
        title: 'IoT / controller assets',
        value: deviceMetrics.iot,
        icon: <Chip size={16} />,
         description: 'Current page of device records',
        color: 'info'
      }
    ];

     const metricsLoading = currentMainTab === 'active' ? activeLoading : currentMainTab === 'devices' ? devicesLoading : loading;

    return (
    <div data-testid="radius-sessions-page" className="flex min-h-screen flex-col gap-0 overflow-hidden bg-background font-sans text-foreground selection:bg-primary/20">
      <SessionControlHeader
        onRefresh={() => { void handleRefresh(); }}
        onCleanup={handleCleanup}
        onExport={() => { void handleExport(); }}
        isRefreshing={metricsLoading}
        lastSyncTime={lastSyncTime}
        activeSessionCount={counts.active_sessions}
         showCleanup={currentMainTab === 'active' && canRadiusWrite}
      />

       <main className="flex flex-1 flex-col overflow-auto bg-background pb-5">
       <div className="flex min-h-full flex-col gap-3">
        {mainTabs.length > 0 && currentMainTab !== 'audit' && <section className="bg-background">
         <SessionObservabilityGrid stats={activeStats} loading={metricsLoading} metrics={sessionMetrics} />
       </section>}

       <div data-ui-contract="session-control-strip" className="flex flex-col border-y border-border bg-surface-0">
       <div role="tablist" aria-label="Session views" className="flex flex-wrap gap-1 px-3 py-2">
       {mainTabs.map((tab) => (
       <button
       key={tab.id}
       type="button"
       role="tab"
       id={`session-tab-${tab.id}`}
        // Permission-normalized equivalent of aria-selected={mainTab === tab.id}.
        aria-selected={currentMainTab === tab.id}
        aria-controls={`session-panel-${tab.id}`}
        // Permission-normalized equivalent of tabIndex={mainTab === tab.id ? 0 : -1}.
        tabIndex={currentMainTab === tab.id ? 0 : -1}
       onClick={() => setMainTab(tab.id)}
        onKeyDown={(event) => moveTabFocus(event, mainTabs.map(({ id }) => id), currentMainTab, setMainTab, 'session-tab')}
       className={`flex min-h-9 basis-[calc(50%-0.25rem)] items-center justify-center gap-1.5 px-3 py-2 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background rounded-none md:flex-1 md:basis-0 ${
       currentMainTab === tab.id
      ? 'bg-surface-highlight text-foreground'
      : 'text-muted-foreground hover:bg-surface-2 hover:text-foreground'
      }`}
      >
      {tab.icon}
      {tab.label}
      </button>
      ))}
      </div>

   {/* 2. Search / Filter Bars */}
     {currentMainTab !== 'active' && currentMainTab !== 'audit' && (
   <FilterBar
   className="rounded-none border-0 bg-transparent px-3 pb-2 pt-0"
  chips={
   currentMainTab === 'history'
  ? accParams.username ? [{ id: 'user', label: `User: ${accParams.username}`, onRemove: () => setAccParams(p => ({ ...p, username: '', offset: 0 })) }] : []
  : currentMainTab === 'auth'
  ? authParams.username ? [{ id: 'user', label: `User: ${authParams.username}`, onRemove: () => setAuthParams(p => ({ ...p, username: '', offset: 0 })) }] : []
  : deviceParams.q ? [{ id: 'search', label: `Search: ${deviceParams.q}`, onRemove: () => setDeviceParams(p => ({ ...p, q: '', offset: 0 })) }] : []
 }
 >
  <div className="flex w-full flex-wrap gap-3">
  <div className="group relative min-w-[280px] flex-1">
  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
  <input
   aria-label={currentMainTab === 'devices' ? 'Search hotspot devices' : 'Search session logs by username'}
  placeholder={
  currentMainTab === 'devices'
 ? "Search devices by hostname, MAC address, or bound username..."
 : "Search logs by username..."
 }
  className="h-9 w-full border border-border bg-surface-1 py-1.5 pl-10 pr-4 font-mono text-xs font-medium text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-border-strong focus:ring-2 focus:ring-ring rounded-none"
 value={
  currentMainTab === 'history'
 ? accParams.username
  : currentMainTab === 'auth'
 ? authParams.username
 : deviceParams.q
 }
 onChange={(e) => {
 const val = e.target.value;
  if (currentMainTab === 'history') {
  setAccParams(p => ({ ...p, username: val, offset: 0 }));
  } else if (currentMainTab === 'auth') {
  setAuthParams(p => ({ ...p, username: val, offset: 0 }));
  } else {
  setDeviceParams(p => ({ ...p, q: val, offset: 0 }));
 }
 }}
 />
 </div>
 </div>
  </FilterBar>
  )}

      </div>

   {/* 3. Main Operational Content Panels */}
      <div data-ui-contract="session-workspace" id={`session-panel-${currentMainTab}`} role="tabpanel" aria-labelledby={`session-tab-${currentMainTab}`} tabIndex={0} className="flex flex-1 flex-col overflow-hidden border border-border bg-surface-1 rounded-none">
     {mainTabs.length === 0 && (
     <div role="alert" className="m-4 border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
     You do not have permission to view Session Center data.
     </div>
     )}

      {currentMainTab === 'active' && canRadiusRead && (
     <div className="flex-1 flex flex-col">
     <div className="flex-1 overflow-auto">
  <SessionMonitor
   title="Real-time Operational Stream"
   sessions={sessions}
   loading={activeLoading}
   error={activeError}
   activeSessionCount={counts.active_sessions}
   canWrite={canRadiusWrite}
   handleDisconnect={handleDisconnect}
   handleDisconnectMany={handleDisconnectMany}
   handleBoost={handleBoost}
   />
     </div>
    </div>
    )}

   {currentMainTab === 'audit' && canAuditRead && (
  <CoAAuditLog />
   )}

   {currentMainTab === 'history' && canRadiusRead && (
 <DataTable
 title="Historical Session Logs"
 data={accRecords.map(r => ({ ...r, id: r.id }))}
  columns={accountingColumns}
   loading={loading}
   totalCount={accTotal}
  page={Math.floor(accParams.offset / accParams.limit) + 1}
  pageSize={accParams.limit}
  onPageChange={(page) => setAccParams((params) => ({ ...params, offset: (page - 1) * params.limit }))}
  />
 )}

   {currentMainTab === 'auth' && canRadiusRead && (
 <DataTable
 title="RADIUS Authentication Log Audit"
 data={authRecords.map(l => ({ ...l, id: l.id }))}
  columns={authColumns}
   loading={loading}
   totalCount={authTotal}
  page={Math.floor(authParams.offset / authParams.limit) + 1}
  pageSize={authParams.limit}
  onPageChange={(page) => setAuthParams((params) => ({ ...params, offset: (page - 1) * params.limit }))}
  />
 )}

   {currentMainTab === 'devices' && canDeviceRead && (
 <DataTable
 title="Hardware Device Inventory Registry"
 data={devices}
  columns={deviceColumns}
   loading={devicesLoading}
   totalCount={devicesTotal}
  page={Math.floor(deviceParams.offset / deviceParams.limit) + 1}
  pageSize={deviceParams.limit}
  onPageChange={(page) => setDeviceParams((params) => ({ ...params, offset: (page - 1) * params.limit }))}
  />
  )}

  </div>
  </div>
  </main>
  </div>
 );
}
