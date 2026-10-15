import { OperationalTable as DataTable, type Column } from '../radius/operations/OperationalTable';
import { RegistryTableActions } from '@/components/ui/RegistryTableActions';
import { SessionStatusBadge } from '../radius/sessions/SessionTableCells';
import { sessionTableFooter } from '../radius/sessions/SessionTableFooter';
import type { PolicyRule } from '@/services/policy-api';
import { formatOperationalNumber } from '@/lib/formatters';

export function PolicyTable({ data, loading, onEdit, onInspect, onDelete, canWrite = false, busy = false }: {
  data: PolicyRule[]; loading: boolean; onEdit: (record: PolicyRule) => void; onInspect?: (record: PolicyRule) => void;
  onDelete?: (record: PolicyRule) => void; canWrite?: boolean; busy?: boolean; onRefresh?: () => void;
}) {
  const columns: Column<PolicyRule>[] = [
    { header: 'Priority', id: 'priority', accessorKey: 'priority', sortable: true, align: 'center', size: 112, cell: record => <span className="font-mono text-[12px] text-foreground-secondary">{record.priority}</span> },
    { header: 'Rule', id: 'name', accessorKey: 'name', sortable: true, size: 400, cell: record => <div className="min-w-0 space-y-0.5"><strong className="block truncate text-[13px] text-foreground" title={record.name}>{record.name}</strong><p className="truncate font-mono text-[10px] text-muted-foreground" title={record.slug}>{record.slug}</p></div> },
    { header: 'Scope', id: 'scope', accessorKey: 'scope', sortable: true, size: 148, cell: record => <SessionStatusBadge label={record.scope.replace('_', '-')} /> },
    { header: 'Effect', id: 'effect', accessorKey: 'effect', sortable: true, size: 108, cell: record => <SessionStatusBadge label={record.effect} tone={record.effect === 'permit' ? 'success' : record.effect === 'deny' ? 'danger' : 'neutral'} /> },
    { header: 'Recorded hits', id: 'hit_count', accessorKey: 'hit_count', sortable: true, align: 'right', size: 156, cell: record => <span className="font-mono text-[12px] text-foreground-secondary">{formatOperationalNumber(record.hit_count)}</span> },
    { header: 'Status', id: 'is_active', accessorKey: 'is_active', sortable: true, size: 108, cell: record => <SessionStatusBadge label={record.is_active ? 'Enabled' : 'Disabled'} tone={record.is_active ? 'success' : 'warning'} /> },
  ];
  return <div className="[&_table]:min-w-[1180px]"><DataTable data={data} columns={columns} loading={loading} pageSize={20} minRows={6} density="compact" borderless footerOutside tableLayout="fixed" proportionalColumns stickyActions actionsWidth={canWrite?148:80} preservePageOnRefresh rowClassName="h-[72px]"
    emptyTitle="No matching rules" emptyDescription="Search and filters apply to the loaded rule registry. Reset them to review all loaded rules."
    actions={record => <RegistryTableActions name={record.name} busy={busy} onInspect={onInspect ? () => onInspect(record) : undefined} onEdit={canWrite ? () => onEdit(record) : undefined} onDelete={canWrite && onDelete ? () => onDelete(record) : undefined} />}
    footer={table => sessionTableFooter(table, { loaded: data.length, scope: 'matching loaded rules', busy, allowPageJump: true })} /></div>;
}
