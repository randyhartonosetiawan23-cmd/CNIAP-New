// [2026-05-13] Antigravity
// CHANGE  : Rebuilt NasDnsForensics UI/UX layout mapping to premium Industrial Stealth aesthetics.
// REASON  : User requirement: Elevate typography, spacing, Title Case structures, and color consistency to WOW users.
// IMPACT  : Network Domain Forensics diagnostic views.
// REF     : NAS-DNS-FORENSICS-UIUX-POLISH

"use client";

import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { 
    IconWorld as World,
    IconSearch as Search,
    IconClock as Clock,
    IconReload as Reload,
} from '@tabler/icons-react';
import { 
    Tooltip, 
    TooltipContent, 
    TooltipProvider, 
    TooltipTrigger 
} from '@/components/ui/Tooltip';
import { useNasDnsForensics } from '@/hooks/useRadiusData';
import { formatTime } from '@/lib/formatters';

interface NasDnsForensicsProps {
    nasIp: string;
}

export function NasDnsForensics({ nasIp }: NasDnsForensicsProps) {
    const [granularity, setGranularity] = useState<'1h' | '1d' | '1w' | '1m' | '1y'>('1d');
    const { data: forensics, isLoading, isRefetching, refetch } = useNasDnsForensics(nasIp, granularity);

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-[400px] gap-4 bg-transparent rounded-sm">
                <div className="w-10 h-10 border-2 border-zinc-800 border-t-cyan-500 rounded-full animate-spin" />
                <span className="text-[11px] font-bold text-zinc-500 tracking-tight animate-pulse">
                    Synchronizing L7 Telemetry Registry...
                </span>
            </div>
        );
    }

    const maxHits = forensics ? Math.max(...forensics.top_domains.map(d => d.hits), 1) : 1;

    return (
        <div className="space-y-6 animate-in fade-in duration-500 h-full flex flex-col min-h-[500px]">
            {/* Header Control Panel */}
            <div className="flex items-center justify-between border-b border-zinc-900 pb-2 shrink-0">
                <div className="flex items-center gap-3">
                    <h4 className="text-[11px] font-bold text-zinc-400 tracking-tight">Network Domain Forensics</h4>
                    <span className="text-[10px] text-cyan-500/80 font-medium">L7 Application Metadata Audit</span>
                </div>
                
                <div className="flex items-center gap-3">
                    {/* Horizon Segment Selector */}
                    <div className="flex items-center gap-1 bg-zinc-950/80 px-1.5 py-0.5 rounded border border-zinc-900 shadow-inner">
                        <span className="text-[8px] font-bold text-zinc-500 tracking-wider px-1">Horizon:</span>
                        {(['1h', '1d', '1w', '1m', '1y'] as const).map((t) => (
                            <button
                                key={t}
                                type="button"
                                onClick={() => setGranularity(t)}
                                className={cn(
                                    "px-2 py-0.2 rounded text-[9px] font-bold transition-all",
                                    granularity === t 
                                        ? "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 shadow-[0_0_8px_rgba(6,182,212,0.15)]" 
                                        : "text-zinc-500 hover:text-zinc-300"
                                )}
                            >
                                {t === '1h' ? '1h' : t === '1d' ? '24h' : t === '1w' ? '7d' : t === '1m' ? '30d' : '1y'}
                            </button>
                        ))}
                    </div>
                    
                    <button 
                        type="button"
                        onClick={() => refetch()}
                        disabled={isRefetching}
                        className={cn(
                            "p-1 hover:bg-cyan-500/10 rounded transition-colors group",
                            isRefetching && "opacity-50 cursor-not-allowed"
                        )}
                        title="Reload Registry"
                    >
                        <Reload size={13} className={cn("text-zinc-500 group-hover:text-cyan-400 transition-colors", isRefetching && "animate-spin")} />
                    </button>
                </div>
            </div>

            {(!forensics || (forensics.top_domains.length === 0 && forensics.recent_logs.length === 0)) ? (
                <div className="flex flex-col items-center justify-center flex-1 gap-4 bg-transparent rounded-sm p-8 relative overflow-hidden min-h-[350px]">
                    <div className="absolute inset-0 bg-gradient-to-b from-cyan-500/5 to-transparent pointer-events-none" />
                    <div className="w-16 h-16 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center shadow-inner group">
                        <World size={32} stroke={1.2} className="text-zinc-600 group-hover:text-cyan-500 transition-colors duration-300" />
                    </div>
                    <div className="text-center space-y-1.5 max-w-sm z-10">
                        <p className="text-[12px] font-bold text-zinc-300 tracking-tight">Telemetry Gap Detected</p>
                        <p className="text-[11px] text-zinc-500 leading-relaxed">
                            No packet-level DNS traffic logs matched for this target infrastructure node within the selected horizon.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="mt-2 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-zinc-200 text-[10px] font-bold rounded-sm transition-all flex items-center gap-1.5"
                    >
                        <Reload size={12} className={cn(isRefetching && "animate-spin")} />
                        <span>Refresh Registry</span>
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 overflow-hidden min-h-0">
                    {/* Top Domains Section */}
                    <div className="flex flex-col gap-3 overflow-hidden h-full">
                         <div className="flex items-center justify-between px-1">
                            <div className="flex items-center gap-2">
                                <Search size={14} className="text-cyan-500" />
                                <span className="text-[11px] font-bold text-zinc-300 tracking-tight">Domain Distribution</span>
                            </div>
                            <TooltipProvider delayDuration={100}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <span className="text-[10px] text-zinc-500 cursor-help border-b border-dotted border-zinc-700">Collapsed subdomains</span>
                                    </TooltipTrigger>
                                    <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 text-[10px] max-w-[240px] leading-relaxed">
                                        Traffic for subdomains (e.g., api.zoom.com, status.zoom.com) is automatically consolidated into the primary domain for clarity.
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        </div>
                        
                        <div className="bg-[#0B0B0C] border border-zinc-900 p-5 space-y-3.5 overflow-y-auto custom-scrollbar flex-1 rounded-sm shadow-inner">
                            {forensics.top_domains.map((item, idx) => (
                                <div key={item.domain} className="space-y-1.5 group">
                                    <div className="flex items-center justify-between text-[11px] tracking-tight">
                                        <span className="text-zinc-300 group-hover:text-cyan-400 font-medium transition-colors flex items-center gap-1.5 truncate pr-2">
                                            <span className="text-zinc-600 font-mono text-[10px] w-4">{idx + 1}.</span> 
                                            <span className="truncate" title={item.domain}>{item.domain}</span>
                                        </span>
                                        <TooltipProvider delayDuration={100}>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <span className="text-cyan-400 font-mono font-bold text-[10px] bg-zinc-950 border border-zinc-900 px-2 py-0.5 rounded-sm tabular-nums shrink-0 cursor-help hover:bg-cyan-500/10 transition-colors">
                                                        {item.hits.toLocaleString()}
                                                    </span>
                                                </TooltipTrigger>
                                                <TooltipContent side="left" className="bg-zinc-900 border-zinc-800 text-[10px] leading-relaxed max-w-[200px]">
                                                    <p className="font-bold text-cyan-400 mb-1">Total DNS Hits</p>
                                                    <p>Cumulative count of DNS resolution requests (queries) intercepted within the selected time window.</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    </div>
                                    <div className="h-1.5 bg-zinc-950 border border-zinc-900 rounded-full overflow-hidden flex items-center">
                                        <div 
                                            className="h-full bg-cyan-500/40 group-hover:bg-cyan-400 transition-all duration-500 rounded-full"
                                            style={{ width: `${(item.hits / maxHits) * 100}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Audit Logs Section */}
                    <div className="flex flex-col gap-3 overflow-hidden h-full">
                        <div className="flex items-center gap-2 px-1">
                            <Clock size={14} className="text-cyan-500" />
                            <span className="text-[11px] font-bold text-zinc-300 tracking-tight">Live Flow Registry (Last 100 Logs)</span>
                        </div>
                        
                        <div className="bg-[#0B0B0C] border border-zinc-900 overflow-hidden flex flex-col flex-1 rounded-sm shadow-inner">
                            <div className="flex-1 overflow-y-auto custom-scrollbar">
                                <table className="w-full text-left text-[11px] border-collapse">
                                    <thead className="sticky top-0 bg-[#111113] border-b border-zinc-800 z-10">
                                        <tr>
                                            <th className="px-4 py-2.5 font-bold text-zinc-400 tracking-tight w-24 text-[10px]">Timestamp</th>
                                            <th className="px-4 py-2.5 font-bold text-zinc-400 tracking-tight w-28 text-[10px]">
                                                <TooltipProvider delayDuration={100}>
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <span className="cursor-help border-b border-dotted border-zinc-700">Identity</span>
                                                        </TooltipTrigger>
                                                        <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 text-[10px]">
                                                            The authenticated subscriber or user account associated with this request.
                                                        </TooltipContent>
                                                    </Tooltip>
                                                </TooltipProvider>
                                            </th>
                                            <th className="px-4 py-2.5 font-bold text-zinc-400 tracking-tight w-32 text-[10px]">
                                                <TooltipProvider delayDuration={100}>
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <span className="cursor-help border-b border-dotted border-zinc-700">Source IP</span>
                                                        </TooltipTrigger>
                                                        <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 text-[10px]">
                                                            The private or public IP address of the client device making the DNS query.
                                                        </TooltipContent>
                                                    </Tooltip>
                                                </TooltipProvider>
                                            </th>
                                            <th className="px-4 py-2.5 font-bold text-zinc-400 tracking-tight text-[10px]">Destination Resolve</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-900/60">
                                        {forensics.recent_logs.map((log, idx) => (
                                            <tr key={`${log.timestamp}-${idx}`} className="hover:bg-zinc-900/40 transition-colors group">
                                                <td className="px-4 py-2.5 text-zinc-500 font-mono text-[10px] whitespace-nowrap">
                                                    {formatTime(log.timestamp)}
                                                </td>
                                                <td className="px-4 py-2.5 whitespace-nowrap">
                                                    <span className={cn(
                                                        "px-2 py-0.5 rounded-sm font-bold text-[10px] tracking-tight border transition-colors",
                                                        log.username && log.username !== 'Anonymous' 
                                                            ? "bg-cyan-500/10 border-cyan-500/20 text-cyan-400" 
                                                            : "bg-zinc-900 border-zinc-900 text-zinc-500 font-normal"
                                                    )}>
                                                        {log.username || 'Anonymous'}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2.5 whitespace-nowrap">
                                                    <span className="px-2 py-0.5 bg-zinc-950 border border-zinc-900 text-emerald-400 font-mono text-[10px] rounded-sm">
                                                        {log.client_ip}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-1 h-1 rounded-full bg-cyan-500/40 group-hover:bg-cyan-400 transition-colors shrink-0" />
                                                        <span className="font-medium text-zinc-300 group-hover:text-cyan-300 transition-colors truncate max-w-[160px] xl:max-w-[220px]" title={log.domain}>
                                                            {log.domain}
                                                        </span>
                                                        <span className="text-[9px] text-zinc-600 border border-zinc-900 px-1 rounded font-mono shrink-0">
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
            )}
        </div>
    );
}
