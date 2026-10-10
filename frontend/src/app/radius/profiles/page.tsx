'use client';

import { useMemo, useState } from 'react';
import { useRouter } from '@/lib/next-compat';
import { useWorkspaceLocation } from '@/hooks/useWorkspaceLocation';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { useOperationalAction, useOperationalQuery } from '@/hooks/useOperationalQuery';
import { ProfileControlHeader, ProfileViewNavigation } from '@/components/features/radius/profiles/ProfileControlHeader';
import { ProfileObservabilityGrid } from '@/components/features/radius/profiles/ProfileObservabilityGrid';
import { BandwidthObservabilityGrid } from '@/components/features/radius/profiles/BandwidthObservabilityGrid';
import { ProfileTable } from '@/components/features/radius/profiles/ProfileTable';
import { BandwidthProfileTable } from '@/components/features/radius/qos/BandwidthProfileTable';
import { ProfileCreateModal } from '@/components/features/radius/profiles/ProfileCreateModal';
import { BandwidthProfileModal } from '@/components/features/radius/qos/BandwidthProfileModal';
import { SessionTableToolbar, SessionFilterSelect, SessionFilterInput } from '@/components/features/radius/sessions/SessionTableToolbar';
import { RegistryQueryStatus } from '@/components/ui/RegistryQueryStatus';
import { RegistryRecordDialog } from '@/components/ui/RegistryRecordDialog';
import { DEFAULT_PROFILE_FILTERS, type ProfileFilters } from '@/components/features/radius/profiles/profile-management.types';
import { DEFAULT_BANDWIDTH_FILTERS, type BandwidthFilters } from '@/components/features/radius/qos/bandwidth-inventory.types';
import { filterProfiles, filterBandwidth, newProfileValues, profileValues, PROFILE_LIST_LIMIT } from '@/components/features/radius/profiles/profile-workspace.utils';
import { getRadiusProfiles, getBandwidthProfiles, createRadiusProfile, updateRadiusProfile, deleteRadiusProfile, createBandwidthProfile, updateBandwidthProfile, deleteBandwidthProfile } from '@/services/radius-api';
import type { RadiusProfile, RadiusProfileCreate, BandwidthProfile, BandwidthProfileCreate } from '@/types';

const readProfiles = (signal: AbortSignal) => getRadiusProfiles({ limit: PROFILE_LIST_LIMIT, signal });
const readBandwidth = (signal: AbortSignal) => getBandwidthProfiles({ limit: PROFILE_LIST_LIMIT, signal });
const all = { value: 'all', label: 'All' };
const EMPTY_PROFILES: RadiusProfile[] = [], EMPTY_BANDWIDTH: BandwidthProfile[] = [];

export default function RadiusProfilesPage() {
  const { user, loading, hasPermission } = useAuth();
  if (loading) return <p role="status" className="p-5 text-sm text-muted-foreground">Checking profile access…</p>;
  if (!hasPermission('radius:read')) return <p role="alert" className="p-5 text-sm text-muted-foreground">RADIUS read permission is required to view profiles.</p>;
  return <ProfilesWorkspace key={user?.public_id ?? user?.id} canWrite={hasPermission('radius:write')} />;
}

