// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Gate CoA audit queries by audit permission and expose truthful, responsive audit states.
// REASON      : The component queried audit data for every viewer and displayed fake pagination and retention claims.
// RISK        : Users without audit permission no longer receive CoA audit requests; audit presentation changes for all viewers.
// MITIGATION  : Revert this file; backend AUDIT_READ enforcement remains authoritative.
// TESTING     : Focused Vitest, frontend type-check, lint, and authenticated E2E still required.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-RBAC-DATA-2026-09-19
// ============================================================

// [2026-05-18] engineer@sistem.id
// CHANGE : Standardized CoAAuditLog to use the shared Carbon icons and enterprise surfaces.
// REASON : Keep the RADIUS forensic audit trail readable at operational density.
// IMPACT : RADIUS Sessions forensic CoA audit trail.
// REF : BORDER-RADIUS-HARMONIZATION-2

"use client";

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCoALogs } from '@/services/radius-api';
import {
 Network_2,
 User,
 Filter,
 Time,
} from '@/lib/icons/carbon';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { useAuth } from '@/context/AuthContext';

interface CoAAuditLogProps {
 username?: string;
 nasIp?: string;
 limit?: number;
}

export function CoAAuditLog({ username, nasIp, limit = 100 }: CoAAuditLogProps) {
 const { hasPermission, loading: authLoading } = useAuth();
 const canRead = hasPermission('audit:read');
 const currentYear = new Date().getFullYear();
 const [selectedYear, setSelectedYear] = useState<string>(currentYear.toString());
 const [selectedMonth, setSelectedMonth] = useState<string>((new Date().getMonth() + 1).toString());

 const {
  data: logs = [],
  isLoading,
  error,
 } = useQuery({
  queryKey: ['radius', 'coa-logs', { username, nasIp, year: selectedYear, month: selectedMonth, limit }],
  queryFn: () => getCoALogs({
   username,
   year: parseInt(selectedYear, 10),
   month: parseInt(selectedMonth, 10),
   limit,
  }),
  refetchInterval: 30000,
  enabled: canRead && !authLoading,
 });

 const visibleLogs = useMemo(
  () => nasIp ? logs.filter((log) => log.nas_ip === nasIp) : logs,
  [logs, nasIp],
 );

 const months = [
  { value: "1", label: "January" }, { value: "2", label: "February" },
  { value: "3", label: "March" }, { value: "4", label: "April" },
  { value: "5", label: "May" }, { value: "6", label: "June" },
  { value: "7", label: "July" }, { value: "8", label: "August" },
  { value: "9", label: "September" }, { value: "10", label: "October" },
  { value: "11", label: "November" }, { value: "12", label: "December" },
 ];

 const years = useMemo(() => {
  const values = [];
  for (let year = currentYear; year >= 2024; year -= 1) {
   values.push({ value: year.toString(), label: year.toString() });
  }
  return values;
 }, [currentYear]);

 if (!canRead && !authLoading) {
  return (
   <div role="status" className="border border-border bg-surface-1 px-4 py-6 text-sm text-muted-foreground">
   CoA audit access requires the <span className="font-mono">audit:read</span> permission.
   </div>
  );
 }

 return (
  <div className="flex flex-col overflow-hidden border border-border bg-surface-0">
  <div className="flex flex-col gap-3 border-b border-border bg-surface-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
   <div className="flex items-center gap-2">
   <Time className="h-4 w-4 text-success" />
   <span className="text-[11px] font-semibold text-foreground-secondary">CoA audit trail</span>
   </div>
   <div className="flex flex-wrap items-center gap-2">
   <Filter className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
   <Select value={selectedYear} onValueChange={setSelectedYear}>
    <SelectTrigger aria-label="Filter audit logs by year" className="h-8 w-[88px] rounded-none border-border bg-surface-2 text-[10px]">
    <SelectValue placeholder="Year" />
    </SelectTrigger>
    <SelectContent>
    {years.map((year) => <SelectItem key={year.value} value={year.value}>{year.label}</SelectItem>)}
    </SelectContent>
   </Select>
   <Select value={selectedMonth} onValueChange={setSelectedMonth}>
    <SelectTrigger aria-label="Filter audit logs by month" className="h-8 w-[112px] rounded-none border-border bg-surface-2 text-[10px]">
    <SelectValue placeholder="Month" />
    </SelectTrigger>
    <SelectContent>
    {months.map((month) => <SelectItem key={month.value} value={month.value}>{month.label}</SelectItem>)}
    </SelectContent>
   </Select>
   </div>
  </div>

  {error && (
   <div role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive">
   Unable to load CoA audit records. Refresh and try again.
   </div>
  )}

  <div className="min-h-[260px] max-h-[600px] overflow-y-auto custom-scrollbar">
  {isLoading ? (
   <div className="flex flex-col items-center justify-center gap-4 py-20">
   <Spinner size="lg" className="text-success/30" />
   <span className="text-xs text-muted-foreground">Loading audit records...</span>
   </div>
  ) : visibleLogs.length === 0 ? (
   <div className="flex flex-col items-center justify-center gap-2 py-20">
   <Time className="h-6 w-6 text-muted-foreground" />
   <span className="text-sm text-muted-foreground">No audit records match this filter.</span>
   </div>
  ) : (
   <div className="divide-y divide-border/30">
   {visibleLogs.map((log) => {
    const isSuccess = log.status === 'success';
    const isFailed = log.status === 'failed';
    return (
    <article key={log.request_id} className="flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-surface-highlight sm:flex-row sm:items-center sm:justify-between">
     <div className="flex items-start gap-4">
     <span
      className={cn(
       "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
       isSuccess ? "bg-success" : isFailed ? "bg-destructive" : "bg-warning",
      )}
      aria-label={`Status ${log.status}`}
      role="img"
     />
     <div className="flex flex-col">
      <div className="flex flex-wrap items-center gap-2">
      <span className="text-[11px] font-semibold text-foreground">{log.request_type.replace(/_/g, ' ')}</span>
      <span className={cn(
       "rounded border px-1.5 py-0.5 text-[9px] font-semibold",
       isSuccess ? "border-success/20 bg-success/5 text-success" : isFailed ? "border-destructive/20 bg-destructive/5 text-destructive" : "border-warning/20 bg-warning/5 text-warning",
      )}>{log.status}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-3">
      <span className="flex items-center gap-1 text-[10px] tabular-nums text-muted-foreground"><User size={10} aria-hidden="true" /> {log.username}</span>
      <span className="flex items-center gap-1 font-mono text-[10px] tabular-nums text-muted-foreground"><Network_2 size={10} aria-hidden="true" /> {log.nas_ip}</span>
      </div>
     </div>
     </div>
     <div className="flex flex-col items-start gap-1 sm:items-end">
     <span className="text-[10px] font-semibold tabular-nums text-foreground-secondary">{format(parseISO(log.created_at), 'dd MMM yyyy HH:mm:ss')}</span>
     <div className="flex flex-wrap items-center gap-3">
      {log.latency_ms !== undefined && <span className="text-[9px] tabular-nums text-muted-foreground">{log.latency_ms.toFixed(0)} ms latency</span>}
      <span className="font-mono text-[9px] text-muted-foreground">#{log.request_id.split('-')[0]}</span>
     </div>
     {log.error_message && <span className="max-w-full text-[9px] text-destructive sm:max-w-[360px]" title={log.error_message}>{log.error_message}</span>}
     </div>
    </article>
    );
   })}
   </div>
  )}
  </div>

  <div className="flex flex-col gap-2 border-t border-border bg-surface-1 px-4 py-3 text-[10px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
   <span>Showing {visibleLogs.length} loaded records</span>
   <span>Filtered by {selectedYear}-{selectedMonth.padStart(2, '0')}</span>
  </div>
  </div>
 );
}
