// [2026-05-10] Antigravity
// CHANGE  : Re-architected CoAAuditLog to match NasOperationalEvents list style
// REASON  : User feedback: align UI/UX patterns, eliminate all-caps, enforce industrial density
// IMPACT  : CoA Audit dashboard
// REF     : NOC-UI-CONSISTENCY

"use client";

import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCoALogs } from '@/services/radiusApi';
import { 
    IconServer as Server,
    IconUser as User,
    IconFilter as Filter,
    IconHistory as History,
    IconExternalLink as ExternalLink
} from '@tabler/icons-react';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';

interface CoAAuditLogProps {
    username?: string;
    nasIp?: string;
    limit?: number;
}

export function CoAAuditLog({ username, nasIp, limit = 100 }: CoAAuditLogProps) {
    const currentYear = new Date().getFullYear();
    const [selectedYear, setSelectedYear] = useState<string>(currentYear.toString());
    const [selectedMonth, setSelectedMonth] = useState<string>((new Date().getMonth() + 1).toString());

    const { data: logs = [], isLoading } = useQuery({
        queryKey: ['radius', 'coa-logs', { username, nasIp, year: selectedYear, month: selectedMonth, limit }],
        queryFn: () => getCoALogs({ 
            username, 
            year: parseInt(selectedYear), 
            month: parseInt(selectedMonth), 
            limit 
        }),
        refetchInterval: 30000, 
    });

    const months = [
        { value: "1", label: "January" }, { value: "2", label: "February" },
        { value: "3", label: "March" }, { value: "4", label: "April" },
        { value: "5", label: "May" }, { value: "6", label: "June" },
        { value: "7", label: "July" }, { value: "8", label: "August" },
        { value: "9", label: "September" }, { value: "10", label: "October" },
        { value: "11", label: "November" }, { value: "12", label: "December" }
    ];

    const years = useMemo(() => {
        const arr = [];
        for (let y = currentYear; y >= 2024; y--) {
            arr.push({ value: y.toString(), label: y.toString() });
        }
        return arr;
    }, [currentYear]);

    return (
        <div className="bg-[#0c0c0d] border border-zinc-800/60 flex flex-col">
            {/* Control Bar Header */}
            <div className="flex items-center justify-between px-6 py-2.5 border-b border-zinc-800/40">
                <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-emerald-500" />
                    <span className="text-[11px] font-bold text-zinc-100">Forensic Audit Trail</span>
                </div>

                <div className="flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-zinc-600 mr-1" />
                    <Select value={selectedYear} onValueChange={setSelectedYear}>
                        <SelectTrigger className="w-[90px] h-7 text-[10px] bg-zinc-900/50 border-zinc-800 rounded-none font-bold tabular-nums">
                            <SelectValue placeholder="Year" />
                        </SelectTrigger>
                        <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-300">
                            {years.map(y => (
                                <SelectItem key={y.value} value={y.value} className="text-[10px] font-bold py-2 focus:bg-primary/10 focus:text-primary">
                                    {y.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                        <SelectTrigger className="w-[110px] h-7 text-[10px] bg-zinc-900/50 border-zinc-800 rounded-none font-bold">
                            <SelectValue placeholder="Month" />
                        </SelectTrigger>
                        <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-300">
                            {months.map(m => (
                                <SelectItem key={m.value} value={m.value} className="text-[10px] font-bold py-2 focus:bg-primary/10 focus:text-primary">
                                    {m.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* List Body */}
            <div className="min-h-[300px] overflow-y-auto">
                {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-4">
                        <Spinner size="lg" className="text-emerald-500/20" />
                        <span className="text-[11px] font-medium text-zinc-500">Querying Audit Records...</span>
                    </div>
                ) : logs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-2">
                        <History className="w-6 h-6 text-zinc-800" />
                        <span className="text-[12px] text-zinc-600 font-medium">No Audit Data For Selected Period.</span>
                    </div>
                ) : (
                    <div className="divide-y divide-zinc-800/30">
                        {logs.map((log) => {
                            const isSuccess = log.status === 'success';
                            const isFailed = log.status === 'failed';
                            return (
                                <div key={log.request_id} className="px-6 py-3.5 hover:bg-zinc-900/40 transition-colors flex items-center justify-between group">
                                    <div className="flex items-center gap-4">
                                        <div className={cn(
                                            "w-1.5 h-1.5 rounded-full",
                                            isSuccess ? "bg-emerald-500" : isFailed ? "bg-rose-500" : "bg-amber-500 animate-pulse"
                                        )} />
                                        
                                        <div className="flex flex-col">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[11px] font-bold text-zinc-200 capitalize">
                                                    {log.request_type.replace(/_/g, ' ')}
                                                </span>
                                                <span className={cn(
                                                    "text-[10px] font-bold px-1.5 py-0.5 rounded-[2px] border capitalize",
                                                    isSuccess ? "text-emerald-500 border-emerald-500/20 bg-emerald-500/5" : 
                                                    isFailed ? "text-rose-500 border-rose-500/20 bg-rose-500/5" : 
                                                    "text-amber-500 border-amber-500/20 bg-amber-500/5"
                                                )}>
                                                    {log.status}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-3 mt-0.5">
                                                <span className="text-[11px] text-zinc-500 font-medium tabular-nums flex items-center gap-1">
                                                    <User size={10} className="text-zinc-600" /> {log.username}
                                                </span>
                                                <span className="text-[11px] text-zinc-500 font-medium tabular-nums flex items-center gap-1">
                                                    <Server size={10} className="text-zinc-600" /> {log.nas_ip}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-6">
                                        <div className="flex flex-col items-end">
                                            <span className="text-[11px] text-zinc-400 tabular-nums">
                                                {format(parseISO(log.created_at), 'dd MMM yyyy HH:mm:ss')}
                                            </span>
                                            <div className="flex items-center gap-3 mt-0.5">
                                                {log.latency_ms && (
                                                    <span className="text-[10px] text-zinc-600 font-bold">
                                                        {log.latency_ms.toFixed(0)}ms Latency
                                                    </span>
                                                )}
                                                <span className="text-[10px] font-mono text-zinc-700">
                                                    #{log.request_id.split('-')[0]}
                                                </span>
                                            </div>
                                        </div>
                                        <button className="p-1.5 text-zinc-600 hover:text-zinc-300 transition-colors opacity-0 group-hover:opacity-100">
                                            <ExternalLink size={14} />
                                        </button>
                                    </div>

                                    {log.error_message && (
                                        <div className="absolute left-0 right-0 bottom-0 px-6 py-1 bg-rose-500/5 text-[10px] text-rose-400/60 font-mono italic truncate pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                                            Exception: {log.error_message}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Footer */}
            <div className="px-6 py-2.5 border-t border-zinc-800/40 bg-zinc-950/40 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <span className="text-[10px] text-zinc-600 font-bold tracking-tight">
                        Audit Stream: <span className="text-emerald-500">Active</span>
                    </span>
                    <span className="text-[10px] text-zinc-700 font-bold tracking-tight">
                        Retention: 90 days
                    </span>
                </div>
                <div className="text-[10px] font-bold text-zinc-600 tabular-nums">
                    Total {logs.length} Records In View
                </div>
            </div>
        </div>
    );
}

