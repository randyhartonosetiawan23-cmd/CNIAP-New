// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Reuse the accessible neutral NAS tab bar for authentication and accounting logs.
// REASON  : Green visual-only tabs conflated selection with healthy status and lacked keyboard navigation.
// IMPACT  : NAS detail Logs tab presentation and navigation only.
// REF     : NAS-UI-POLISH-2026-09-20

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Expose polling cadence and separate loading, error, retry, and empty log states.
// REASON  : A 30-second query was labeled live, while failed requests appeared as valid empty evidence.
// IMPACT  : NAS detail Logs tab state truthfulness and recovery controls; query cadence is unchanged.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize the audit-log navigation affordance to the neutral action treatment.
// REASON  : Generic navigation must not reuse blue reserved for telemetry and event state semantics.
// IMPACT  : Operational events navigation presentation only; log queries and callbacks remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [2026-07-30] Antigravity
// CHANGE  : Redesigned NasOperationalEvents.tsx with high-contrast NOC tabs, font-mono logs, and emerald active pills.
// REASON  : User requested complete UI/UX polish across all NAS Detail modal tabs.
// IMPACT  : NAS Detail Logs tab visual presentation, font readability, and action feedback.
// REF     : NAS-OPERATIONAL-EVENTS-POLISH-2026-07-30

"use client";

import React, { useState } from 'react';
import { formatTimestamp } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { useAuthLogs, useAccountingRecords } from '@/hooks/useRadiusData';
import { type PostAuthLog, type AccountingRecord } from '@/services/radius-api';
import {
  Activity, 
  Security as ShieldCheck, 
  ArrowUpRight,
  User
} from '@/lib/icons/carbon';
import { NasTabBar } from './NasTabBar';

interface NasOperationalEventsProps {
  nasIp?: string;
  refreshInterval?: number;
  onViewFullLogs?: () => void;
}

