import { RegistryPageHeader } from '@/components/ui/RegistryPageHeader';
import { Button } from '@/components/ui/Button';
import { Layers, Add } from '@/lib/icons/carbon';

export function ProfileControlHeader({ activeTab, onAdd, onRefresh, healthy, lastSync, refreshing, canWrite, cadence, onCadence, disabled }: {
  activeTab: 'groups' | 'qos'; onAdd: () => void; onRefresh: () => void; healthy: boolean | null; lastSync: string;
  refreshing: boolean; canWrite: boolean; cadence: '30' | '45' | '60'; onCadence: (value: '30' | '45' | '60') => void; disabled: boolean;
}) {
  return <RegistryPageHeader title="RADIUS Profiles" description="Access groups and bandwidth templates" icon={<Layers size={16} />} healthy={healthy} lastSync={lastSync} refreshing={refreshing} onRefresh={onRefresh} cadence={cadence} onCadence={onCadence}>
    {canWrite && <Button type="button" size="sm" disabled={disabled} onClick={onAdd} aria-label={activeTab === 'groups' ? 'Create profile' : 'Create QoS template'} className="h-9 gap-2 whitespace-nowrap px-4 text-[11px]"><Add size={15} />{activeTab === 'groups' ? 'Add profile' : 'Add template'}</Button>}
  </RegistryPageHeader>;
}

const profileTabOrder = ['groups', 'qos'] as const;
const profileTabIds = { groups: 'profile-tab-groups', qos: 'profile-tab-qos' } as const;
const profilePanelIds = { groups: 'profile-panel-groups', qos: 'profile-panel-qos' } as const;

export function ProfileViewNavigation({ activeTab, onTabChange, summary }: { activeTab: 'groups' | 'qos'; onTabChange: (value: 'groups' | 'qos') => void; summary: string }) {
  const navigate = (event: React.KeyboardEvent<HTMLButtonElement>, current: 'groups' | 'qos') => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); const index = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : (profileTabOrder.indexOf(current) + (event.key === 'ArrowRight' ? 1 : -1) + 2) % 2;
    const next = profileTabOrder[index]; onTabChange(next); document.getElementById(profileTabIds[next])?.focus();
  };
  return <div className="flex min-h-[61px] flex-wrap items-center justify-between gap-3 border-y border-border bg-surface-1/70 px-4 py-2.5">
    <div className="flex flex-wrap items-center gap-3"><span className="text-xs font-semibold text-foreground-secondary">Registry view</span><div role="tablist" aria-label="Profile management views" className="flex border border-border bg-surface-0 p-0.5">
      <button type="button" id={profileTabIds.groups} role="tab" aria-selected={activeTab === 'groups'} aria-controls={profilePanelIds.groups} tabIndex={activeTab === 'groups' ? 0 : -1} onClick={() => onTabChange('groups')} onKeyDown={event => navigate(event, 'groups')} className={`h-8 px-3 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeTab === 'groups' ? 'bg-surface-highlight text-foreground' : 'text-muted-foreground hover:bg-surface-highlight'}`}>Service Policies</button>
      <button type="button" id={profileTabIds.qos} role="tab" aria-selected={activeTab === 'qos'} aria-controls={profilePanelIds.qos} tabIndex={activeTab === 'qos' ? 0 : -1} onClick={() => onTabChange('qos')} onKeyDown={event => navigate(event, 'qos')} className={`h-8 px-3 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeTab === 'qos' ? 'bg-surface-highlight text-foreground' : 'text-muted-foreground hover:bg-surface-highlight'}`}>QoS Templates</button>
    </div></div><span role="status" className="text-[10px] text-muted-foreground">{summary}</span>
  </div>;
}
