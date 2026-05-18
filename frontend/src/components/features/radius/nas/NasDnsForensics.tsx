// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized border radius of modal dialogs, inputs, checkboxes, panels, buttons, and badges from rounded-sm/rounded-t-sm to rounded/rounded-t.
// REASON  : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT  : NAS operational view, forms, detail views, and bulk actions.
// REF     : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE  : Replaced circular spinning loading screen with a modern, high-fidelity skeletal layout matching real NOC dashboards.
// REASON  : User requirement to eliminate annoying spinners and slow-feeling loads; skeleton layouts drastically improve perceived speed.
// IMPACT  : DNS Resolution tab panel inside NasDetailModal.
// REF     : NOC-PERCEIVED-SPEED-2026

"use client";

import React, { useState, useMemo } from 'react';
import { cn } from '@/lib/utils';
import {
    Globe,
    Search,
    Time,
    Renew,
    ChevronDown,
    ChevronRight,
    Calendar,
    Filter,
} from '@carbon/icons-react';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/Tooltip';
import { useNasDnsForensics } from '@/hooks/useRadiusData';
import { formatTime } from '@/lib/formatters';

interface NasDnsForensicsProps {
    nasIp: string;
}

// ─── Helper: extract root domain from FQDN ───────────────────────────────────
function getRootDomain(fqdn: string): string {
    const parts = fqdn.split('.');
    if (parts.length <= 2) return fqdn;
    return parts.slice(-2).join('.');
}

const EMPTY_SUBDOMAINS: Record<string, { fqdn: string; count: number; last: string }[]> = {};

