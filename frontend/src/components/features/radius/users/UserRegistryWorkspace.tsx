'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from '@/lib/next-compat';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { useWebSocket, type WSEvent } from '@/hooks/useWebSocket';
import { apiFetch, extractCollection } from '@/lib/api-client';
import { readStoredJson, writeStoredJson } from '@/lib/storage';
import { Button } from '@/components/ui/Button';
import { getGuestProfiles } from '@/services/hotspot-api';
import { createRadiusUser, deleteRadiusUser, disconnectUserSessions, exportRadiusUsersXlsx, getRadiusProfiles, getRadiusUsers, updateRadiusUser,
  type RadiusProfile, type RadiusUser } from '@/services/radius-api';
import { SessionTableToolbar } from '../sessions/SessionTableToolbar';
import { UserControlHeader } from './UserControlHeader';
import { UserObservabilityGrid } from './UserObservabilityGrid';
import { UserTable } from './UserTable';
import { UserBulkActions } from './UserBulkActions';
import { UserConfigModal } from './UserConfigModal';
import { UserImportModal } from './UserImportModal';
import { GuestSettingsModal, type GuestPortalConfig } from './GuestSettingsModal';
import { DEFAULT_USER_FILTERS } from './user-management.types';
import { exportRegistryCsv, filterRegistryUsers, normalizeUserFilters, runUserBatch, USER_REGISTRY_LIMIT,
  userCreatePayload, userUpdatePayload, type RegistryKind, type UserFormValues } from './user-registry.utils';

