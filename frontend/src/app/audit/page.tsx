// [2026-08-20] Antigravity
// CHANGE  : Refactored Global Audit & Security page to clean industrial NOC design standards with live telemetry metrics and JSON payload inspector.
// REASON  : Eliminate AI design patterns, glowing borders, and code duplication in favor of compact, purposeful network management UI.
// IMPACT  : /audit page data validity, visual cleanliness, and investigation ergonomics.
// REF     : NOC-AUDIT-PAGE-PURPOSE-BUILT-2026-08-20

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align audit route surfaces and controls with the shared enterprise visual contract.
// REASON  : The route retained bespoke hex/zinc surfaces and inconsistent control geometry.
// IMPACT  : Audit route presentation and accessibility only; audit data, actions, and permission behavior are unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Column } from '@/components/ui/DataTable';
import { DataTable } from '@/components/ui/DataTable';
import type { DateRange } from '@/components/ui/DateRangePicker';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input } from '@/components/ui/Input';
import { TabPanel, useTabs } from '@/components/ui/Tabs';
import { useToast } from '@/context/ToastContext';
import { auditService } from '@/services/audit-api';
import type { AuditLog, IpAccessRule } from '@/services/audit-api';
import { endOfDay, format, startOfDay, subDays } from 'date-fns';
import { useSearchParams } from '@/lib/next-compat';
import {
  Events,
  Security as Shield,
  Time as Clock,
  DocumentExport as Download,
  Filter,
  Search,
  Renew as Refresh,
  Code,
  Copy,
  Checkmark,
  Close,
  TrashCan as Trash,
  Add as Plus,
  Compare,
} from '@/lib/icons/carbon';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogClose,
} from '@/components/ui/Dialog';
import { cn } from '@/lib/utils';

// ─── Quick Copy Helper ───────────────────────────────────────────────────────

function QuickCopy({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!text || text === '-' || text === '--') return;
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? 'Copied' : `Copy ${label || text}`}
      aria-label={copied ? 'Copied' : `Copy ${label || text}`}
      className="inline-flex min-h-6 min-w-6 items-center justify-center p-1 rounded-none text-foreground-muted hover:text-foreground hover:bg-surface-highlight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background shrink-0"
    >
      {copied ? (
        <Checkmark size={11} className="text-emerald-400 shrink-0" />
      ) : (
        <Copy size={11} className="opacity-40 hover:opacity-100 transition-opacity shrink-0 text-foreground-secondary" />
      )}
    </button>
  );
}

// ─── Action Badge Helper ─────────────────────────────────────────────────────

function getActionBadge(action: string) {
  const actionLower = action.toLowerCase();
  let colorClass = "bg-surface-2 text-foreground-secondary border-border-strong";

  if (actionLower.includes('create') || actionLower.includes('add') || actionLower.includes('register')) {
    colorClass = "bg-emerald-950/50 text-emerald-300 border-emerald-800/60";
  } else if (actionLower.includes('delete') || actionLower.includes('remove')) {
    colorClass = "bg-rose-950/50 text-rose-300 border-rose-800/60";
  } else if (actionLower.includes('update') || actionLower.includes('modify')) {
    colorClass = "bg-amber-950/50 text-amber-300 border-amber-800/60";
  } else if (actionLower.includes('login') || actionLower.includes('auth')) {
    colorClass = "bg-sky-950/50 text-sky-300 border-sky-800/60";
  }

  return (
    <span className={cn("px-1.5 py-0.2 text-[9.5px] font-mono font-medium rounded-none border uppercase", colorClass)}>
      {action}
    </span>
  );
}

// ─── Helper to parse forensic diff ──────────────────────────────────────────

interface DiffField {
  field: string;
  before: string;
  after: string;
}

