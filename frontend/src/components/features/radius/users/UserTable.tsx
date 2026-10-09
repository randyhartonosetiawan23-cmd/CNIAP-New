'use client';

import { useMemo } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Edit, TrashCan, Launch, Flash } from '@/lib/icons/carbon';
import type { RadiusUser } from '@/services/radius-api';
import { SessionIdentityCell, SessionStatusBadge } from '../sessions/SessionTableCells';
import { sessionTableFooter } from '../sessions/SessionTableFooter';
import { sessionBytes, sessionTimestamp } from '../sessions/session-utils';

interface UserTableProps {
  data: RadiusUser[]; loading: boolean; onEdit: (user: RadiusUser) => void; onDelete: (user: RadiusUser) => void;
  onDeepInspect: (username: string) => void; onDisconnect: (username: string) => void;
  selectedUsers: RadiusUser[]; onSelectionChange: (users: RadiusUser[]) => void; canWrite: boolean; busy: boolean;
}

export function UserTable({ data, loading, onEdit, onDelete, onDeepInspect, onDisconnect, selectedUsers, onSelectionChange, canWrite, busy }: UserTableProps) {
  const columns = useMemo((): Column<RadiusUser>[] => [
    { header: 'Account', id: 'username', accessorKey: 'username', sortable: true,
      cell: user => <SessionIdentityCell name={user.username} address={user.full_name} onInspect={() => onDeepInspect(user.username)} /> },
    { header: 'Comment', id: 'comment', accessorKey: 'comment', sortable: true,
      cell: user => <span className="block max-w-56 truncate text-[12px] text-foreground-secondary" title={user.comment ?? undefined}>{user.comment || '—'}</span> },
    { header: 'Department', id: 'department', accessorKey: 'department', sortable: true,
      cell: user => <span className="text-[12px] text-foreground-secondary">{user.department || '—'}</span> },
    { header: 'Authorization', id: 'is_active', accessorKey: 'is_active', sortable: true,
      cell: user => <SessionStatusBadge label={user.is_active ? 'Enabled' : 'Disabled'} tone={user.is_active ? 'success' : 'warning'} title="Account authorization; not live connectivity" /> },
    { header: 'Access groups', id: 'groups', accessorKey: 'groups', sortable: true,
      cell: user => <div className="flex max-w-56 flex-wrap gap-1">{user.groups?.length ? user.groups.map(group => <SessionStatusBadge key={group} label={group} />) : <span className="text-[11px] text-muted-foreground">No explicit groups</span>}</div> },
    { header: 'Sessions', id: 'active_sessions', accessorKey: 'active_sessions', sortable: true, align: 'right',
      cell: user => <span className="font-mono text-[12px] tabular-nums text-foreground-secondary">{user.active_sessions == null ? '—' : user.active_sessions}</span> },
    { header: 'Data usage (30d)', id: 'total_usage_30d', accessorKey: 'total_usage_30d', sortable: true, align: 'right',
      cell: user => <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-foreground-secondary">{sessionBytes(user.total_usage_30d)}</span> },
    { header: 'Created', id: 'created_at', accessorKey: 'created_at', sortable: true,
      cell: user => <div className="min-w-40 text-[10px] text-muted-foreground"><span className="font-mono">{sessionTimestamp(user.created_at)}</span>{user.created_by && <p>{user.created_by}</p>}</div> },
  ], [onDeepInspect]);
  return <DataTable data={data} columns={columns} loading={loading} enableRowSelection={canWrite && !busy}
    _selectedRows={selectedUsers} onSelectionChange={onSelectionChange} pageSize={10} minRows={6} density="compact" borderless footerOutside
    selectionSize="sm" selectionBoxClassName="h-3.5 w-3.5 border border-border bg-surface-1 shadow-none"
    emptyTitle="No matching accounts" emptyDescription="No accounts match this loaded registry scope. Change the search or reset the filters."
    actions={user => <div className="flex items-center justify-center gap-1">
      <Button type="button" variant="ghost" size="icon" aria-label={`Inspect ${user.username}`} title="Account details" onClick={() => onDeepInspect(user.username)} className="h-8 w-8 text-muted-foreground"><Launch size={14} /></Button>
      {canWrite && <>
        <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${user.username}`} title="Edit account" disabled={busy} onClick={() => onEdit(user)} className="h-8 w-8 text-muted-foreground"><Edit size={14} /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label={`Disconnect ${user.username}`} title="Request disconnect (up to 20 accounting sessions)" disabled={busy || user.active_sessions === 0} onClick={() => onDisconnect(user.username)} className="h-8 w-8 text-muted-foreground"><Flash size={14} /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label={`Delete ${user.username}`} title="Delete account" disabled={busy} onClick={() => onDelete(user)} className="h-8 w-8 text-destructive"><TrashCan size={14} /></Button>
      </>}
    </div>}
    footer={table => sessionTableFooter(table, { loaded: data.length, scope: 'matching accounts', busy })} />;
}
