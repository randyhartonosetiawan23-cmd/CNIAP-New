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
} from '@carbon/icons-react';

interface NasOperationalEventsProps {
  nasIp?: string;
  refreshInterval?: number;
  onViewFullLogs?: () => void;
}

export function NasOperationalEvents({ nasIp, refreshInterval = 30000, onViewFullLogs }: NasOperationalEventsProps) {
  const [activeTab, setActiveTab] = useState<'auth' | 'acct'>('auth');

  const { data: authLogsData, isLoading: authLoading } = useAuthLogs({
    nas_ip: nasIp,
    limit: 20,
    refetchInterval: refreshInterval
  });

  const { data: acctLogsData, isLoading: acctLoading } = useAccountingRecords({
    nas_ip: nasIp,
    limit: 20,
    refetchInterval: refreshInterval
  });

  const authLogs = authLogsData?.items || [];
  const acctLogs = acctLogsData?.items || [];
  const loading = activeTab === 'auth' ? authLoading : acctLoading;

  return (
    <div className="flex-1 bg-[#0e1017] border border-zinc-800/80 flex flex-col rounded-md overflow-hidden shadow-lg min-h-[420px]">
      {/* Header Tabs */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-800/80 bg-[#0a0b0e] select-none">
        <div className="flex items-center gap-1.5 bg-[#14161d] p-0.5 rounded border border-zinc-800">
          <button 
            type="button"
            onClick={() => setActiveTab('auth')}
            className={cn(
              "px-3 py-1 text-[10.5px] font-bold transition-all rounded-sm select-none",
              activeTab === 'auth' 
                ? "bg-emerald-500 text-zinc-950 shadow-sm" 
                : "text-zinc-400 hover:text-zinc-200"
            )}
          >
            Authentication Stream
          </button>
          <button 
            type="button"
            onClick={() => setActiveTab('acct')}
            className={cn(
              "px-3 py-1 text-[10.5px] font-bold transition-all rounded-sm select-none",
              activeTab === 'acct' 
                ? "bg-emerald-500 text-zinc-950 shadow-sm" 
                : "text-zinc-400 hover:text-zinc-200"
            )}
          >
            Accounting Ledger
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/25 rounded">
            <div className={cn("w-1.5 h-1.5 rounded-full bg-emerald-400", loading && "animate-pulse")} />
            <span className="text-[9.5px] font-bold font-mono text-emerald-400 uppercase tracking-wider">
              {loading ? 'Refreshing...' : 'Live Feed'}
            </span>
          </div>
          {onViewFullLogs && (
            <button
              type="button"
              onClick={onViewFullLogs}
              className="flex items-center gap-1 text-[10px] font-bold text-sky-400 hover:text-sky-300 transition-colors"
            >
              <span>Full Audit Logs</span>
              <ArrowUpRight size={12} />
            </button>
          )}
        </div>
      </div>

      {/* List Body */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {activeTab === 'auth' ? (
          <div className="divide-y divide-zinc-800/50">
            {authLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-2">
                <ShieldCheck className="w-8 h-8 text-zinc-600 mb-1" />
                <span className="text-[11.5px] text-zinc-400 font-semibold">No recent RADIUS authentication events.</span>
              </div>
            ) : (
              authLogs.map((log: PostAuthLog, idx: number) => {
                const isAccept = log.is_success;
                return (
                  <div key={idx} className="px-4 py-2.5 hover:bg-[#14161d] transition-colors flex items-center justify-between group">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-2 h-2 rounded-full shrink-0",
                        isAccept ? "bg-emerald-400" : "bg-rose-400 animate-pulse"
                      )} />
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <User size={12} className="text-zinc-500" />
                          <span className="text-[11px] font-bold font-mono text-zinc-100">{log.username}</span>
                          <span className={cn(
                            "text-[9px] font-bold font-mono px-1.5 py-0.5 rounded border uppercase tracking-wider",
                            isAccept ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10" : "text-rose-400 border-rose-500/30 bg-rose-500/10"
                          )}>
                            {log.reply_category === 'Access-Accept' ? 'Access-Accept' : log.reply_category === 'Access-Reject' ? 'Access-Reject' : log.reply_category}
                          </span>
                        </div>
                        <span className="text-[10px] text-zinc-400 font-medium">
                          {log.reply || 'Standard response payload'}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0">
                      <span className="text-[10.5px] font-bold font-mono text-zinc-300 tabular-nums">{formatTimestamp(log.authdate)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/50">
            {acctLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-2">
                <Activity className="w-8 h-8 text-zinc-600 mb-1" />
                <span className="text-[11.5px] text-zinc-400 font-semibold">No recent accounting session records.</span>
              </div>
            ) : (
              acctLogs.map((log: AccountingRecord, idx: number) => {
                const isStart = !log.acctstoptime;
                return (
                  <div key={idx} className="px-4 py-2.5 hover:bg-[#14161d] transition-colors flex items-center justify-between group">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-2 h-2 rounded-full shrink-0",
                        isStart ? "bg-blue-400 animate-pulse" : "bg-zinc-600"
                      )} />
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <User size={12} className="text-zinc-500" />
                          <span className="text-[11px] font-bold font-mono text-zinc-100">{log.username}</span>
                          <span className={cn(
                            "text-[9px] font-bold font-mono px-1.5 py-0.5 rounded border uppercase tracking-wider",
                            isStart ? "text-blue-400 border-blue-500/30 bg-blue-500/10" : "text-zinc-400 border-zinc-700/60 bg-zinc-800/40"
                          )}>
                            {isStart ? 'Acct-Start' : 'Acct-Stop'}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-zinc-400">
                          Framed IP: {log.framedipaddress || '0.0.0.0'}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0">
                      <span className="text-[10.5px] font-bold font-mono text-zinc-300 tabular-nums">{formatTimestamp(log.acctstarttime)}</span>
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