function extractDiffFields(detailsStr: string | null | undefined): { diffs: DiffField[]; parsedJson: unknown } {
  if (!detailsStr) return { diffs: [], parsedJson: null };
  try {
    const data = typeof detailsStr === 'string' ? JSON.parse(detailsStr) : detailsStr;
    const diffs: DiffField[] = [];

    if (data && typeof data === 'object') {
      // Pattern 1: { changes: { ip: { old: '...', new: '...' } } }
      if ('changes' in data && typeof data.changes === 'object' && data.changes !== null) {
        for (const [key, val] of Object.entries(data.changes)) {
          if (val && typeof val === 'object') {
            const v = val as Record<string, unknown>;
            const beforeVal = v.old ?? v.before ?? v.from ?? '—';
            const afterVal = v.new ?? v.after ?? v.to ?? '—';
            diffs.push({
              field: key,
              before: typeof beforeVal === 'object' ? JSON.stringify(beforeVal) : String(beforeVal),
              after: typeof afterVal === 'object' ? JSON.stringify(afterVal) : String(afterVal),
            });
          }
        }
      }
      // Pattern 2: { old_values: { ... }, new_values: { ... } }
      else if ('old_values' in data && 'new_values' in data) {
        const oldV = (data.old_values || {}) as Record<string, unknown>;
        const newV = (data.new_values || {}) as Record<string, unknown>;
        const allKeys = Array.from(new Set([...Object.keys(oldV), ...Object.keys(newV)]));
        for (const key of allKeys) {
          diffs.push({
            field: key,
            before: oldV[key] !== undefined ? String(oldV[key]) : '—',
            after: newV[key] !== undefined ? String(newV[key]) : '—',
          });
        }
      }
    }
    return { diffs, parsedJson: data };
  } catch {
    return { diffs: [], parsedJson: detailsStr };
  }
}

// ─── Event Detail Inspector Dialog ──────────────────────────────────────────

