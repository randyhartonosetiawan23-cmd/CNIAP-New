// [2026-05-07] Antigravity
// CHANGE  : Created NasOperationalEvents component for high-density event monitoring
// REASON  : Implements the "Event Layer" of the NOC interface modernization
// IMPACT  : NAS management dashboard (Event Stream)
// REF     : UI-NOC-EVENT-LAYER

import React, { useState, useEffect, useCallback } from 'react';
import { getAuthLogs, getAccountingRecords, type PostAuthLog, type AccountingRecord } from '@/services/radiusApi';
import { formatTimestamp } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { 
    IconActivity as Activity, 
    IconShieldCheck as ShieldCheck, 
    IconHistory as History,
    IconRefresh as RefreshCw,
    IconCircleCheck as CheckCircle,
    IconCircleX as XCircle,
    IconArrowUpRight as ArrowUpRight,
    IconArrowDownLeft as ArrowDownLeft
} from '@tabler/icons-react';

interface NasOperationalEventsProps {
    nasIp?: string;
    refreshInterval?: number;
}

export function NasOperationalEvents({ nasIp, refreshInterval = 30000 }: NasOperationalEventsProps) {
    const [activeTab, setActiveTab] = useState<'auth' | 'acct'>('auth');
    const [authLogs, setAuthLogs] = useState<PostAuthLog[]>([]);
    const [acctLogs, setAcctLogs] = useState<AccountingRecord[]>([]);
    const [loading, setLoading] = useState(false);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            if (activeTab === 'auth') {
                const res = await getAuthLogs({ limit: 10, nas_ip: nasIp });
                setAuthLogs(res.items);
            } else {
                const res = await getAccountingRecords({ limit: 10, nas_ip: nasIp });
                setAcctLogs(res.items);
            }
        } catch (err) {
            console.error('Failed to fetch operational events:', err);
        } finally {
            setLoading(false);
        }
    }, [activeTab, nasIp]);

    useEffect(() => {
        fetchData();
        const interval = setInterval(() => fetchData(), refreshInterval);
        return () => clearInterval(interval);
    }, [fetchData, refreshInterval]);

    return (
        <div className="bg-[#0c0c0d] border border-zinc-800/60 flex flex-col">
            {/* Header Tabs */}
            <div className="flex items-center justify-between px-6 py-2.5 border-b border-zinc-800/40">
                <div className="flex items-center gap-1">
                    <button 
                        onClick={() => setActiveTab('auth')}
                        className={cn(
                            "px-4 py-1 text-[12px] font-medium transition-all border",
                            activeTab === 'auth' 
                                ? "text-zinc-100 border-zinc-700 bg-zinc-800/40" 
                                : "text-zinc-500 border-transparent hover:text-zinc-300"
                        )}
                    >
                        Auth Logs
                    </button>
                    <button 
                        onClick={() => setActiveTab('acct')}
                        className={cn(
                            "px-4 py-1 text-[12px] font-medium transition-all border",
                            activeTab === 'acct' 
                                ? "text-zinc-100 border-zinc-700 bg-zinc-800/40" 
                                : "text-zinc-500 border-transparent hover:text-zinc-300"
                        )}
                    >
                        Acct Logs
                    </button>
                </div>
                <div className="flex items-center gap-3">
                    <span className="text-[11px] text-zinc-600 font-medium tracking-tight">
                        {loading ? 'Refreshing...' : 'Real-time'}
                    </span>
                </div>
            </div>

            {/* List Body */}
            <div className="min-h-[300px] max-h-[440px] overflow-y-auto custom-scrollbar">
                {activeTab === 'auth' ? (
                    <div className="divide-y divide-zinc-800/30">
                        {authLogs.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 gap-2">
                                <ShieldCheck className="w-6 h-6 text-zinc-800" />
                                <span className="text-[12px] text-zinc-600 font-medium">No recent logs found.</span>
                            </div>
                        ) : (
                            authLogs.map((log, idx) => {
                                const isAccept = log.pass?.toLowerCase().includes('accept');
                                return (
                                    <div key={idx} className="px-6 py-3.5 hover:bg-zinc-900/40 transition-colors flex items-center justify-between group">
                                        <div className="flex items-center gap-4">
                                            <div className={cn(
                                                 "w-1.5 h-1.5 rounded-full",
                                                 isAccept ? "bg-emerald-500" : "bg-rose-500"
                                             )} />
                                             <div className="flex flex-col">
                                                 <div className="flex items-center gap-2">
                                                     <span className="text-[12px] font-semibold text-zinc-200">{log.username}</span>
                                                     <span className={cn(
                                                         "text-[10px] font-medium px-1.5 py-0.5 rounded border border-zinc-800",
                                                         isAccept ? "text-emerald-500 bg-emerald-500/5" : "text-rose-500 bg-rose-500/5"
                                                     )}>
                                                         {isAccept ? 'Access-Accept' : 'Access-Reject'}
                                                     </span>
                                                 </div>
                                                 <span className="text-[11px] text-zinc-500 font-medium">
                                                     {log.nas_ip_address} &bull; {log.reply || 'No response'}
                                                 </span>
                                             </div>
                                        </div>
                                        <div className="flex flex-col items-end">
                                            <span className="text-[11px] text-zinc-400 tabular-nums">{formatTimestamp(log.auth_date)}</span>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                ) : (
                    <div className="divide-y divide-zinc-800/30">
                         {acctLogs.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 gap-2">
                                <Activity className="w-6 h-6 text-zinc-800" />
                                <span className="text-[12px] text-zinc-600 font-medium">No session data.</span>
                            </div>
                        ) : (
                            acctLogs.map((log, idx) => {
                                const isStart = !log.acct_stop_time;
                                return (
                                    <div key={idx} className="px-6 py-3.5 hover:bg-zinc-900/40 transition-colors flex items-center justify-between group">
                                        <div className="flex items-center gap-4">
                                            <div className={cn(
                                                 "w-1.5 h-1.5 rounded-full",
                                                 isStart ? "bg-blue-500" : "bg-zinc-700"
                                             )} />
                                             <div className="flex flex-col">
                                                 <div className="flex items-center gap-2">
                                                     <span className="text-[12px] font-semibold text-zinc-200">{log.username}</span>
                                                     <span className={cn(
                                                         "text-[10px] font-medium px-1.5 py-0.5 rounded border border-zinc-800",
                                                         isStart ? "text-blue-400 bg-blue-500/5" : "text-zinc-500 bg-zinc-800/40"
                                                     )}>
                                                         {isStart ? 'Acct-Start' : 'Acct-Stop'}
                                                     </span>
                                                 </div>
                                                 <span className="text-[11px] text-zinc-500 font-medium">
                                                     {log.nas_ip_address} &bull; {log.acct_session_id?.slice(0, 12)}
                                                 </span>
                                             </div>
                                        </div>
                                        <div className="flex flex-col items-end">
                                            <span className="text-[11px] text-zinc-400 tabular-nums">
                                                {formatTimestamp(log.acct_start_time || '')}
                                            </span>
                                            <span className="text-[11px] text-zinc-500 tabular-nums">
                                                {((log.acct_input_octets + log.acct_output_octets) / 1024 / 1024).toFixed(1)} MB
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
            <div className="px-6 py-2.5 border-t border-zinc-800/40 bg-zinc-900/20 flex items-center justify-between">
                <span className="text-[11px] text-zinc-600 font-medium">
                    Showing recent activity.
                </span>
                <button className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-200 transition-colors flex items-center gap-1.5">
                    System Logs <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
    );
}
