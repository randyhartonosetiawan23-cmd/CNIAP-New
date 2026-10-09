'use client';

import { useMemo } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Edit, TrashCan, Launch, Flash } from '@/lib/icons/carbon';
import type { RadiusUser } from '@/services/radius-api';
import { SessionStatusBadge } from '../sessions/SessionTableCells';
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
      cell: user => <div className="min-w-0 space-y-0.5 py-0.5">
        <button type="button" onClick={() => onDeepInspect(user.username)} title={user.username} className="block h-8 max-w-full overflow-hidden break-all text-left text-[12px] font-bold leading-4 text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-auto sm:truncate sm:text-[13px]">{user.username}</button>
        <div className="h-[30px] min-w-0 text-[10px] leading-[15px] text-muted-foreground">
          <p data-account-metadata="name" className="truncate" title={user.full_name || undefined}>{user.full_name || (user.username.toLowerCase().startsWith('guest_') ? 'Guest account' : 'Name not recorded')}</p>
          {user.department && <p data-account-metadata="department" className="truncate" title={user.department}>{user.department}</p>}
        </div>
        {user.comment && <span className="sr-only">Comment: {user.comment}</span>}
      </div> },
    { header: 'Access groups', id: 'groups', accessorKey: 'groups', sortable: true, size: 148,
      cell: user => <div className="flex min-w-0 items-center gap-1" title={(user.groups ?? []).join(', ')}>{user.groups?.length ? <><span className="max-w-full truncate rounded border border-border bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-foreground-secondary">{user.groups[0]}</span>{user.groups.length > 1 && <span className="shrink-0 text-[10px] text-muted-foreground">+{user.groups.length - 1}</span>}</> : <span className="text-[11px] text-muted-foreground">No groups</span>}</div> },
    { header: 'Authorization', id: 'is_active', accessorKey: 'is_active', sortable: true, size: 142,
      cell: user => <SessionStatusBadge label={user.is_active ? 'Enabled' : 'Disabled'} tone={user.is_active ? 'success' : 'warning'} title="Account authorization; not live connectivity" /> },
    { header: 'Sessions', id: 'active_sessions', accessorKey: 'active_sessions', sortable: true, align: 'center', size: 108,
      cell: user => <span title="Open accounting records" className={`font-mono text-[12px] tabular-nums ${(user.active_sessions ?? 0) > 0 ? 'font-bold text-sky-400' : 'text-muted-foreground'}`}>{user.active_sessions == null ? '—' : user.active_sessions.toLocaleString()}</span> },
    { header: 'Monthly usage', id: 'total_usage_30d', accessorKey: 'total_usage_30d', sortable: true, align: 'right', size: 156,
      cell: user => <span title="Current calendar month (UTC)" className="whitespace-nowrap font-mono text-[12px] tabular-nums text-foreground-secondary">{sessionBytes(user.total_usage_30d)}</span> },
    { header: 'Created', id: 'created_at', accessorKey: 'created_at', sortable: true, size: 164,
      cell: user => <div className="min-w-0 space-y-0.5 text-[10px] text-muted-foreground" title={sessionTimestamp(user.created_at)}><span className="block truncate font-mono">{user.created_at ? new Date(user.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not recorded'}</span>{user.created_by && <p className="truncate" title={user.created_by}>{user.created_by}</p>}</div> },
  ], [onDeepInspect]);
  return <div className="[&_table]:min-w-[1104px]">
    <DataTable data={data} columns={columns} loading={loading} enableRowSelection={canWrite && !busy}
      _selectedRows={selectedUsers} onSelectionChange={onSelectionChange} pageSize={10} minRows={6} density="compact" borderless footerOutside tableLayout="fixed" actionsWidth={176} rowClassName="h-[88px] sm:h-[72px]" preservePageOnRefresh stickyActions
      selectionSize="sm" selectionBoxClassName="h-3.5 w-3.5 border border-border bg-surface-1 shadow-none"
      emptyTitle="No matching accounts" emptyDescription="No accounts match this loaded registry scope. Change the search or reset the filters."
      actions={user => <div className="flex items-center justify-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        {canWrite && <>
          <Button type="button" variant="ghost" size="icon" aria-label={`Disconnect ${user.username}`} title="Request disconnect (up to 20 accounting sessions)" disabled={busy || user.active_sessions === 0} onClick={() => onDisconnect(user.username)} className="h-8 w-8 shrink-0 text-muted-foreground"><Flash size={14} /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${user.username}`} title="Edit account" disabled={busy} onClick={() => onEdit(user)} className="h-8 w-8 shrink-0 text-muted-foreground"><Edit size={14} /></Button>
        </>}
        <Button type="button" variant="ghost" size="icon" aria-label={`Inspect ${user.username}`} title="Account details, comments and policies" onClick={() => onDeepInspect(user.username)} className="h-8 w-8 shrink-0 text-muted-foreground"><Launch size={14} /></Button>
        {canWrite && <Button type="button" variant="ghost" size="icon" aria-label={`Delete ${user.username}`} title="Delete account" disabled={busy} onClick={() => onDelete(user)} className="h-8 w-8 shrink-0 text-muted-foreground hover:text-rose-400 focus-visible:text-rose-400"><TrashCan size={14} /></Button>}
      </div>}
      footer={table => sessionTableFooter(table, { loaded: data.length, scope: 'matching accounts', busy, allowPageJump: true })} />
  </div>;
}