function AuditDetailDialog({
  log,
  onClose,
}: {
  log: AuditLog | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [activeView, setActiveView] = useState<'payload' | 'diff'>('payload');

  if (!log) return null;

  const { diffs, parsedJson } = extractDiffFields(log.details);

  const handleCopyJson = () => {
    void navigator.clipboard.writeText(JSON.stringify(log, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Dialog open={!!log} onOpenChange={onClose}>
      <DialogContent className="w-full max-w-2xl bg-surface-1 border border-border p-0 overflow-hidden shadow-none rounded-none">
        <DialogTitle className="sr-only">Audit Event #{log.id}</DialogTitle>
        <div className="bg-surface-2 px-4 py-2.5 border-b border-border flex items-center justify-between font-mono text-xs">
          <div className="flex items-center gap-2 text-foreground font-bold">
            <Code size={14} className="text-foreground-secondary" />
            <span>Audit Event #{log.id} Payload</span>
          </div>
          <div className="flex items-center gap-2">
            {diffs.length > 0 && (
              <div className="flex items-center bg-surface-1 border border-border rounded-none p-0.5 text-[9.5px]">
                <button
                  type="button"
                  onClick={() => setActiveView('payload')}
                  className={cn("px-2 py-0.5 rounded-none transition-colors", activeView === 'payload' ? "bg-surface-highlight text-foreground font-bold" : "text-foreground-muted hover:text-foreground-secondary")}
                >
                  Raw JSON
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('diff')}
                  className={cn("px-2 py-0.5 rounded-none transition-colors flex items-center gap-1", activeView === 'diff' ? "bg-surface-highlight text-foreground font-bold" : "text-foreground-muted hover:text-foreground-secondary")}
                >
                  <Compare size={10} />
                  <span>Diff ({diffs.length})</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex min-h-9 items-center gap-1 px-2.5 py-0.5 rounded-none bg-surface-highlight hover:bg-surface-2 text-[10px] font-mono text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {copied ? <Checkmark size={11} className="text-emerald-400" /> : <Copy size={11} />}
              <span>{copied ? 'Copied' : 'Copy JSON'}</span>
            </button>
            <DialogClose className="min-h-9 min-w-9 p-1 text-foreground-secondary hover:text-foreground rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
              <Close size={14} />
            </DialogClose>
          </div>
        </div>

        <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto custom-scrollbar font-mono text-[11px]">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2 bg-surface-0/60 border border-border rounded-none text-[10px] text-foreground-secondary">
            <div>
              <span className="text-foreground-muted block text-[9px] uppercase font-semibold">Timestamp</span>
              <span className="text-foreground tabular-nums">{format(new Date(log.timestamp), 'yyyy-MM-dd HH:mm:ss')}</span>
            </div>
            <div>
              <span className="text-foreground-muted block text-[9px] uppercase font-semibold">Operator</span>
              <span className="text-foreground font-semibold">{log.username || 'system'}</span>
            </div>
            <div>
              <span className="text-foreground-muted block text-[9px] uppercase font-semibold">Result</span>
              <span className={cn("font-bold uppercase", log.success ? "text-emerald-400" : "text-rose-400")}>
                {log.success ? 'SUCCESS' : 'FAILED'}
              </span>
            </div>
            <div>
              <span className="text-foreground-muted block text-[9px] uppercase font-semibold">Severity</span>
              <span className="text-foreground-secondary font-semibold uppercase">{log.severity || 'info'}</span>
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] uppercase font-semibold text-foreground-muted">Resource Context</span>
            <div className="p-2 bg-surface-0/60 border border-border rounded-none text-[10.5px] text-foreground-secondary flex justify-between">
              <span>{log.resource_type || 'General'}{log.resource_id ? ` #${log.resource_id}` : ''}</span>
              <span className="text-foreground-muted">IP: {log.ip_address || '—'}</span>
            </div>
          </div>

          {log.user_agent && (
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-semibold text-foreground-muted">Client Agent</span>
              <div className="p-2 bg-surface-0/60 border border-border rounded-none text-[10px] text-foreground-secondary break-all">
                {log.user_agent}
              </div>
            </div>
          )}

          {/* Diff View if changes exist */}
          {activeView === 'diff' && diffs.length > 0 ? (
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-semibold text-foreground-muted">Forensic Field Mutation Diff</span>
              <div className="border border-border rounded-none overflow-hidden">
                <table className="w-full text-left text-[10.5px] font-mono">
                  <thead className="bg-surface-0 border-b border-border text-[9.5px] text-foreground-muted uppercase">
                    <tr>
                      <th className="py-1 px-2.5">Field</th>
                      <th className="py-1 px-2.5">Before</th>
                      <th className="py-1 px-2.5">After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {diffs.map((d) => (
                      <tr key={d.field} className="bg-surface-2/30">
                        <td className="py-1 px-2.5 text-foreground-secondary font-semibold">{d.field}</td>
                        <td className="py-1 px-2.5 text-rose-300/90 bg-rose-950/20">{d.before}</td>
                        <td className="py-1 px-2.5 text-emerald-300/90 bg-emerald-950/20">{d.after}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-semibold text-foreground-muted">Event Payload</span>
              <pre className="p-2.5 bg-surface-0 border border-border rounded-none text-[10px] text-foreground-secondary overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-56 custom-scrollbar">
                {parsedJson ? JSON.stringify(parsedJson, null, 2) : 'No payload details attached.'}
              </pre>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// =============================================================================
// AUDIT LOGS TAB
// =============================================================================

function AuditLogsTab({
  onDataLoaded,
}: {
  onDataLoaded?: (logs: AuditLog[]) => void;
}) {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get('search') || searchParams.get('q') || '';
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [inspectingLog, setInspectingLog] = useState<AuditLog | null>(null);
  const [dateRange, setDateRange] = useState<DateRange>({
    from: startOfDay(subDays(new Date(), 7)),
    to: endOfDay(new Date()),
  });
  const { showError, showSuccess } = useToast();

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const response = await auditService.getAuditLogs({
        limit: 200,
        action: searchQuery.trim() || undefined,
        start_date: dateRange.from?.toISOString(),
        end_date: dateRange.to?.toISOString(),
      });
      const data = response.data || [];
      setLogs(data);
      onDataLoaded?.(data);
    } catch (err) {
      showError('Fetch Failed', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, dateRange, showError, onDataLoaded]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchLogs();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchLogs]);

  const columns: Column<AuditLog>[] = useMemo(() => [
    {
      header: 'Timestamp',
      accessorKey: 'timestamp',
      sortable: true,
      size: 150,
      cell: (log: AuditLog) => (
        <div className="flex items-center gap-1.5 font-mono text-[11px] text-foreground-secondary tabular-nums">
          <Clock size={11} className="text-foreground-muted shrink-0" />
          <span>{format(new Date(log.timestamp), 'yyyy-MM-dd HH:mm:ss')}</span>
        </div>
      ),
    },
    {
      header: 'Operator',
      accessorKey: 'username',
      sortable: true,
      size: 130,
      cell: (log: AuditLog) => (
        <span className="font-mono text-foreground text-[11px] font-semibold">
          {log.username || 'system'}
        </span>
      ),
    },
    {
      header: 'Action',
      accessorKey: 'action',
      sortable: true,
      size: 130,
      cell: (log: AuditLog) => getActionBadge(log.action),
    },
    {
      header: 'Resource',
      accessorKey: 'resource_type',
      sortable: true,
      size: 160,
      cell: (log: AuditLog) => (
        <span className="text-foreground-secondary font-mono text-[11px]">
          {log.resource_type || 'system'}{log.resource_id ? ` #${log.resource_id}` : ''}
        </span>
      ),
    },
    {
      header: 'IP Address',
      accessorKey: 'ip_address',
      sortable: true,
      size: 140,
      cell: (log: AuditLog) => (
        <div className="flex items-center gap-1 font-mono text-[11px] text-foreground-secondary tabular-nums">
          <span>{log.ip_address || '127.0.0.1'}</span>
          {log.ip_address && <QuickCopy text={log.ip_address} label="IP" />}
        </div>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'success',
      sortable: true,
      align: 'center',
      size: 90,
      cell: (log: AuditLog) => (
        <span className={cn(
          "px-1.5 py-0.2 text-[9.5px] font-mono font-semibold rounded-none uppercase",
          log.success
            ? "bg-surface-2 text-emerald-400 border border-border-strong"
            : "bg-rose-950/60 text-rose-300 border border-rose-800/60"
        )}>
          {log.success ? 'OK' : 'FAIL'}
        </span>
      ),
    },
    {
      header: 'Payload',
      id: 'actions',
      align: 'right',
      size: 70,
      cell: (log: AuditLog) => (
        <button
          type="button"
          onClick={() => setInspectingLog(log)}
          className="min-h-6 min-w-6 p-1 rounded-none text-foreground-secondary hover:text-foreground hover:bg-surface-highlight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          title="Inspect Payload"
        >
          <Code size={13} />
        </button>
      ),
    },
  ], []);

  const exportLogs = () => {
    if (logs.length === 0) {
      showError('Export Skipped', 'No audit logs available to export.');
      return;
    }
    const csv = [
      ['Timestamp', 'User', 'Action', 'Resource', 'IP Address', 'Status', 'Details'].join(','),
      ...logs.map(log => [
        `"${log.timestamp}"`,
        `"${log.username || 'System'}"`,
        `"${log.action}"`,
        `"${log.resource_type || ''}${log.resource_id ? ' #' + log.resource_id : ''}"`,
        `"${log.ip_address || ''}"`,
        log.success ? 'Success' : 'Failure',
        `"${(log.details || '').replace(/"/g, '""')}"`,
      ].join(',')),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-logs-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showSuccess('Export Complete', `Exported ${logs.length} audit log entries.`);
  };

  return (
    <div className="space-y-2.5">
      {/* Search & Filter Toolbar */}
      <div data-ui-contract="audit-toolbar" className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-surface-1 p-2 rounded-none border border-border">
        <div className="flex-1 flex items-center gap-2 min-w-0">
          <div className="relative flex-1 max-w-md">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-foreground-muted" />
            <Input
              type="search"
              placeholder="Filter by operator, action, resource, or IP..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-9 text-[11px] font-mono bg-surface-0 border-border text-foreground rounded-none"
              onKeyDown={(e) => { if (e.key === 'Enter') void fetchLogs(); }}
            />
          </div>
          <DateRangePicker value={dateRange} onChange={setDateRange} />
          <button
            type="button"
            onClick={fetchLogs}
            className="inline-flex items-center gap-1 h-9 px-2.5 bg-surface-2 hover:bg-surface-highlight text-foreground-secondary border border-border text-[10.5px] font-mono rounded-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Filter size={11} />
            <span>Apply</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={fetchLogs}
            disabled={loading}
            className="inline-flex items-center gap-1 h-9 px-2.5 bg-surface-2 hover:bg-surface-highlight text-foreground-secondary border border-border text-[10.5px] font-mono rounded-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            title="Refresh logs"
          >
            <Refresh size={11} className={cn(loading && "animate-spin")} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={exportLogs}
            className="inline-flex items-center gap-1 h-9 px-2.5 bg-surface-highlight hover:bg-surface-2 text-foreground border border-border-strong text-[10.5px] font-mono rounded-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Download size={11} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Logs Table */}
      <div className="border border-border rounded-none overflow-hidden bg-surface-1">
        <DataTable
          title="Audit Log Registry"
          data={logs}
          columns={columns}
          loading={loading}
          onRefresh={fetchLogs}
          pageSize={15}
        />
      </div>

      {/* Event Details Dialog */}
      <AuditDetailDialog
        log={inspectingLog}
        onClose={() => setInspectingLog(null)}
      />
    </div>
  );
}

// =============================================================================
// IP ACCESS RULES TAB
// =============================================================================

function IpRulesTab({
  onRulesLoaded,
}: {
  onRulesLoaded?: (rules: IpAccessRule[]) => void;
}) {
  const [rules, setRules] = useState<IpAccessRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newIp, setNewIp] = useState('');
  const [newType, setNewType] = useState<'whitelist' | 'blacklist'>('whitelist');
  const [newDesc, setNewDesc] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showError, showSuccess } = useToast();

  const fetchRules = useCallback(async () => {
    setLoading(true);
    try {
      const rulesData = await auditService.getIpRules();
      const list = rulesData || [];
      setRules(list);
      onRulesLoaded?.(list);
    } catch (err) {
      showError('Fetch Failed', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [showError, onRulesLoaded]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchRules();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRules]);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIp.trim()) return;
    setIsSubmitting(true);
    try {
      await auditService.createIpRule({
        ip_address: newIp.trim(),
        rule_type: newType,
        description: newDesc.trim() || undefined,
      });
      showSuccess('Rule Created', `IP rule for ${newIp.trim()} active.`);
      setIsAddOpen(false);
      setNewIp('');
      setNewDesc('');
      void fetchRules();
    } catch (err) {
      showError('Create Failed', err instanceof Error ? err.message : 'Error creating IP rule.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteRule = useCallback(async (ruleId: number, ip: string) => {
    try {
      await auditService.deleteIpRule(ruleId);
      showSuccess('Rule Removed', `Access rule for ${ip} deleted.`);
      void fetchRules();
    } catch (err) {
      showError('Delete Failed', err instanceof Error ? err.message : 'Error deleting rule.');
    }
  }, [showSuccess, showError, fetchRules]);

  const columns: Column<IpAccessRule>[] = useMemo(() => [
    {
      header: 'IP Address / CIDR',
      accessorKey: 'ip_address',
      sortable: true,
      size: 180,
      cell: (r: IpAccessRule) => (
        <div className="flex items-center gap-1 font-mono text-[11px] text-foreground font-semibold tabular-nums">
          <span>{r.ip_address}</span>
          <QuickCopy text={r.ip_address} label="IP" />
        </div>
      ),
    },
    {
      header: 'Policy Mode',
      accessorKey: 'rule_type',
      sortable: true,
      size: 120,
      cell: (r: IpAccessRule) => (
        <span className={cn(
          "px-1.5 py-0.2 text-[9.5px] font-mono font-medium rounded-none uppercase",
          r.rule_type === 'whitelist'
            ? "bg-emerald-950/50 text-emerald-300 border border-emerald-800/60"
            : "bg-rose-950/50 text-rose-300 border border-rose-800/60"
        )}>
          {r.rule_type.toUpperCase()}
        </span>
      ),
    },
    {
      header: 'Description',
      accessorKey: 'description',
      size: 250,
      cell: (r: IpAccessRule) => (
        <span className="text-[11px] text-foreground-secondary font-mono">{r.description || '—'}</span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'is_active',
      sortable: true,
      align: 'center',
      size: 90,
      cell: (r: IpAccessRule) => (
        <span className={cn(
          "px-1.5 py-0.2 text-[9px] font-mono font-semibold rounded-none uppercase",
          r.is_active
            ? "bg-surface-2 text-emerald-400 border border-border-strong"
            : "bg-surface-1 text-foreground-muted border border-border"
        )}>
          {r.is_active ? 'ACTIVE' : 'INACTIVE'}
        </span>
      ),
    },
    {
      header: 'Actions',
      id: 'actions',
      align: 'right',
      size: 70,
      cell: (r: IpAccessRule) => (
        <button
          type="button"
          onClick={() => handleDeleteRule(r.id, r.ip_address)}
          className="min-h-6 min-w-6 p-1 rounded-none text-foreground-secondary hover:text-rose-400 hover:bg-surface-highlight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          title={`Delete ${r.ip_address}`}
        >
          <Trash size={13} />
        </button>
      ),
    },
  ], [handleDeleteRule]);

  return (
    <div className="space-y-2.5">
      {/* Header Controls */}
      <div data-ui-contract="audit-toolbar" className="flex items-center justify-between bg-surface-1 p-2 rounded-none border border-border">
        <span className="text-[11px] font-semibold text-foreground-secondary font-mono">
          Firewall Policy Rules ({rules.length})
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={fetchRules}
            disabled={loading}
            className="inline-flex items-center gap-1 h-9 px-2.5 bg-surface-2 hover:bg-surface-highlight text-foreground-secondary border border-border text-[10.5px] font-mono rounded-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Refresh size={11} className={cn(loading && "animate-spin")} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="inline-flex items-center gap-1 h-9 px-2.5 bg-surface-highlight hover:bg-surface-2 text-foreground border border-border-strong text-[10.5px] font-mono font-medium rounded-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Plus size={12} />
            <span>Add Rule</span>
          </button>
        </div>
      </div>

      {/* Rules Table */}
      <div className="border border-border rounded-none overflow-hidden bg-surface-1">
        <DataTable
          title="IP Policy Registry"
          data={rules}
          columns={columns}
          loading={loading}
          onRefresh={fetchRules}
        />
      </div>

      {/* Add IP Rule Dialog */}
      {isAddOpen && (
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogContent className="w-full max-w-md bg-surface-1 border border-border p-0 overflow-hidden shadow-none rounded-none">
            <DialogTitle className="sr-only">Add IP Rule</DialogTitle>
            <div className="bg-surface-2 px-4 py-2.5 border-b border-border flex items-center justify-between font-mono text-xs text-foreground font-bold">
              <span>Create Access Rule</span>
              <DialogClose className="min-h-9 min-w-9 p-1 text-foreground-secondary hover:text-foreground rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                <Close size={14} />
              </DialogClose>
            </div>
            <form onSubmit={handleCreateRule} className="p-4 space-y-3 font-mono text-xs">
              <div className="space-y-1">
                <label className="text-[10.5px] text-foreground-secondary">IP Address / CIDR *</label>
                <Input
                  type="text"
                  placeholder="192.168.1.100 or 10.0.0.0/24"
                  value={newIp}
                  onChange={(e) => setNewIp(e.target.value)}
                  required
                  className="h-9 text-[11px] font-mono bg-surface-0 border-border text-foreground rounded-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10.5px] text-foreground-secondary">Policy Mode *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewType('whitelist')}
                    className={cn(
                      "h-9 rounded-none border text-[10px] font-mono font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      newType === 'whitelist'
                        ? "bg-surface-2 text-emerald-400 border-border-strong"
                        : "bg-surface-0 border-border text-foreground-muted"
                    )}
                  >
                    WHITELIST
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewType('blacklist')}
                    className={cn(
                      "h-9 rounded-none border text-[10px] font-mono font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      newType === 'blacklist'
                        ? "bg-surface-2 text-rose-400 border-border-strong"
                        : "bg-surface-0 border-border text-foreground-muted"
                    )}
                  >
                    BLACKLIST
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10.5px] text-foreground-secondary">Description</label>
                <Input
                  type="text"
                  placeholder="Optional rule notes..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="h-9 text-[11px] font-mono bg-surface-0 border-border text-foreground rounded-none"
                />
              </div>
              <div className="pt-2 flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="h-9 px-3 bg-surface-2 hover:bg-surface-highlight text-foreground-secondary border border-border text-[10.5px] rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !newIp.trim()}
                  className="h-9 px-3 bg-surface-highlight hover:bg-surface-2 text-foreground border border-border-strong text-[10.5px] font-bold rounded-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Rule'}
                </button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

// =============================================================================
// MAIN AUDIT PAGE
// =============================================================================

export default function AuditPage() {
  const { activeTab, setActiveTab } = useTabs('logs');
  const [cachedLogs, setCachedLogs] = useState<AuditLog[]>([]);
  const [cachedRules, setCachedRules] = useState<IpAccessRule[]>([]);

  // Computed Live Metrics
  const stats = useMemo(() => {
    const totalLogs = cachedLogs.length;
    const successLogs = cachedLogs.filter(l => l.success).length;
    const failedLogs = totalLogs - successLogs;
    const successRate = totalLogs > 0 ? (successLogs / totalLogs) * 100 : 100;
    const activeRulesCount = cachedRules.filter(r => r.is_active).length;

    return {
      totalLogs,
      successLogs,
      failedLogs,
      successRate,
      activeRulesCount,
    };
  }, [cachedLogs, cachedRules]);

  return (
    <PageContainer data-testid="audit-page" className="bg-background min-h-screen text-foreground">
      <PageHeader
        title="Audit & Security"
        subtitle="Operational event logging and IP access policy controls"
        icon={Shield}
        breadcrumbs={[{ label: 'Security' }, { label: 'Audit' }]}
        actions={
          <div className="flex items-center gap-1 bg-surface-1 p-0.5 rounded-none border border-border select-none font-mono text-[11px]">
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={cn(
                "min-h-9 px-2.5 py-1 rounded-none font-medium transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                activeTab === 'logs'
                  ? "bg-surface-highlight text-foreground border border-border-strong"
                  : "text-foreground-secondary hover:text-foreground"
              )}
            >
              <Events size={13} />
              <span>Audit Logs</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ip-rules')}
              className={cn(
                "min-h-9 px-2.5 py-1 rounded-none font-medium transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                activeTab === 'ip-rules'
                  ? "bg-surface-highlight text-foreground border border-border-strong"
                  : "text-foreground-secondary hover:text-foreground"
              )}
            >
              <Shield size={13} />
              <span>IP Rules</span>
            </button>
          </div>
        }
      />

      {/* 3 Compact Industrial Telemetry Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 my-3 font-mono">
        {/* Card 1: Total Events */}
        <div data-ui-contract="audit-metric" className="p-3 bg-surface-1 border border-border rounded-none space-y-1 select-none">
          <div className="flex items-center justify-between text-foreground-secondary text-[10px]">
            <span className="uppercase font-semibold tracking-wider">Audit Trail Buffer</span>
            <span>LIVE</span>
          </div>
          <div className="flex items-baseline justify-between pt-0.5">
            <span className="text-[18px] font-bold text-foreground tabular-nums">
              {stats.totalLogs.toLocaleString()}
            </span>
            <span className="text-[10px] text-foreground-muted">events logged</span>
          </div>
        </div>

        {/* Card 2: Compliance Posture */}
        <div data-ui-contract="audit-metric" className="p-3 bg-surface-1 border border-border rounded-none space-y-1 select-none">
          <div className="flex items-center justify-between text-foreground-secondary text-[10px]">
            <span className="uppercase font-semibold tracking-wider">Success Ratio</span>
            <span className={cn(stats.failedLogs > 0 ? "text-amber-400 font-semibold" : "text-emerald-400")}>
              {stats.failedLogs > 0 ? `${stats.failedLogs} ALERTS` : 'NORMAL'}
            </span>
          </div>
          <div className="flex items-baseline justify-between pt-0.5">
            <span className={cn(
              "text-[18px] font-bold tabular-nums",
              stats.successRate >= 99 ? "text-emerald-400" : "text-amber-400"
            )}>
              {stats.successRate.toFixed(1)}%
            </span>
            <span className="text-[10px] text-foreground-muted">{stats.successLogs} OK / {stats.failedLogs} FAIL</span>
          </div>
        </div>

        {/* Card 3: Active IP Access Rules */}
        <div data-ui-contract="audit-metric" className="p-3 bg-surface-1 border border-border rounded-none space-y-1 select-none">
          <div className="flex items-center justify-between text-foreground-secondary text-[10px]">
            <span className="uppercase font-semibold tracking-wider">Firewall IP Rules</span>
            <span className="text-emerald-400 font-semibold">ACTIVE</span>
          </div>
          <div className="flex items-baseline justify-between pt-0.5">
            <span className="text-[18px] font-bold text-foreground tabular-nums">
              {stats.activeRulesCount.toLocaleString()}
            </span>
            <span className="text-[10px] text-foreground-muted">enforcing policies</span>
          </div>
        </div>
      </div>

      {/* Tab Panels */}
      <div className="bg-background rounded-none">
        <TabPanel value="logs" activeTab={activeTab}>
          <AuditLogsTab onDataLoaded={setCachedLogs} />
        </TabPanel>
        <TabPanel value="ip-rules" activeTab={activeTab}>
          <IpRulesTab onRulesLoaded={setCachedRules} />
        </TabPanel>
      </div>
    </PageContainer>
  );
}
