import { OperationalTable as DataTable, type Column } from '../operations/OperationalTable';
import { RegistryTableActions } from '@/components/ui/RegistryTableActions';
import { SessionStatusBadge } from '../sessions/SessionTableCells';
import { sessionTableFooter } from '../sessions/SessionTableFooter';
import { formatProfileRate } from './profile-workspace.utils';
import type { RadiusProfileRow } from './profile-management.types';
import type { BandwidthProfile } from '@/types';
import { formatOperationalNumber } from '@/lib/formatters';

export function ProfileTable({ data, bwProfiles, loading, onEdit, onDelete, onInspect, onOpenDetails, canWrite, busy, bandwidthAvailable }: {
  data: RadiusProfileRow[]; bwProfiles: BandwidthProfile[]; loading: boolean; onEdit: (record: RadiusProfileRow) => void;
  onDelete: (record: RadiusProfileRow) => void; onInspect: (record: RadiusProfileRow) => void; onOpenDetails?: (record: RadiusProfileRow) => void; canWrite: boolean; busy: boolean; bandwidthAvailable: boolean;
}) {
  const columns: Column<RadiusProfileRow>[] = [
    { header: 'Profile', id: 'name', accessorKey: 'name', sortable: true, size: 280, cell: record => <div className="min-w-0 space-y-0.5"><button type="button" onClick={() => (onOpenDetails ?? onInspect)(record)} className="block max-w-full truncate text-left text-[13px] font-bold text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring" title={record.name}>{record.name}</button><p className="truncate text-[10px] text-muted-foreground" title={record.description ?? undefined}>{record.description || 'No description'}</p></div> },
    { header: 'QoS template', id: 'bandwidth_profile_id', accessorKey: 'bandwidth_profile_id', sortable: true, size: 220, cell: record => {
      const template = bwProfiles.find(value => value.id === record.bandwidth_profile_id);
      return record.bandwidth_profile_id == null ? <span className="text-[11px] text-muted-foreground">No template assigned</span> : template ? <div className="min-w-0 space-y-0.5"><span className="block truncate text-[12px] font-semibold text-foreground-secondary" title={template.name}>{template.name}</span><p className="font-mono text-[10px] text-muted-foreground">↓ {formatProfileRate(template.download_limit)} · ↑ {formatProfileRate(template.upload_limit)}</p></div> : <span className="text-[11px] text-muted-foreground">Template #{record.bandwidth_profile_id}{bandwidthAvailable ? ' not in loaded inventory' : ' · inventory unavailable'}</span>;
    } },
    { header: 'Session policy', id: 'simultaneous_use', accessorKey: 'simultaneous_use', sortable: true, size: 280, cell: record => <div className="min-w-0 space-y-1 text-[11px] text-foreground-secondary"><p className="truncate">{record.simultaneous_use == null ? 'No explicit device limit' : `${formatOperationalNumber(record.simultaneous_use)} ${record.simultaneous_use === 1 ? 'device' : 'devices'} per user`}</p><div data-profile-policy-badges className="flex items-center gap-1 whitespace-nowrap">{record.auto_disconnect_oldest && <SessionStatusBadge label="Disconnect oldest" />}{record.dynamic_bandwidth_split && <SessionStatusBadge label="Bandwidth split" />}</div></div> },
    { header: 'Vendor attributes', id: 'mikrotik_group', accessorKey: 'mikrotik_group', sortable: true, size: 200, cell: record => <div className="min-w-0 space-y-0.5 text-[10px] text-muted-foreground"><p className="truncate" title={record.mikrotik_group ?? undefined}>Group: {record.mikrotik_group || 'Not set'}</p><p className="truncate" title={record.mikrotik_address_list ?? undefined}>Address list: {record.mikrotik_address_list || 'Not set'}</p></div> },
    { header: 'Status', id: 'is_active', accessorKey: 'is_active', sortable: true, size: 110, cell: record => <SessionStatusBadge label={record.is_active ? 'Enabled' : 'Disabled'} tone={record.is_active ? 'success' : 'warning'} /> },
  ];
  return <div className="[&_table]:min-w-[1240px]"><DataTable data={data} columns={columns} loading={loading} pageSize={10} minRows={6} density="compact" borderless footerOutside tableLayout="fixed" proportionalColumns actionsWidth={canWrite?148:80} stickyActions preservePageOnRefresh rowClassName="h-[72px]"
    emptyTitle="No matching profiles" emptyDescription="Change the search or reset filters to review the loaded profile inventory."
    actions={record => <RegistryTableActions name={record.name} busy={busy} onInspect={() => onInspect(record)} onEdit={canWrite ? () => onEdit(record) : undefined} onDelete={canWrite ? () => onDelete(record) : undefined} />}
    footer={table => sessionTableFooter(table, { loaded: data.length, scope: 'matching profiles', busy, allowPageJump: true })} /></div>;
}
