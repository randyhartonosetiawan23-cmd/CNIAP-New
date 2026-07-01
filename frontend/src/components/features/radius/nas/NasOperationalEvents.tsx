// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized border radius of modal dialogs, inputs, checkboxes, panels, buttons, and badges from rounded-sm/rounded-t-sm to rounded/rounded-t.
// REASON  : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT  : NAS operational view, forms, detail views, and bulk actions.
// REF     : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE  : Replaced legacy heartbeat animations in log indicators with standard, gentle Tailwind animate-pulse.
// REASON  : User requirement to replace scale heartbeat animations with standard, natural fade/glow transitions.
// IMPACT  : NAS management dashboard (Event Stream) indicators.
// REF     : NOC-UI-PULSE-NATURAL

import React, { useState } from 'react';
import { formatTimestamp } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { useAuthLogs, useAccountingRecords } from '@/hooks/useRadiusData';
import { type PostAuthLog, type AccountingRecord } from '@/services/radius-api';
import { 
    Activity, 
    Security as ShieldCheck, 
    ArrowUpRight,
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
        <div className="flex-1 bg-[#0c0c0e] border border-zinc-800/50 flex flex-col rounded overflow-hidden">
            {/* Header Tabs */}
            <div className="flex items-center justify-between px-6 py-3 border-b border-zinc-800/50">
                <div className="flex items-center gap-1">
                    <button 
                        onClick={() => setActiveTab('auth')}
                        className={cn(
                            "px-4 py-1.5 text-[11px] font-bold transition-all border !normal-case active:scale-[0.98]",
                            activeTab === 'auth' 
                                ? "text-zinc-100 border-zinc-700 bg-zinc-800/40 shadow-inner" 
                                : "text-zinc-500 border-transparent hover:text-zinc-300"
                        )}
                    >
                        Authentication Logs
                    </button>
                    <button 
                        onClick={() => setActiveTab('acct')}
                        className={cn(
                            "px-4 py-1.5 text-[11px] font-bold transition-all border !normal-case active:scale-[0.98]",
                            activeTab === 'acct' 
                                ? "text-zinc-100 border-zinc-700 bg-zinc-800/40 shadow-inner" 
                                : "text-zinc-500 border-transparent hover:text-zinc-300"
                        )}
                    >
                        Accounting Records
                    </button>
                </div>
                <div className="flex items-center gap-3">
                    <span className="text-[11px] text-zinc-600 font-medium tracking-tight">
                        {loading ? 'Refreshing...' : 'Real-time'}
                    </span>
                </div>
            </div>

            {/* List Body */}
            <div className="flex-1 overflow-y-auto custom-scrollbar">
                {activeTab === 'auth' ? (
                    <div className="divide-y divide-zinc-900/50">
                        {authLogs.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 gap-2">
                                <ShieldCheck className="w-6 h-6 text-zinc-800" />
                                <span className="text-[12px] text-zinc-600 font-medium">No Recent Logs Found.</span>
                            </div>
                        ) : (
                                    authLogs.map((log: PostAuthLog, idx: number) => {
                                        const isAccept = log.is_success;
                                        return (
                                            <div key={idx} className="px-6 py-2.5 hover:bg-zinc-900/40 transition-colors flex items-center justify-between group">
                                                <div className="flex items-center gap-4">
                                                    <div className={cn(
                                                         "w-1.5 h-1.5 rounded-full",
                                                         isAccept ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.3)] animate-pulse" : "bg-rose-500"
                                                     )} />
                                                     <div className="flex flex-col">
                                                         <div className="flex items-center gap-2">
                                                             <span className="text-[11px] font-bold text-zinc-200">{log.username}</span>
                                                             <span className={cn(
                                                                 "text-[10px] font-bold px-1.5 py-0.5 rounded-[2px] border !normal-case",
                                                                 isAccept ? "text-emerald-500 border-emerald-500/20 bg-emerald-500/5" : "text-rose-500 border-rose-500/20 bg-rose-500/5"
                                                             )}>
                                                                 {log.reply_category === 'Access-Accept' ? 'Accept' : log.reply_category === 'Access-Reject' ? 'Reject' : log.reply_category === 'Challenge' ? 'Challenge' : log.reply_category}
                                                             </span>
                                                         </div>
                                                         <span className="text-[11px] text-zinc-500 font-medium">
                                                             {log.reply || 'No response'}
                                                         </span>
                                                     </div>
                                                </div>
                                                <div className="flex flex-col items-end">
                                                    <span className="text-[11px] text-zinc-400 tabular-nums">{formatTimestamp(log.authdate)}</span>
                                                </div>
                                            </div>
                                        );
                                    })
                        )}
                    </div>
                ) : (
                    <div className="divide-y divide-zinc-900/50">
                         {acctLogs.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 gap-2">
                                <Activity className="w-6 h-6 text-zinc-800" />
                                <span className="text-[12px] text-zinc-600 font-medium">No Session Data.</span>
                            </div>
                        ) : (
                            acctLogs.map((log: AccountingRecord, idx: number) => {
                                const isStart = !log.acctstoptime;
                                return (
                                    <div key={idx} className="px-6 py-2.5 hover:bg-zinc-900/40 transition-colors flex items-center justify-between group">
                                        <div className="flex items-center gap-4">
                                            <div className={cn(
                                                 "w-1.5 h-1.5 rounded-full",
                                                 isStart ? "bg-blue-500 shadow-[0_0_6px_rgba(59,130,246,0.3)] animate-pulse" : "bg-zinc-700"
                                             )} />
                                             <div className="flex flex-col">
                                                 <div className="flex items-center gap-2">
                                                     <span className="text-[11px] font-bold text-zinc-200">{log.username}</span>
                                                     <span className={cn(
                                                         "text-[10px] font-bold px-1.5 py-0.5 rounded-[2px] border !normal-case",
                                                         isStart ? "text-blue-400 border-blue-500/20 bg-blue-500/5" : "text-zinc-500 border-zinc-800 bg-zinc-800/40"
                                                     )}>
                                                         {isStart ? 'Acct-Start' : 'Acct-Stop'}
                                                     </span>
                                                 </div>
                                                 <span className="text-[11px] text-zinc-500 font-medium">
                                                     {log.nasipaddress} &bull; {log.acctsessionid?.slice(0, 12)}
                                                 </span>
                                             </div>
                                        </div>
                                        <div className="flex flex-col items-end">
                                            <span className="text-[11px] text-zinc-400 tabular-nums">
                                                {formatTimestamp(log.acctstarttime || '')}
                                            </span>
                                            <span className="text-[11px] text-zinc-500 tabular-nums">
                                                {((log.acctinputoctets + log.acctoutputoctets) / 1024 / 1024).toFixed(1)} MB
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
            <div className="px-6 py-2.5 border-t border-zinc-800/50 bg-[#0c0c0e] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-4">
                    <span className="text-[10px] text-zinc-600 font-bold tracking-tight">
                        Stream Status: {loading ? <span className="text-amber-500 animate-pulse">Synchronizing</span> : <span className="text-emerald-500">Synchronized</span>}
                    </span>
                    <span className="text-[10px] text-zinc-700 font-bold tracking-tight">
                        Interval: {refreshInterval/1000}s
                    </span>
                </div>
                <button 
                    onClick={onViewFullLogs}
                    className="text-[10px] font-bold text-zinc-500 hover:text-zinc-200 transition-colors flex items-center gap-1.5 tracking-tight"
                >
                    Full Diagnostic Logs <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
    );
}