function ProfilesWorkspace({ canWrite }: { canWrite: boolean }) {
  const router = useRouter(), { params, update } = useWorkspaceLocation();
  const { showSuccess, showError } = useToast(), { confirmDelete } = useConfirmAction();
  const activeTab = params.get('view') === 'qos' ? 'qos' : 'groups';
  const urlSearch = params.get('search') ?? '';
  const [cadence, setCadence] = useState<'30' | '45' | '60'>('30');
  const [profileFilters, setProfileFilters] = useState<ProfileFilters>({ ...DEFAULT_PROFILE_FILTERS, query: activeTab === 'groups' ? urlSearch : '' });
  const [bandwidthFilters, setBandwidthFilters] = useState<BandwidthFilters>({ ...DEFAULT_BANDWIDTH_FILTERS, query: activeTab === 'qos' ? urlSearch : '' });
  const [filterOpen, setFilterOpen] = useState(false);
  const [editor, setEditor] = useState<{ kind: 'profile'; record: RadiusProfile | null } | { kind: 'bandwidth'; record: BandwidthProfile | null } | null>(null);
  const [inspection, setInspection] = useState<RadiusProfile | BandwidthProfile | null>(null);
  const mutation = useOperationalAction('radius:write', ['radius-profiles', 'bandwidth-profiles']);
  const profileQuery = useOperationalQuery(['radius-profiles'], 'radius:read', readProfiles, { interval: mutation.isPending ? false : Number(cadence) * 1000 });
  const bandwidthQuery = useOperationalQuery(['bandwidth-profiles'], 'radius:read', readBandwidth, { interval: mutation.isPending ? false : Number(cadence) * 1000 });
  const profiles = profileQuery.data ?? EMPTY_PROFILES, bandwidth = bandwidthQuery.data ?? EMPTY_BANDWIDTH;
  const matchingProfiles = useMemo(() => filterProfiles(profiles, { ...profileFilters, query: activeTab === 'groups' ? urlSearch : profileFilters.query }), [profiles, profileFilters, activeTab, urlSearch]);
  const matchingBandwidth = useMemo(() => filterBandwidth(bandwidth, { ...bandwidthFilters, query: activeTab === 'qos' ? urlSearch : bandwidthFilters.query }), [bandwidth, bandwidthFilters, activeTab, urlSearch]);
  const selectedQuery = activeTab === 'groups' ? profileQuery : bandwidthQuery;
  const busy = mutation.isPending;
  const healthy = selectedQuery.isError || (activeTab === 'groups' && bandwidthQuery.isError) ? false : selectedQuery.dataUpdatedAt ? true : null;
  const lastSync = selectedQuery.dataUpdatedAt ? new Date(selectedQuery.dataUpdatedAt).toLocaleTimeString('en-GB', { hour12: false }) : 'Never';
  const count = activeTab === 'groups' ? matchingProfiles.length : matchingBandwidth.length;
  const total = activeTab === 'groups' ? profiles.length : bandwidth.length;
  const filterCount = activeTab === 'groups' ? Number(!!profileFilters.statuses.length) + Number(profileFilters.withQos != null) : Number(!!bandwidthFilters.priorities.length) + Number(bandwidthFilters.hasBurst != null) + Number(bandwidthFilters.minDownload != null || bandwidthFilters.maxDownload != null);
  const search = urlSearch;
  const changeSearch = (query: string) => { if (activeTab === 'groups') setProfileFilters(previous => ({ ...previous, query })); else setBandwidthFilters(previous => ({ ...previous, query })); update({ search: query || null }); };
  const resetFilters = () => { if (activeTab === 'groups') setProfileFilters(DEFAULT_PROFILE_FILTERS); else setBandwidthFilters(DEFAULT_BANDWIDTH_FILTERS); update({ search: null }); };
  const refresh = () => { if (!busy) { void profileQuery.refetch(); void bandwidthQuery.refetch(); } };
  const saveProfile = async (value: RadiusProfileCreate) => {
    if (editor?.kind !== 'profile') throw new Error('Select a profile editor first.');
    await mutation.mutateAsync(() => editor.record ? updateRadiusProfile(editor.record.id, value) : createRadiusProfile(value));
    showSuccess('Profile saved', `${value.name} saved to the RADIUS registry.`);
  };
  const saveBandwidth = async (value: BandwidthProfileCreate) => {
    if (editor?.kind !== 'bandwidth') throw new Error('Select a template editor first.');
    await mutation.mutateAsync(() => editor.record ? updateBandwidthProfile(editor.record.id, value) : createBandwidthProfile(value));
    showSuccess('Template saved', `${value.name} saved to the bandwidth registry.`);
  };
  const remove = (record: RadiusProfile | BandwidthProfile, kind: 'profile' | 'bandwidth') => {
    if (!canWrite || busy) return;
    confirmDelete(record.name, async () => {
      try { await mutation.mutateAsync(() => kind === 'profile' ? deleteRadiusProfile(record.id) : deleteBandwidthProfile(record.id)); showSuccess('Record removed', `${record.name} removed from the registry.`); }
      catch (failure) { showError('Delete failed', failure instanceof Error ? failure.message : 'The record could not be removed.'); }
    }, kind === 'profile' ? 'Assigned users will be affected. Review those assignments before removing this profile.' : 'A template referenced by a service profile cannot be removed.');
  };
  const switchTab = (value: 'groups' | 'qos') => {
    if (value === activeTab) { setFilterOpen(false); return; }
    if (activeTab === 'groups') setProfileFilters(previous => ({ ...previous, query: urlSearch })); else setBandwidthFilters(previous => ({ ...previous, query: urlSearch }));
    update({ view: value === 'qos' ? 'qos' : null, search: value === 'groups' ? profileFilters.query || null : bandwidthFilters.query || null }); setFilterOpen(false);
  };
  return <div className="session-workspace flex min-h-screen min-w-0 flex-col gap-0 overflow-hidden bg-surface-0 text-foreground">
    <ProfileControlHeader activeTab={activeTab} onAdd={() => setEditor(activeTab === 'groups' ? { kind: 'profile', record: null } : { kind: 'bandwidth', record: null })} onRefresh={refresh} healthy={healthy} lastSync={lastSync} refreshing={profileQuery.isFetching || bandwidthQuery.isFetching || busy} canWrite={canWrite} cadence={cadence} onCadence={setCadence} disabled={busy} />
    <main className="min-w-0 flex-1 bg-surface-0">
      <section className="border-b border-border bg-surface-0">{activeTab === 'groups' ? <ProfileObservabilityGrid profiles={profiles} loading={profileQuery.isLoading} available={profileQuery.data != null} /> : <BandwidthObservabilityGrid profiles={bandwidth} loading={bandwidthQuery.isLoading} available={bandwidthQuery.data != null} />}</section>
      <div className="min-w-0 bg-surface-0">
        <SessionTableToolbar title={activeTab === 'groups' ? 'Service profiles' : 'QoS templates'} summary={`${count} matching · ${total} loaded`} search={search} searchLabel={activeTab === 'groups' ? 'Search service profiles' : 'Search QoS templates'} placeholder={activeTab === 'groups' ? 'Search name, description, or vendor settings…' : 'Search template name or description…'} onSearch={changeSearch} filterCount={filterCount} hasFilters={!!search || filterCount > 0} onReset={resetFilters} filterOpen={filterOpen} onFilterOpen={setFilterOpen} filterDescription="Filters apply to the loaded configuration snapshot." disabled={busy}>
          {activeTab === 'groups' ? <>
            <SessionFilterSelect label="Profile status" value={profileFilters.statuses[0] ?? 'all'} onChange={value => setProfileFilters(previous => ({ ...previous, statuses: value === 'all' ? [] : [value as 'active' | 'disabled'] }))} options={[all, { value: 'active', label: 'Enabled' }, { value: 'disabled', label: 'Disabled' }]} />
            <SessionFilterSelect label="QoS assignment" value={profileFilters.withQos == null ? 'all' : String(profileFilters.withQos)} onChange={value => setProfileFilters(previous => ({ ...previous, withQos: value === 'all' ? null : value === 'true' }))} options={[all, { value: 'true', label: 'Linked' }, { value: 'false', label: 'Unassigned' }]} />
          </> : <>
            <SessionFilterSelect label="Queue priority" value={String(bandwidthFilters.priorities[0] ?? 'all')} onChange={value => setBandwidthFilters(previous => ({ ...previous, priorities: value === 'all' ? [] : [Number(value)] }))} options={[all, ...[1, 2, 3, 4, 5, 6, 7, 8].map(value => ({ value: String(value), label: `Priority ${value}` }))]} />
            <SessionFilterSelect label="Burst settings" value={bandwidthFilters.hasBurst == null ? 'all' : String(bandwidthFilters.hasBurst)} onChange={value => setBandwidthFilters(previous => ({ ...previous, hasBurst: value === 'all' ? null : value === 'true' }))} options={[all, { value: 'true', label: 'Configured' }, { value: 'false', label: 'Not configured' }]} />
            {(['minDownload', 'maxDownload'] as const).map((key, index) => <SessionFilterInput key={key} label={index === 0 ? 'Minimum download (Mbps)' : 'Maximum download (Mbps)'} value={bandwidthFilters[key] == null ? '' : String(bandwidthFilters[key]! / 1000000)} onChange={value => { const number = Number(value); if (!value || (Number.isFinite(number) && number >= 0)) setBandwidthFilters(previous => ({ ...previous, [key]: value ? number * 1000000 : null })); }} placeholder="No bound" />)}
          </>}
        </SessionTableToolbar>
        <ProfileViewNavigation activeTab={activeTab} onTabChange={switchTab} summary={selectedQuery.isFetching ? 'Refreshing configuration…' : `${total} loaded${total >= PROFILE_LIST_LIMIT ? ' · list limit reached' : ''}`} />
        <RegistryQueryStatus name="Service profiles" failed={profileQuery.isError} available={profileQuery.data != null} refreshing={profileQuery.isFetching} onRetry={() => void profileQuery.refetch()} />
        <RegistryQueryStatus name="QoS templates" failed={bandwidthQuery.isError} available={bandwidthQuery.data != null} refreshing={bandwidthQuery.isFetching} onRetry={() => void bandwidthQuery.refetch()} />
        <section id="profile-panel-groups" role="tabpanel" aria-labelledby="profile-tab-groups" tabIndex={0} hidden={activeTab !== 'groups'} className="mt-2">
          {activeTab === 'groups' && <ProfileTable data={matchingProfiles} bwProfiles={bandwidth} bandwidthAvailable={bandwidthQuery.data != null} loading={profileQuery.isLoading} onEdit={record => setEditor({ kind: 'profile', record })} onDelete={record => remove(record, 'profile')} onInspect={setInspection} onOpenDetails={record => router.push(`/radius/profiles/${encodeURIComponent(record.name)}`)} canWrite={canWrite} busy={busy} />}
        </section>
        <section id="profile-panel-qos" role="tabpanel" aria-labelledby="profile-tab-qos" tabIndex={0} hidden={activeTab !== 'qos'} className="mt-2">
          {activeTab === 'qos' && <BandwidthProfileTable data={matchingBandwidth} loading={bandwidthQuery.isLoading} onEdit={record => setEditor({ kind: 'bandwidth', record })} onDelete={record => remove(record, 'bandwidth')} onInspect={setInspection} canWrite={canWrite} busy={busy} />}
        </section>
      </div>
    </main>
    {canWrite && editor?.kind === 'profile' && <ProfileCreateModal key={editor.record?.id ?? 'new'} isOpen onClose={() => setEditor(null)} onSubmit={saveProfile} initialData={editor.record ? profileValues(editor.record) : newProfileValues()} isEditing={editor.record != null} bwProfiles={bandwidth} isSubmitting={busy} onManageTemplates={() => switchTab('qos')} />}
    {canWrite && editor?.kind === 'bandwidth' && <BandwidthProfileModal key={editor.record?.id ?? 'new'} isOpen onClose={() => setEditor(null)} onSubmit={saveBandwidth} initialData={editor.record} isSubmitting={busy} />}
    <RegistryRecordDialog record={inspection} onClose={() => setInspection(null)} title={inspection ? `Inspect ${inspection.name}` : 'Inspect record'} />
  </div>;
}