export function NasOperationalEvents({ nasIp, refreshInterval = 30000, onViewFullLogs }: NasOperationalEventsProps) {
  const [activeTab, setActiveTab] = useState<'auth' | 'acct'>('auth');

  const { data: authLogsData, isLoading: authLoading, isError: authError, refetch: refetchAuth } = useAuthLogs({
    nas_ip: nasIp,
    limit: 20,
    refetchInterval: refreshInterval
  });

  const { data: acctLogsData, isLoading: acctLoading, isError: acctError, refetch: refetchAcct } = useAccountingRecords({
    nas_ip: nasIp,
    limit: 20,
    refetchInterval: refreshInterval
  });

  const authLogs = authLogsData?.items || [];
  const acctLogs = acctLogsData?.items || [];
  const loading = activeTab === 'auth' ? authLoading : acctLoading;
  const pollingSeconds = Math.max(1, Math.round(refreshInterval / 1000));

  return (
    <div className="flex min-h-[420px] flex-1 flex-col overflow-hidden border border-border bg-surface-1">
      {/* Header Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-0 pr-4">
        <NasTabBar
          tabs={[
            { id: 'auth', label: 'Authentication', icon: <ShieldCheck size={13} /> },
            { id: 'acct', label: 'Accounting', icon: <Activity size={13} /> },
          ]}
          activeTab={activeTab}
          onChange={(tabId) => setActiveTab(tabId as 'auth' | 'acct')}
          label="Operational event streams"
          className="border-b-0"
        />

          <div className="flex flex-wrap items-center justify-end gap-3 py-1">
           <div role="status" aria-live="polite" className={cn("flex items-center gap-1.5 rounded-none border px-2 py-0.5", loading ? "border-amber-500/25 bg-amber-500/10" : "border-border bg-surface-highlight")}>
            <span className={cn("text-[10px] font-medium font-mono", loading ? "text-amber-400" : "text-muted-foreground")}>
              {loading ? 'Refreshing...' : `Polling every ${pollingSeconds}s`}
            </span>
          </div>
          {onViewFullLogs && (
            <button
              type="button"
              onClick={onViewFullLogs}
              className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <span>Full Audit Logs</span>
              <ArrowUpRight size={12} />
            </button>
          )}
        </div>
      </div>

      {/* List Body */}
      <div id={`panel-${activeTab}`} role="tabpanel" aria-labelledby={`tab-${activeTab}`} tabIndex={0} className="flex-1 overflow-y-auto custom-scrollbar">
        {activeTab === 'auth' ? (
          <div className="divide-y divide-border">
            {authLoading ? (
              <div className="flex items-center justify-center py-16 text-[11.5px] font-medium text-muted-foreground">Loading authentication events...</div>
            ) : authError ? (
              <div role="alert" className="flex flex-col items-center justify-center gap-3 py-16">
                <span className="text-[11.5px] font-semibold text-foreground">Authentication events unavailable.</span>
                 <button type="button" onClick={() => void refetchAuth()} className="rounded-none border border-border bg-surface-1 px-3 py-1.5 text-[10px] font-semibold text-foreground-secondary transition-colors hover:border-border-strong hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                  Retry authentication events
                </button>
              </div>
            ) : authLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-2">
                <ShieldCheck className="mb-1 h-8 w-8 text-muted-foreground" />
                <span className="text-[11.5px] font-medium text-muted-foreground">No recent RADIUS authentication events.</span>
              </div>
            ) : (
              authLogs.map((log: PostAuthLog, idx: number) => {
                const isAccept = log.is_success;
                return (
                  <div key={idx} className="group flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-surface-highlight">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className={cn(
                        "w-2 h-2 rounded-full shrink-0",
                        isAccept ? "bg-emerald-400" : "bg-rose-400"
                      )} />
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <User size={12} className="text-muted-foreground" />
                          <span className="max-w-[160px] truncate text-[11px] font-semibold font-mono text-foreground" title={log.username}>{log.username}</span>
                          <span className={cn(
                            "text-[9px] font-bold font-mono px-1.5 py-0.5 rounded border uppercase tracking-wider",
                            isAccept ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10" : "text-rose-400 border-rose-500/30 bg-rose-500/10"
                          )}>
                            {log.reply_category === 'Access-Accept' ? 'Access-Accept' : log.reply_category === 'Access-Reject' ? 'Access-Reject' : log.reply_category}
                          </span>
                        </div>
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {log.reply || 'No reply recorded'}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0">
                      <span className="text-[10.5px] font-semibold font-mono tabular-nums text-foreground-secondary">{formatTimestamp(log.authdate)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {acctLoading ? (
              <div className="flex items-center justify-center py-16 text-[11.5px] font-medium text-muted-foreground">Loading accounting records...</div>
            ) : acctError ? (
              <div role="alert" className="flex flex-col items-center justify-center gap-3 py-16">
                <span className="text-[11.5px] font-semibold text-foreground">Accounting records unavailable.</span>
                 <button type="button" onClick={() => void refetchAcct()} className="rounded-none border border-border bg-surface-1 px-3 py-1.5 text-[10px] font-semibold text-foreground-secondary transition-colors hover:border-border-strong hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                  Retry accounting records
                </button>
              </div>
            ) : acctLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-2">
                <Activity className="mb-1 h-8 w-8 text-muted-foreground" />
                <span className="text-[11.5px] font-medium text-muted-foreground">No recent accounting session records.</span>
              </div>
            ) : (
              acctLogs.map((log: AccountingRecord, idx: number) => {
                const isStart = !log.acctstoptime;
                return (
                  <div key={idx} className="group flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-surface-highlight">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className={cn(
                        "w-2 h-2 rounded-full shrink-0",
                        isStart ? "bg-sky-400" : "bg-muted-foreground"
                      )} />
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <User size={12} className="text-muted-foreground" />
                          <span className="max-w-[160px] truncate text-[11px] font-semibold font-mono text-foreground" title={log.username}>{log.username}</span>
                          <span className={cn(
                            "text-[9px] font-bold font-mono px-1.5 py-0.5 rounded border uppercase tracking-wider",
                            isStart ? "text-sky-400 border-sky-500/30 bg-sky-500/10" : "border-border bg-surface-1 text-muted-foreground"
                          )}>
                            {isStart ? 'Acct-Start' : 'Acct-Stop'}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-muted-foreground">
                          Framed IP: {log.framedipaddress || 'Not recorded'}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0">
                      <span className="text-[10.5px] font-semibold font-mono tabular-nums text-foreground-secondary">{formatTimestamp(log.acctstarttime)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