export function UserRegistryWorkspace({ kind }: { kind: RegistryKind }) {
  const router = useRouter(), searchParams = useSearchParams();
  const { hasPermission, loading: authLoading } = useAuth();
  const canRead = hasPermission('radius:read'), canWrite = hasPermission('radius:write');
  const { showError, showSuccess } = useToast();
  const { confirmDelete, confirmWarning } = useConfirmAction();
  const storageKey = `${kind === 'guests' ? 'guest' : 'user'}-inventory-filters-v3`;
  const [filters, setFilters] = useState(() => normalizeUserFilters(readStoredJson(storageKey, DEFAULT_USER_FILTERS)));
  const [filterOpen, setFilterOpen] = useState(false);
  const [users, setUsers] = useState<RadiusUser[]>([]);
  const [profiles, setProfiles] = useState<RadiusProfile[]>([]);
  const [profilesAvailable, setProfilesAvailable] = useState(true);
  const [config, setConfig] = useState<GuestPortalConfig | null>(null);
  const [policyProfiles, setPolicyProfiles] = useState<RadiusProfile[] | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [synced, setSynced] = useState(false);
  const [healthy, setHealthy] = useState<boolean | null>(null);
  const [syncTime, setSyncTime] = useState('Never');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [cadence, setCadence] = useState<'30' | '45' | '60'>('30');
  const [selected, setSelected] = useState<RadiusUser[]>([]);
  const [editor, setEditor] = useState<{ record: RadiusUser | null; initial?: UserFormValues } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const sequence = useRef(0), mounted = useRef(false), actionLock = useRef(false), exportLock = useRef(false);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchData = useCallback(async (silent = true) => {
    if (!canRead || actionLock.current) return;
    const request = ++sequence.current;
    if (silent) setRefreshing(true); else setLoading(true);
    const [registry, profileResult, portal, policy] = await Promise.allSettled([
      getRadiusUsers({ limit: USER_REGISTRY_LIMIT }), getRadiusProfiles(),
      kind === 'guests' ? apiFetch<GuestPortalConfig>('/hotspot/portal/config') : Promise.resolve(null),
      kind === 'guests' ? getGuestProfiles() : Promise.resolve(null),
    ]);
    if (!mounted.current || request !== sequence.current) return;
    if (registry.status === 'fulfilled') {
      // User projections already contain per-user counts; a capped session sample
      // must never replace them. WS events trigger a snapshot refresh, not deltas.
      setUsers(extractCollection<RadiusUser>(registry.value)); setSynced(true); setHealthy(true);
      setSyncTime(new Date().toLocaleTimeString('en-GB', { hour12: false }));
    } else {
      setHealthy(false); showError('Registry sync failed', 'The last successful snapshot is retained. Retry to refresh accounts.');
    }
    setProfilesAvailable(profileResult.status === 'fulfilled');
    if (profileResult.status === 'fulfilled') setProfiles(extractCollection<RadiusProfile>(profileResult.value));
    if (portal.status === 'fulfilled') setConfig(portal.value);
    // This read endpoint uses the same legacy admin-role gate as policy updates.
    // A successful response confirms capability without guessing from a role slug.
    setPolicyProfiles(policy.status === 'fulfilled' && policy.value ? extractCollection<RadiusProfile>(policy.value) : null);
    setLoading(false); setRefreshing(false);
  }, [canRead, kind, showError]);

  useEffect(() => {
    mounted.current = true;
    const initialLoad = window.setTimeout(() => { if (!authLoading && canRead) void fetchData(false); }, 0);
    // The sequence is a request-generation counter, deliberately invalidated at cleanup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { mounted.current = false; window.clearTimeout(initialLoad); ++sequence.current; if (refreshTimer.current) clearTimeout(refreshTimer.current); };
  }, [authLoading, canRead, fetchData]);
  useEffect(() => { writeStoredJson(storageKey, filters); }, [storageKey, filters]);
  const urlQuery = searchParams.get('search') ?? searchParams.get('query') ?? searchParams.get('q');
  useEffect(() => {
    if (urlQuery !== null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFilters(previous => previous.query === urlQuery ? previous : { ...previous, query: urlQuery });
    }
  }, [urlQuery]);
  useEffect(() => {
    if (!canRead) return;
    const timer = window.setInterval(() => { if (!document.hidden && !actionLock.current) void fetchData(); }, Number(cadence) * 1000);
    return () => window.clearInterval(timer);
  }, [cadence, canRead, fetchData]);
  const onEvent = useCallback((event: WSEvent) => {
    if (!canRead || !['session.start', 'session.end', 'SessionEvent'].includes(event.type)) return;
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => { if (mounted.current && !actionLock.current) void fetchData(); }, 500);
  }, [canRead, fetchData]);
  useWebSocket({ rooms: ['monitoring', 'dashboard'], onEvent });

  const scopedUsers = useMemo(() => filterRegistryUsers(users, DEFAULT_USER_FILTERS, kind), [users, kind]);
  const visibleUsers = useMemo(() => filterRegistryUsers(users, filters, kind), [users, filters, kind]);
  const selectionChange = useCallback((next: RadiusUser[]) => {
    const allowed = new Set(visibleUsers.map(user => user.username));
    const valid = next.filter(user => allowed.has(user.username));
    setSelected(previous => previous.length === valid.length && previous.every((user, index) => user.username === valid[index].username) ? previous : valid);
  }, [visibleUsers]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelected(previous => {
      const byName = new Map(visibleUsers.map(user => [user.username, user]));
      const next = previous.flatMap(user => byName.has(user.username) ? [byName.get(user.username)!] : []);
      return next.length === previous.length && next.every((user, index) => user === previous[index]) ? previous : next;
    });
  }, [visibleUsers]);
  const groups = useMemo(() => [...new Set([...profiles.map(profile => profile.name), ...scopedUsers.flatMap(user => user.groups ?? [])])].sort(), [profiles, scopedUsers]);
  const filterCount = Number(!!filters.statuses.length) + Number(!!filters.groups.length);
  const hasFilters = !!filters.query || !!filterCount;
  const inspect = useCallback((username: string) => router.push(`/radius/users/${encodeURIComponent(username)}`), [router]);

  const startWrite = () => {
    if (!canWrite || actionLock.current || healthy !== true) return false;
    actionLock.current = true; ++sequence.current; setRefreshing(false); setBusy(true); return true;
  };
  const finishWrite = () => { actionLock.current = false; setBusy(false); void fetchData(); };
  const submit = async (values: UserFormValues) => {
    if (!startWrite()) throw new Error('Account writes are unavailable. Refresh the registry and try again.');
    try {
      if (editor?.record) await updateRadiusUser(editor.record.username, userUpdatePayload(values));
      else await createRadiusUser(userCreatePayload(values));
      showSuccess(editor?.record ? 'Account updated' : 'Account created', `${values.username} saved to the RADIUS registry.`);
    } finally { finishWrite(); }
  };
  const deleteUser = (user: RadiusUser) => {
    if (!canWrite || busy || healthy !== true) return;
    confirmDelete(user.username, async () => {
      if (!startWrite()) return;
      try { await deleteRadiusUser(user.username); showSuccess('Account deleted', `${user.username} removed from the authorization registry.`); }
      catch (error) { showError('Delete failed', error instanceof Error ? error.message : 'Could not delete this account.'); }
      finally { finishWrite(); }
    }, 'This removes the account and its access attributes. Existing sessions are not automatically disconnected.');
  };
  const disconnect = (username: string) => {
    if (!canWrite || busy) return;
    confirmWarning('Request session disconnect?', `Send disconnect requests for up to 20 open accounting sessions belonging to ${username}?`, async () => {
      if (!startWrite()) return;
      try {
        const result = await disconnectUserSessions(username);
        showSuccess('Disconnect result', `${result.disconnected} acknowledged request(s)${result.total_sessions != null ? ` / ${result.total_sessions} accounting sessions considered` : ''}. Session closure will be verified on refresh.`);
      } catch (error) { showError('Disconnect failed', error instanceof Error ? error.message : 'Could not request disconnect.'); }
      finally { finishWrite(); }
    }, 'Request disconnect');
  };
  const batch = (action: 'enable' | 'disable' | 'delete') => {
    if (!canWrite || busy || !selected.length) return;
    const targets = [...selected];
    const execute = async () => {
      if (!startWrite()) return;
      try {
        const result = await runUserBatch(targets, user => action === 'delete' ? deleteRadiusUser(user.username) : updateRadiusUser(user.username, { is_active: action === 'enable' }));
        const failed = new Set(result.failed); setSelected(targets.filter(user => failed.has(user.username)));
        if (result.succeeded.length) showSuccess('Batch completed', `${result.succeeded.length} account(s) ${action === 'delete' ? 'deleted' : action === 'enable' ? 'enabled' : 'disabled'}.`);
        if (result.failed.length) showError('Partial batch failure', `${result.failed.length} account(s) failed and remain selected for retry.`);
      } finally { finishWrite(); }
    };
    if (action === 'delete') confirmDelete(`${targets.length} accounts`, execute, 'Accounts and access attributes will be removed. Existing sessions are not automatically disconnected.');
    else confirmWarning(`${action === 'enable' ? 'Enable' : 'Disable'} selected accounts?`, `Change authorization for ${targets.length} accounts? Existing sessions are not automatically disconnected.`, execute, action === 'enable' ? 'Enable accounts' : 'Disable accounts');
  };
  const create = () => {
    if (!canWrite || busy) return;
    const profile = profiles.find(profile => profile.id === config?.guest_radius_profile_id);
    setEditor({ record: null, initial: kind === 'guests' ? { username: 'guest_', password: config?.guest_password ?? '',
      groups: profile ? [profile.name] : [], full_name: 'Guest Device', department: 'Guest Network', is_active: true } : undefined });
  };
  const exportVisible = () => {
    if (exportLock.current || !synced || healthy !== true) return;
    exportLock.current = true; setExporting(true);
    try { exportRegistryCsv(visibleUsers, kind); showSuccess('Export completed', `${visibleUsers.length} visible loaded account(s) exported as CSV.`); }
    catch (error) { showError('Export failed', error instanceof Error ? error.message : 'Could not export accounts.'); }
    finally { exportLock.current = false; setExporting(false); }
  };
  const exportAll = async () => {
    if (kind !== 'users' || exportLock.current || !synced || healthy !== true) return;
    exportLock.current = true; setExporting(true);
    try { await exportRadiusUsersXlsx(); showSuccess('Registry export completed', 'Server XLSX includes up to 10,000 accounts across all users and guests; local filters are not applied.'); }
    catch (error) { showError('Export failed', error instanceof Error ? error.message : 'Could not export the registry.'); }
    finally { exportLock.current = false; setExporting(false); }
  };

  if (!authLoading && !canRead) return <div className="border border-border bg-surface-1 p-5 text-[12px] text-muted-foreground">RADIUS read permission is required to view this registry.</div>;
  return <div data-testid={kind === 'guests' ? 'guest-registry-page' : 'user-registry-page'} className="session-workspace min-h-screen bg-surface-0 font-sans text-foreground-secondary">
    <UserControlHeader kind={kind} canWrite={canWrite} onAddUser={create} onBatchImport={kind === 'users' ? () => setImportOpen(true) : undefined}
      onOpenSettings={kind === 'guests' && config && policyProfiles !== null ? () => setSettingsOpen(true) : undefined}
      onRefresh={() => void fetchData()} onExport={exportVisible} onExportAll={kind === 'users' ? () => void exportAll() : undefined} isApiHealthy={healthy} lastSyncTime={syncTime}
      isRefreshing={refreshing || loading || busy} isExporting={exporting} exportDisabled={!synced || healthy !== true} actionsDisabled={busy || healthy !== true}
      refreshCadence={cadence} onRefreshCadenceChange={setCadence} />
    <div role="region" aria-label={`${kind === 'guests' ? 'Guest' : 'User'} inventory workspace`} className={`flex flex-col ${selected.length ? 'pb-40 sm:pb-24' : ''}`}>
      <section className="border-b border-border bg-surface-0"><UserObservabilityGrid users={scopedUsers} loading={loading || authLoading} available={synced} /></section>
      <SessionTableToolbar title="Account registry" summary={`${visibleUsers.length} visible · ${scopedUsers.length} loaded`} search={filters.query}
        searchLabel={kind === 'guests' ? 'Search guest accounts' : 'Search RADIUS users'} placeholder="Filter by username, name, department, group, or comment..."
        onSearch={query => setFilters(previous => ({ ...previous, query }))} filterCount={filterCount} hasFilters={hasFilters}
        onReset={() => setFilters(DEFAULT_USER_FILTERS)} filterOpen={filterOpen} onFilterOpen={setFilterOpen}
        filterDescription="Filters apply immediately to loaded accounts. Authorization is separate from live session connectivity.">
        <div className="space-y-2"><h3 className="text-[11px] font-medium text-muted-foreground">Authorization</h3><div className="grid grid-cols-2 gap-2">{(['online', 'offline'] as const).map(status => <Button key={status} type="button" size="sm" variant={filters.statuses.includes(status) ? 'secondary' : 'outline'} aria-pressed={filters.statuses.includes(status)} onClick={() => setFilters(previous => ({ ...previous, statuses: previous.statuses.includes(status) ? previous.statuses.filter(value => value !== status) : [...previous.statuses, status] }))}>{status === 'online' ? 'Enabled' : 'Disabled'}</Button>)}</div></div>
        <div className="space-y-2"><h3 className="text-[11px] font-medium text-muted-foreground">Access groups</h3>{groups.length ? groups.map(group => <Button key={group} type="button" size="sm" variant={filters.groups.includes(group) ? 'secondary' : 'outline'} aria-pressed={filters.groups.includes(group)} className="mr-2 mb-2 max-w-full whitespace-normal" onClick={() => setFilters(previous => ({ ...previous, groups: previous.groups.includes(group) ? previous.groups.filter(value => value !== group) : [...previous.groups, group] }))}>{group}</Button>) : <p className="text-[11px] text-muted-foreground">No groups discovered.</p>}</div>
      </SessionTableToolbar>
      <div data-ui-contract="registry-scope-row" className="flex min-h-[61px] flex-wrap items-center justify-between gap-3 border-y border-border bg-surface-1/70 px-4 py-2.5">
        <span className="text-xs font-semibold text-foreground-secondary">{kind === 'guests' ? 'Guest accounts · guest_ prefix' : 'All RADIUS accounts'}</span>
        <span className="text-[10px] text-muted-foreground">Search, filters, metrics and CSV cover loaded accounts · limit {USER_REGISTRY_LIMIT.toLocaleString()}</span>
      </div>
      {healthy === false && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b border-destructive/30 bg-destructive/10 px-4 py-3 text-[11px] text-destructive"><span>{synced ? 'Sync failed. Displaying the last successful snapshot; account writes and exports are paused.' : 'Registry unavailable. No successful snapshot has been loaded.'}</span><Button type="button" size="sm" variant="outline" disabled={refreshing} onClick={() => void fetchData()}>Retry sync</Button></div>}
      {!profilesAvailable && <p role="status" className="border-b border-border px-4 py-2 text-[11px] text-muted-foreground">Profile inventory unavailable. Existing account assignments are retained.</p>}
      {users.length >= USER_REGISTRY_LIMIT && <p role="status" className="border-b border-border px-4 py-2 text-[11px] text-warning">The API sample reached {USER_REGISTRY_LIMIT.toLocaleString()} accounts. This view may not include the complete registry.</p>}
      {canWrite && <UserBulkActions selectedCount={selected.length} onAction={batch} onClear={() => setSelected([])} loading={busy || healthy !== true} />}
      <div className="mt-2 overflow-x-auto"><UserTable data={visibleUsers} loading={loading || authLoading} onEdit={record => { if (canWrite && !busy) setEditor({ record }); }}
        onDelete={deleteUser} onDeepInspect={inspect} onDisconnect={disconnect} selectedUsers={selected} onSelectionChange={selectionChange} canWrite={canWrite} busy={busy || healthy !== true} /></div>
    </div>
    {editor && canWrite && <UserConfigModal key={editor.record?.username ?? 'create'} isOpen kind={kind} editingUser={editor.record} initialValues={editor.initial}
      profiles={profiles} onSubmit={submit} isSubmitting={busy} onClose={() => setEditor(null)} />}
    {importOpen && canWrite && <UserImportModal isOpen onClose={() => setImportOpen(false)} onSuccess={() => void fetchData()} />}
    {settingsOpen && config && policyProfiles !== null && <GuestSettingsModal config={config} profiles={policyProfiles} onClose={() => setSettingsOpen(false)} onSaved={setConfig} />}
  </div>;
}
