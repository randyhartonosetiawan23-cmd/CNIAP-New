// [2026-05-07] Antigravity
// CHANGE  : Created NasOperationalEvents component for high-density event monitoring
// REASON  : Implements the "Event Layer" of the NOC interface modernization
// IMPACT  : NAS management dashboard (Event Stream)
// REF     : UI-NOC-EVENT-LAYER

import React, { useState } from 'react';
import { formatTimestamp } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { useAuthLogs, useAccountingRecords } from '@/hooks/useRadiusData';
import { type PostAuthLog, type AccountingRecord } from '@/services/radiusApi';
import { 
    IconActivity as Activity, 
    IconShieldCheck as ShieldCheck, 
    IconArrowUpRight as ArrowUpRight,
} from '@tabler/icons-react';

interface NasOperationalEventsProps {
    nasIp?: string;
    refreshInterval?: number;
}

export function NasOperationalEvents({ nasIp, refreshInterval = 30000 }: NasOperationalEventsProps) {
    const [activeTab, setActiveTab] = useState<'auth' | 'acct'>('auth');

    const { data: authLogsData, isLoading: authLoading } = useAuthLogs({
        nas_ip: nasIp,
        limit: 15,
        refetchInterval: refreshInterval
    });

    const { data: acctLogsData, isLoading: acctLoading } = useAccountingRecords({
        nas_ip: nasIp,
        limit: 15,
        refetchInterval: refreshInterval
    });

    const authLogs = authLogsData?.items || [];
    const acctLogs = acctLogsData?.items || [];
    const loading = activeTab === 'auth' ? authLoading : acctLoading;

    return (
        <div className="bg-surface-0 border border-border-strong flex flex-col shadow-panel-soft">
            {/* Header Tabs */}
            <div className="flex items-center justify-between px-6 py-3 border-b border-border/40 bg-surface-1/50">
                <div className="flex items-center gap-1.5">
                    <button 
                        onClick={() => setActiveTab('auth')}
                        className={cn(
                            "px-4 py-2 text-[10px] font-black transition-all border uppercase tracking-widest active:scale-[0.98]",
                            activeTab === 'auth' 
                                ? "text-white border-primary/40 bg-primary/10 shadow-[0_0_15px_rgba(0,111,255,0.1)]" 
                                : "text-zinc-500 border-transparent hover:text-zinc-300 hover:bg-surface-highlight"
                        )}
                    >
                        Access Control Logs
                    </button>
                    <button 
                        onClick={() => setActiveTab('acct')}
                        className={cn(
                            "px-4 py-2 text-[10px] font-black transition-all border uppercase tracking-widest active:scale-[0.98]",
                            activeTab === 'acct' 
                                ? "text-white border-emerald-500/40 bg-emerald-500/10 shadow-[0_0_15px_rgba(16,185,129,0.1)]" 
                                : "text-zinc-500 border-transparent hover:text-zinc-300 hover:bg-surface-highlight"
                        )}
                    >
                        Utilization Records
                    </button>
                </div>
                <div className="flex items-center gap-3">
                    <div className={cn(
                        "w-2 h-2 rounded-full",
                        loading ? "bg-amber-500 animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.5)]" : "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                    )} />
                    <span className="text-[10px] text-zinc-600 font-black tracking-widest uppercase">
                        {loading ? 'Synchronizing' : 'Live Stream'}
                    </span>
                </div>
            </div>

            {/* List Body */}
            <div className="min-h-[340px] max-h-[480px] overflow-y-auto custom-scrollbar bg-surface-0/30">
                {activeTab === 'auth' ? (
                    <div className="divide-y divide-border/20">
                        {authLogs.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-24 gap-3">
                                <ShieldCheck size={32} strokeWidth={1} className="text-zinc-800" />
                                <span className="text-[10px] text-zinc-600 font-black tracking-widest uppercase">No Recent Security Events</span>
                            </div>
                        ) : (
                            authLogs.map((log: PostAuthLog, idx: number) => {
                                const isAccept = log.is_success;
                                return (
                                    <div key={idx} className="px-6 py-3 hover:bg-surface-highlight transition-all flex items-center justify-between group/row border-l-2 border-transparent hover:border-primary">
                                        <div className="flex items-center gap-5">
                                            <div className={cn(
                                                    "w-1.5 h-1.5 rounded-full shadow-[0_0_8px_currentColor]",
                                                    isAccept ? "bg-emerald-500 animate-heartbeat" : "bg-rose-500"
                                                )} />
                                                <div className="flex flex-col gap-0.5">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-[11px] font-black text-zinc-100 tracking-tight">{log.username}</span>
                                                        <span className={cn(
                                                            "text-[9px] font-black px-1.5 py-0.5 rounded-[2px] border uppercase tracking-widest",
                                                            isAccept ? "text-emerald-500 border-emerald-500/20 bg-emerald-500/5 shadow-[0_0_8px_rgba(16,185,129,0.1)]" : "text-rose-500 border-rose-500/20 bg-rose-500/5 shadow-[0_0_8px_rgba(244,63,94,0.1)]"
                                                        )}>
                                                            {log.reply_category}
                                                        </span>
                                                    </div>
                                                    <span className="text-[10px] text-zinc-500 font-bold tracking-tight uppercase">
                                                        {log.reply || 'Null response'}
                                                    </span>
                                                </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-0.5">
                                            <span className="text-[10px] text-zinc-500 font-black tabular-nums tracking-widest">{formatTimestamp(log.authdate)}</span>
                                            <span className="text-[9px] text-zinc-700 font-bold uppercase tracking-tighter opacity-0 group-hover/row:opacity-100 transition-opacity">Seq: {log.id || '---'}</span>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                ) : (
                    <div className="divide-y divide-border/20">
                            {acctLogs.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-24 gap-3">
                                <Activity size={32} strokeWidth={1} className="text-zinc-800" />
                                <span className="text-[10px] text-zinc-600 font-black tracking-widest uppercase">No Utilization Data Found</span>
                            </div>
                        ) : (
                            acctLogs.map((log: AccountingRecord, idx: number) => {
                                const isStart = !log.acctstoptime;
                                return (
                                    <div key={idx} className="px-6 py-3 hover:bg-surface-highlight transition-all flex items-center justify-between group/row border-l-2 border-transparent hover:border-emerald-500">
                                        <div className="flex items-center gap-5">
                                            <div className={cn(
                                                    "w-1.5 h-1.5 rounded-full shadow-[0_0_8px_currentColor]",
                                                    isStart ? "bg-emerald-500 animate-heartbeat" : "bg-zinc-700"
                                                )} />
                                                <div className="flex flex-col gap-0.5">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-[11px] font-black text-zinc-100 tracking-tight">{log.username}</span>
                                                        <span className={cn(
                                                            "text-[9px] font-black px-1.5 py-0.5 rounded-[2px] border uppercase tracking-widest",
                                                            isStart ? "text-emerald-500 border-emerald-500/20 bg-emerald-500/5 shadow-[0_0_8px_rgba(16,185,129,0.1)]" : "text-zinc-500 border-border bg-surface-1"
                                                        )}>
                                                            {isStart ? 'SESSION_START' : 'SESSION_STOP'}
                                                        </span>
                                                    </div>
                                                    <span className="text-[10px] text-zinc-500 font-bold tracking-tight uppercase">
                                                        {log.nasipaddress} • {log.acctsessionid?.slice(0, 16)}
                                                    </span>
                                                </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-0.5">
                                            <span className="text-[10px] text-zinc-500 font-black tabular-nums tracking-widest">
                                                {formatTimestamp(log.acctstarttime || '')}
                                            </span>
                                            <span className="text-[10px] text-primary font-black tabular-nums tracking-tighter">
                                                {((log.acctinputoctets + log.acctoutputoctets) / 1024 / 1024).toFixed(2)} MB TOTAL
                                            </span>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}
            </div>
            
            {/* Footer */}
            <div className="px-6 py-3 border-t border-border/40 bg-surface-1/50 flex items-center justify-between">
                <div className="flex items-center gap-6">
                    <div className="flex flex-col">
                        <span className="text-[8px] text-zinc-600 font-black tracking-widest uppercase">Telemetry Status</span>
                        <span className="text-[10px] font-black tracking-tight text-zinc-400">
                            {loading ? <span className="text-amber-500">SYNCING_ASSETS</span> : <span className="text-emerald-500">SYNC_COMPLETE</span>}
                        </span>
                    </div>
                    <div className="flex flex-col border-l border-border/40 pl-6">
                        <span className="text-[8px] text-zinc-600 font-black tracking-widest uppercase">Resolution</span>
                        <span className="text-[10px] font-black tracking-tight text-zinc-400">
                            {refreshInterval/1000}S_LATENCY
                        </span>
                    </div>
                </div>
                <button className="h-9 px-5 bg-surface-1 border border-border-strong hover:bg-surface-highlight text-[10px] font-black text-zinc-400 hover:text-zinc-100 transition-all flex items-center gap-2 tracking-widest uppercase active:scale-[0.98]">
                    Detailed Audit Logs <ArrowUpRight size={14} strokeWidth={2.5} />
                </button>
            </div>
        </div>
    );
}
