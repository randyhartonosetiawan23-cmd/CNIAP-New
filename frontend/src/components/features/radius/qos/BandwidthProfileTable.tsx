import { OperationalTable as DataTable, type Column } from '../operations/OperationalTable';
import { RegistryTableActions } from '@/components/ui/RegistryTableActions';
import { SessionStatusBadge } from '../sessions/SessionTableCells';
import { sessionTableFooter } from '../sessions/SessionTableFooter';
import { formatProfileRate } from '../profiles/profile-workspace.utils';
import type { BandwidthProfile } from '@/types';
import { formatOperationalNumber } from '@/lib/formatters';

export function BandwidthProfileTable({ data, loading, onEdit, onDelete, onInspect, canWrite, busy }: {
  data: BandwidthProfile[]; loading: boolean; onEdit: (record: BandwidthProfile) => void; onDelete: (record: BandwidthProfile) => void;
  onInspect: (record: BandwidthProfile) => void; canWrite: boolean; busy: boolean;
}) {
  const columns: Column<BandwidthProfile>[] = [
    { header: 'Template', id: 'name', accessorKey: 'name', sortable: true, size: 280, cell: record => <div className="min-w-0 space-y-0.5"><button type="button" title={record.name} onClick={() => onInspect(record)} className="block max-w-full truncate text-left text-[13px] font-bold text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">{record.name}</button><p className="truncate text-[10px] text-muted-foreground" title={record.description ?? undefined}>{record.description || 'No description'}</p></div> },
    { header: 'Rate limits', id: 'download_limit', accessorKey: 'download_limit', sortable: true, size: 200, cell: record => <div className="space-y-0.5 font-mono text-[11px] text-foreground-secondary"><p>↓ {formatProfileRate(record.download_limit)}</p><p>↑ {formatProfileRate(record.upload_limit)}</p></div> },
    { header: 'Burst limits', id: 'download_burst_limit', accessorKey: 'download_burst_limit', sortable: true, size: 200, cell: record => record.download_burst_limit || record.upload_burst_limit ? <div className="space-y-0.5 font-mono text-[10px] text-muted-foreground"><p>↓ {formatProfileRate(record.download_burst_limit)} · {record.download_burst_time ?? '—'}s</p><p>↑ {formatProfileRate(record.upload_burst_limit)} · {record.upload_burst_time ?? '—'}s</p></div> : <span className="text-[11px] text-muted-foreground">Not configured</span> },
    { header: 'Priority', id: 'priority', accessorKey: 'priority', sortable: true, size: 110, cell: record => <SessionStatusBadge label={`P${record.priority ?? 8}`} title="1 is highest; 8 is lowest configured queue priority" /> },
    { header: 'Data cap', id: 'max_data_mb', accessorKey: 'max_data_mb', sortable: true, size: 140, cell: record => <span className="font-mono text-[11px] text-foreground-secondary">{record.max_data_mb != null && record.max_data_mb > 0 ? `${formatOperationalNumber(record.max_data_mb)} MB` : 'No explicit cap'}</span> },
  ];
  return <div className="[&_table]:min-w-[1120px]"><DataTable data={data} columns={columns} loading={loading} pageSize={10} minRows={6} density="compact" borderless footerOutside tableLayout="fixed" proportionalColumns actionsWidth={canWrite?148:80} stickyActions preservePageOnRefresh rowClassName="h-[72px]"
    emptyTitle="No matching templates" emptyDescription="Change the search or reset the filters to review loaded QoS templates."
    actions={record => <RegistryTableActions name={record.name} busy={busy} onInspect={() => onInspect(record)} onEdit={canWrite ? () => onEdit(record) : undefined} onDelete={canWrite ? () => onDelete(record) : undefined} />}
    footer={table => sessionTableFooter(table, { loaded: data.length, scope: 'matching templates', busy, allowPageJump: true })} /></div>;
}
