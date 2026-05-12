// [2026-05-12] Antigravity
// CHANGE  : Created NasDnsForensics component for high-density network auditing
// REASON  : User requirement: Monitor top domains per NAS with SLD grouping and raw forensic logs
// IMPACT  : NAS Operational Diagnostics; enhanced L7 visibility
// REF     : NAS-DNS-FORENSICS-INTEGRATION

"use client";

import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { 
    IconWorld as World,
    IconSearch as Search,
    IconClock as Clock,
    IconChartBar as ChartBar,
    IconReload as Reload,
} from '@tabler/icons-react';
import { useNasDnsForensics } from '@/hooks/useRadiusData';
import { formatTime } from '@/lib/formatters';

interface NasDnsForensicsProps {
    nasIp: string;
}

export function NasDnsForensics({ nasIp }: NasDnsForensicsProps) {
    const [granularity, setGranularity] = useState<'1h' | '1d' | '1w'>('1d');
    const { data: forensics, isLoading, isRefetching, refetch } = useNasDnsForensics(nasIp, granularity);

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-[400px] gap-4">
                <div className="w-12 h-12 border-2 border-zinc-800 border-t-primary rounded-full animate-spin" />
                <span className="text-[11px] font-bold text-zinc-500 tracking-tight animate-pulse">
                    Synchronizing L7 Telemetry Registry...
                </span>
            </div>
        );
    }

    if (!forensics || (forensics.top_domains.length === 0 && forensics.recent_logs.length === 0)) {
        return (
            <div className="flex flex-col items-center justify-center h-[400px] gap-3 opacity-50 grayscale bg-zinc-950/20 border border-zinc-900/50">
                <World size={48} stroke={1} className="text-zinc-700" />
                <div className="text-center space-y-1">
                    <p className="text-[11px] font-bold text-zinc-500 uppercase tracking-widest">Telemetry Gap Detected</p>
                    <p className="text-[10px] font-medium text-zinc-600 italic">No packet-level DNS traffic matched for this infrastructure node.</p>
                </div>
            </div>
        );
    }

    const maxHits = Math.max(...forensics.top_domains.map(d => d.hits), 1);

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500 h-full flex flex-col">
            {/* Header Control Panel */}
            <div className="flex items-center justify-between border-b border-zinc-900 pb-4 shrink-0">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 flex items-center justify-center bg-primary/10 rounded-sm border border-primary/20">
                        <ChartBar size={16} className="text-primary hover:scale-110 transition-transform" />
                    </div>
                    <div>
                        <h3 className="text-[11px] font-black text-zinc-100 tracking-tight uppercase">Network Domain Forensics</h3>
                        <p className="text-[9px] font-bold text-zinc-500 uppercase tracking-tighter opacity-70">L7 Application Metadata Audit</p>
                    </div>
                </div>
                
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1 bg-zinc-950 p-0.5 border border-zinc-900 rounded-sm shadow-inner">
                        {(['1h', '1d', '1w'] as const).map((t) => (
                            <button
                                key={t}
                                onClick={() => setGranularity(t)}
                                className={cn(
                                    "px-4 py-1 text-[9px] font-black tracking-tighter uppercase transition-all rounded-[1px]",
                                    granularity === t 
                                        ? "bg-zinc-800 text-white shadow-xl ring-1 ring-zinc-700/50" 
                                        : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/50"
                                )}
                            >
                                {t}
                            </button>
                        ))}
                    </div>
                    
                    <button 
                        onClick={() => refetch()}
                        disabled={isRefetching}
                        className={cn(
                            "p-1.5 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 transition-all active:scale-95 group",
                            isRefetching && "opacity-50 cursor-not-allowed"
                        )}
                    >
                        <Reload size={14} className={cn("text-zinc-500 group-hover:text-zinc-300", isRefetching && "animate-spin")} />
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 flex-1 overflow-hidden min-h-0">
                {/* Top Domains Section */}
                <div className="flex flex-col gap-4 overflow-hidden h-full">
                    <div className="flex items-center justify-between pl-1">
                        <div className="flex items-center gap-2">
                            <Search size={14} className="text-zinc-600" />
                            <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Domain Distribution (Top 20 SLD)</span>
                        </div>
                        <span className="text-[9px] font-bold text-primary/50 uppercase">Collapsing Subdomains</span>
                    </div>
                    
                    <div className="bg-zinc-900/20 border border-zinc-900/80 shadow-[inset_0_0_40px_rgba(0,0,0,0.4)] p-6 space-y-4 overflow-y-auto custom-scrollbar flex-1 rounded-sm">
                        {forensics.top_domains.map((item, idx) => (
                            <div key={idx} className="space-y-2 group">
                                <div className="flex items-center justify-between text-[10px] font-black tracking-tight">
                                    <span className="text-zinc-200 group-hover:text-primary transition-colors flex items-center gap-2">
                                        {idx + 1}. <span className="font-bold">{item.domain}</span>
                                    </span>
                                    <div className="flex items-center gap-3">
                                        <span className="text-zinc-500 tabular-nums px-1.5 py-0.5 bg-zinc-950 border border-zinc-900 rounded-[2px]">{item.hits.toLocaleString()}</span>
                                    </div>
                                </div>
                                <div className="h-2 bg-zinc-950 border border-zinc-800/50 rounded-full overflow-hidden flex items-center shadow-inner">
                                    <div 
                                        className="h-full bg-primary/30 group-hover:bg-primary/50 transition-all duration-1000 relative rounded-full"
                                        style={{ width: `${(item.hits / maxHits) * 100}%` }}
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent animate-shimmer" />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Audit Logs Section */}
                <div className="flex flex-col gap-4 overflow-hidden h-full">
                    <div className="flex items-center gap-2 pl-1">
                        <Clock size={14} className="text-zinc-600" />
                        <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Live Flow Registry (Last 100)</span>
                    </div>
                    <div className="bg-zinc-950/50 border border-zinc-900/80 shadow-2xl overflow-hidden flex flex-col flex-1 rounded-sm">
                        <div className="flex-1 overflow-y-auto custom-scrollbar">
                            <table className="w-full text-left text-[10px] border-collapse">
                                <thead className="sticky top-0 bg-zinc-900 backdrop-blur-xl border-b border-zinc-800 z-10">
                                    <tr>
                                        <th className="px-5 py-3 font-black text-zinc-600 uppercase tracking-tighter w-28">Timestamp</th>
                                        <th className="px-5 py-3 font-black text-zinc-600 uppercase tracking-tighter w-28">Identity</th>
                                        <th className="px-5 py-3 font-black text-zinc-600 uppercase tracking-tighter w-32">Source IP</th>
                                        <th className="px-5 py-3 font-black text-zinc-600 uppercase tracking-tighter">Destination Resolve</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {forensics.recent_logs.map((log, idx) => (
                                        <tr key={idx} className="border-b border-zinc-900/50 hover:bg-zinc-900/30 transition-colors group">
                                            <td className="px-5 py-3 font-medium text-zinc-500 tabular-nums">
                                                {formatTime(log.timestamp)}
                                            </td>
                                            <td className="px-5 py-3">
                                                <span className={cn(
                                                    "px-1.5 py-0.5 border font-black rounded-[2px] text-[8px] uppercase tracking-tighter",
                                                    log.username && log.username !== 'Anonymous' 
                                                        ? "bg-blue-500/10 border-blue-500/20 text-blue-400" 
                                                        : "bg-zinc-900 border-zinc-800 text-zinc-600"
                                                )}>
                                                    {log.username || 'Anonymous'}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3 tabular-nums">
                                                <span className="px-2 py-0.5 bg-zinc-950 border border-zinc-900 text-emerald-500/80 font-black rounded-[2px] text-[9px]">
                                                    {log.client_ip}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="w-1.5 h-1.5 rounded-full bg-blue-500/20 group-hover:bg-blue-400 group-hover:shadow-[0_0_8px_rgba(96,165,250,0.4)] transition-all shrink-0" />
                                                    <span className="font-bold text-zinc-400 transition-colors group-hover:text-zinc-100 truncate max-w-[150px] xl:max-w-[200px]" title={log.domain}>
                                                        {log.domain}
                                                    </span>
                                                    <span className="text-[7px] font-black text-zinc-700 bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 rounded-[2px] uppercase opacity-60">
                                                        {log.query_type}
                                                    </span>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