export function NasDnsForensics({ nasIp }: NasDnsForensicsProps) {
    const [granularity, setGranularity] = useState<'1h' | '1d' | '1w' | '1m' | '1y'>('1d');
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedDomain, setExpandedDomain] = useState<string | null>(null);
    const [logSearch, setLogSearch] = useState('');

    const { data: forensics, isLoading, isRefetching, refetch } = useNasDnsForensics(nasIp, granularity);

    // ─── Subdomain drill-down: group recent_logs by root domain ──────────────
    const subdomainMap = useMemo(() => {
        if (!forensics?.recent_logs || forensics.recent_logs.length === 0) return EMPTY_SUBDOMAINS;
        
        const map: Record<string, Record<string, { count: number; last: string }>> = {};
        for (const log of forensics.recent_logs) {
            const root = getRootDomain(log.domain);
            if (!map[root]) map[root] = {};
            if (!map[root][log.domain]) map[root][log.domain] = { count: 0, last: log.timestamp };
            map[root][log.domain].count++;
            if (log.timestamp > map[root][log.domain].last) map[root][log.domain].last = log.timestamp;
        }
        // Convert to sorted array per root
        const result: Record<string, { fqdn: string; count: number; last: string }[]> = {};
        for (const root of Object.keys(map)) {
            result[root] = Object.entries(map[root])
                .map(([fqdn, v]) => ({ fqdn, ...v }))
                .sort((a, b) => b.count - a.count);
        }
        return result;
    }, [forensics]);

    // ─── Filtered top_domains by search ──────────────────────────────────────
    const filteredDomains = useMemo(() => {
        if (!forensics) return [];
        const domainMap = new Map<string, number>();

        // 1. Add all top_domains
        if (forensics.top_domains) {
            forensics.top_domains.forEach(d => {
                domainMap.set(d.domain, d.hits);
            });
        }

        // 2. Add missing root domains from recent_logs
        if (forensics.recent_logs) {
            forensics.recent_logs.forEach(log => {
                const root = getRootDomain(log.domain);
                if (!domainMap.has(root)) {
                    domainMap.set(root, 0); 
                }
            });
        }

        const allDomains = Array.from(domainMap.entries()).map(([domain, hits]) => ({ domain, hits }));

        const q = searchQuery.toLowerCase().trim();
        if (!q) {
            return forensics.top_domains || [];
        }

        const filtered = allDomains.filter(d => {
            if (d.domain.toLowerCase().includes(q)) return true;
            const subs = subdomainMap[d.domain];
            if (subs && subs.some(sub => sub.fqdn.toLowerCase().includes(q))) {
                return true;
            }
            return false;
        });

        return filtered.sort((a, b) => b.hits - a.hits);
    }, [forensics, searchQuery, subdomainMap]);

    // ─── Filtered recent_logs by logSearch ───────────────────────────────────
    const filteredLogs = useMemo(() => {
        if (!forensics?.recent_logs) return [];
        const q = logSearch.toLowerCase().trim();
        if (!q) return forensics.recent_logs;
        return forensics.recent_logs.filter(l =>
            l.domain.toLowerCase().includes(q) ||
            l.client_ip.includes(q) ||
            (l.username || '').toLowerCase().includes(q)
        );
    }, [forensics, logSearch]);

    const maxHits = useMemo(() => filteredDomains.length > 0 ? Math.max(...filteredDomains.map(d => d.hits), 1) : 1, [filteredDomains]);
    const isMonthly = useMemo(() => granularity === '1m' || granularity === '1y', [granularity]);

    // ─── Loading State ────────────────────────────────────────────────────────
    if (isLoading) {
        return (
            <div className="space-y-6 animate-pulse">
                {/* Sleek Scanning Bar */}
                <div className="h-0.5 bg-zinc-900 overflow-hidden relative w-full rounded">
                    <div className="absolute top-0 bottom-0 left-0 bg-sky-500/30 w-1/3 animate-pulse" />
                </div>
                
                <div className="grid grid-cols-3 gap-6">
                    {/* Top Domains Card Skeleton */}
                    <div className="col-span-2 p-5 bg-zinc-900/10 border border-zinc-800/50 rounded-[3px] space-y-4">
                        <div className="h-2 w-1/3 bg-zinc-800 rounded" />
                        <div className="space-y-3 pt-2">
                            <div className="h-6 bg-zinc-900/40 rounded w-full" />
                            <div className="h-6 bg-zinc-900/40 rounded w-[92%]" />
                            <div className="h-6 bg-zinc-900/40 rounded w-[85%]" />
                        </div>
                    </div>
                    {/* Query Density Card Skeleton */}
                    <div className="col-span-1 p-5 bg-zinc-900/10 border border-zinc-800/50 rounded-[3px] space-y-4">
                        <div className="h-2 w-1/2 bg-zinc-800 rounded" />
                        <div className="space-y-3 pt-2">
                            <div className="h-6 bg-zinc-900/40 rounded w-full" />
                            <div className="h-6 bg-zinc-900/40 rounded w-full" />
                            <div className="h-6 bg-zinc-900/40 rounded w-full" />
                        </div>
                    </div>
                </div>
                
                {/* DNS Log Stream Skeleton */}
                <div className="p-5 bg-zinc-900/10 border border-zinc-800/50 rounded-[3px] space-y-4">
                    <div className="h-2.5 w-1/4 bg-zinc-800 rounded" />
                    <div className="space-y-2 pt-2">
                        <div className="h-8 bg-zinc-900/30 rounded w-full" />
                        <div className="h-8 bg-zinc-900/30 rounded w-full" />
                        <div className="h-8 bg-zinc-900/30 rounded w-full" />
                        <div className="h-8 bg-zinc-900/30 rounded w-full" />
                    </div>
                </div>
            </div>
        );
    }

    // ─── Empty State ──────────────────────────────────────────────────────────
    const isEmpty = !forensics ||
        (forensics.top_domains.length === 0 && forensics.recent_logs.length === 0);

    return (
        <div className="space-y-4 flex flex-col flex-1 overflow-hidden">

            {/* ── Header ── */}
            <div className="flex items-center justify-between border-b border-zinc-800/50 pb-3 shrink-0">
                <div className="flex items-center gap-3">
                    <Globe size={14} className="text-zinc-500" />
                    <span className="text-[11.5px] font-bold text-zinc-400 tracking-tight">DNS Resolution Forensics</span>
                    <span className="text-[9px] font-bold text-zinc-600 border border-zinc-800 px-1.5 py-0.5 rounded tracking-tighter">L7 Audit</span>
                </div>
                <div className="flex items-center gap-2">
                    {/* Horizon Selector */}
                    <div className="flex items-center gap-0.5 bg-zinc-900/10 px-1.5 py-0.5 rounded-[3px] border border-zinc-800/50">
                        <span className="text-[8px] font-bold text-zinc-600 tracking-wider pr-1">Window:</span>
                        {(['1h', '1d', '1w', '1m', '1y'] as const).map((t) => (
                            <button
                                key={t}
                                type="button"
                                onClick={() => { setGranularity(t); setExpandedDomain(null); }}
                                className={cn(
                                    "px-1.5 py-0.5 rounded text-[9px] font-bold transition-all",
                                    granularity === t
                                        ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                        : "text-zinc-600 hover:text-zinc-300"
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
                        className={cn("p-1 hover:bg-zinc-800 rounded transition-colors group", isRefetching && "opacity-40")}
                    >
                        <Renew size={13} className={cn("text-zinc-500 group-hover:text-zinc-300 transition-colors", isRefetching && "animate-spin")} />
                    </button>
                </div>
            </div>

            {isEmpty ? (
                // ── Empty State ──
                <div className="flex flex-col items-center justify-center flex-1 gap-4 p-8 min-h-[350px] relative">
                    <div className="w-14 h-14 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                        <Globe size={28} className="text-zinc-600" />
                    </div>
                    <div className="text-center space-y-1.5 max-w-sm">
                        <p className="text-[12px] font-bold text-zinc-300">No DNS Telemetry Detected</p>
                        <p className="text-[11px] text-zinc-600 leading-relaxed">
                            No DNS traffic logs found for this NAS within the selected window. Try a wider time range or verify DNS interception is active.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="px-3 py-1.5 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-zinc-200 text-[10px] font-bold rounded transition-all flex items-center gap-1.5"
                    >
                        <Renew size={12} className={cn(isRefetching && "animate-spin")} />
                        <span>Refresh Registry</span>
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 overflow-hidden min-h-0">

                    {/* ── LEFT PANEL: Domain Ranking + Search + Drill-down ── */}
                    <div className="flex flex-col gap-3 overflow-hidden">
                        {/* Section Header */}
                        <div className="flex items-center justify-between px-0.5">
                            <div className="flex items-center gap-2">
                                {isMonthly
                                    ? <Calendar size={13} className="text-zinc-500" />
                                    : <Filter size={13} className="text-zinc-500" />
                                }
                                <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">
                                    {isMonthly ? 'Monthly Top Domains' : 'Domain Distribution'}
                                </h4>
                                <span className="text-[9px] font-bold text-zinc-600">
                                    ({filteredDomains.length} domains)
                                </span>
                            </div>
                            <TooltipProvider delayDuration={100}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <span className="text-[9px] text-zinc-600 cursor-help border-b border-dotted border-zinc-800">
                                            Collapsed subdomains
                                        </span>
                                    </TooltipTrigger>
                                    <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 text-[10px] max-w-[240px] leading-relaxed">
                                        Root domain counts aggregate all subdomains. Click any domain to expand subdomain detail.
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        </div>

                        {/* Search Input */}
                        <div className="relative">
                            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-600 pointer-events-none" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={e => { setSearchQuery(e.target.value); setExpandedDomain(null); }}
                                placeholder="Filter domains..."
                                className="w-full bg-zinc-950 border border-zinc-800/50 rounded pl-7 pr-3 py-1.5 text-[11px] text-zinc-300 placeholder-zinc-700 focus:outline-none focus:border-sky-500/40 transition-colors"
                            />
                        </div>

                        {/* Domain List */}
                        <div className="bg-[#0c0c0e] border border-zinc-800/50 overflow-y-auto custom-scrollbar flex-1 rounded-[3px]">
                            {filteredDomains.length === 0 ? (
                                <div className="flex items-center justify-center py-12 text-zinc-700 text-[11px] font-bold">
                                    No domains match &quot;{searchQuery}&quot;
                                </div>
                            ) : (
                                <div className="p-4 space-y-1">
                                    {filteredDomains.map((item, idx) => {
                                        const subs = subdomainMap[getRootDomain(item.domain)] || [];
                                        const hasSubs = subs.length > 1 || (subs.length === 1 && subs[0].fqdn !== item.domain);
                                        const isExpanded = expandedDomain === item.domain;

                                        return (
                                            <div key={item.domain} className="group/domain">
                                                {/* ── Domain Row ── */}
                                                <div
                                                    className={cn(
                                                        "flex items-center gap-2 py-2 px-2 rounded transition-colors cursor-pointer",
                                                        isExpanded ? "bg-sky-500/5 border border-sky-500/10" : "hover:bg-zinc-900/40 border border-transparent"
                                                    )}
                                                    onClick={() => setExpandedDomain(isExpanded ? null : item.domain)}
                                                >
                                                    {/* Expand toggle */}
                                                    <span className="text-zinc-700 shrink-0 w-3">
                                                        {hasSubs
                                                            ? (isExpanded ? <ChevronDown size={10} className="text-sky-500" /> : <ChevronRight size={10} />)
                                                            : null
                                                        }
                                                    </span>
                                                    {/* Rank */}
                                                    <span className="text-zinc-700 font-mono text-[9px] w-5 shrink-0">{idx + 1}.</span>
                                                    {/* Domain name */}
                                                    <span className="text-zinc-300 group-hover/domain:text-sky-300 font-medium text-[11px] transition-colors flex-1 truncate" title={item.domain}>
                                                        {item.domain}
                                                    </span>
                                                    {/* Hit count */}
                                                    <span className="text-sky-400 font-mono font-bold text-[10px] bg-zinc-900/10 border border-zinc-800/50 px-1.5 py-0.5 rounded tabular-nums shrink-0">
                                                        {item.hits.toLocaleString()}
                                                    </span>
                                                </div>

                                                {/* ── Bar ── */}
                                                <div className="h-1 mx-2 mb-1 bg-zinc-950 rounded-full overflow-hidden">
                                                    <div
                                                        className={cn("h-full rounded-full transition-all duration-700", isExpanded ? "bg-sky-400" : "bg-sky-500/30 group-hover/domain:bg-sky-500/60")}
                                                        style={{ width: `${(item.hits / maxHits) * 100}%` }}
                                                    />
                                                </div>

                                                {/* ── Subdomain Drill-down ── */}
                                                {isExpanded && hasSubs && (
                                                    <div className="ml-5 mr-2 mb-2 bg-zinc-900/10 border border-zinc-800/50 rounded overflow-hidden">
                                                        <div className="px-3 py-1.5 border-b border-zinc-800/50 flex items-center gap-2">
                                                            <Globe size={10} className="text-sky-600" />
                                                            <span className="text-[10.5px] font-bold text-zinc-500 tracking-tight">Subdomain Breakdown</span>
                                                        </div>
                                                        <div className="divide-y divide-zinc-900/40">
                                                            {subs.map(sub => (
                                                                <div key={sub.fqdn} className="flex items-center justify-between px-3 py-1.5 hover:bg-zinc-900/30 transition-colors group/sub">
                                                                    <span className="text-[10px] font-mono text-zinc-400 group-hover/sub:text-sky-400 transition-colors truncate flex-1 pr-2" title={sub.fqdn}>
                                                                        {sub.fqdn}
                                                                    </span>
                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                        <span className="text-[9px] text-zinc-600 font-mono">{formatTime(sub.last)}</span>
                                                                        <span className="text-[9px] font-bold text-sky-500/70 tabular-nums bg-sky-500/5 px-1.5 py-0.5 rounded border border-sky-500/10">
                                                                            ×{sub.count}
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ── RIGHT PANEL: Live DNS Log Stream ── */}
                    <div className="flex flex-col gap-3 overflow-hidden">
                        <div className="flex items-center justify-between px-0.5">
                            <div className="flex items-center gap-2">
                                <Time size={13} className="text-sky-500" />
                                <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Live Flow Registry</h4>
                                <span className="text-[9px] font-bold text-zinc-600">({filteredLogs.length} entries)</span>
                            </div>
                        </div>

                        {/* Log search */}
                        <div className="relative">
                            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-600 pointer-events-none" />
                            <input
                                type="text"
                                value={logSearch}
                                onChange={e => setLogSearch(e.target.value)}
                                placeholder="Filter by domain, IP, or user..."
                                className="w-full bg-zinc-950 border border-zinc-800/50 rounded pl-7 pr-3 py-1.5 text-[11px] text-zinc-300 placeholder-zinc-700 focus:outline-none focus:border-sky-500/40 transition-colors"
                            />
                        </div>

                        {/* Log Table */}
                        <div className="bg-[#0c0c0e] border border-zinc-800/50 flex flex-col flex-1 rounded-[3px] overflow-hidden">
                            <div className="flex-1 overflow-y-auto custom-scrollbar">
                                <table className="w-full text-left text-[11px] border-collapse">
                                    <thead className="sticky top-0 bg-[#111113] border-b border-zinc-800 z-10">
                                        <tr>
                                            <th className="px-3 py-2 font-bold text-zinc-400 tracking-tight text-[10px] w-20">Time</th>
                                            <th className="px-3 py-2 font-bold text-zinc-400 tracking-tight text-[10px] w-24">
                                                <TooltipProvider delayDuration={100}>
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <span className="cursor-help border-b border-dotted border-zinc-700">Identity</span>
                                                        </TooltipTrigger>
                                                        <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 text-[10px]">
                                                            Authenticated RADIUS subscriber
                                                        </TooltipContent>
                                                    </Tooltip>
                                                </TooltipProvider>
                                            </th>
                                            <th className="px-3 py-2 font-bold text-zinc-400 tracking-tight text-[10px]">FQDN Resolution</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-900/50">
                                        {filteredLogs.length === 0 ? (
                                            <tr>
                                                <td colSpan={3} className="px-4 py-10 text-center text-zinc-700 text-[11px] font-bold">
                                                    No logs match &quot;{logSearch}&quot;
                                                </td>
                                            </tr>
                                        ) : filteredLogs.map((log, idx) => (
                                            <tr key={`${log.timestamp}-${idx}`} className="hover:bg-zinc-900/40 transition-colors group">
                                                <td className="px-3 py-2 text-zinc-600 font-mono text-[9px] whitespace-nowrap">
                                                    {formatTime(log.timestamp)}
                                                </td>
                                                <td className="px-3 py-2 whitespace-nowrap">
                                                    <span className={cn(
                                                        "px-1.5 py-0.5 rounded font-bold text-[9px] tracking-tight border",
                                                        log.username && log.username !== 'Anonymous'
                                                            ? "bg-sky-500/10 border-sky-500/20 text-sky-400"
                                                            : "bg-zinc-900 border-zinc-800 text-zinc-600"
                                                    )}>
                                                        {log.username || 'Anon'}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2">
                                                    <div className="flex items-center gap-1.5">
                                                        <div className="w-1 h-1 rounded-full bg-sky-500/40 group-hover:bg-sky-400 transition-colors shrink-0" />
                                                        <span className="font-mono text-zinc-300 group-hover:text-sky-300 transition-colors truncate max-w-[180px]" title={log.domain}>
                                                            {log.domain}
                                                        </span>
                                                        <span className="text-[8px] text-zinc-700 border border-zinc-800/50 px-1 rounded font-mono shrink-0">
                                                            {log.query_type}
                                                        </span>
                                                    </div>
                                                    <div className="text-[9px] text-zinc-700 font-mono mt-0.5 pl-2.5">{log.client_ip}</div>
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
