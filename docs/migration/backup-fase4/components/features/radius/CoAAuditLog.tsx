// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized CoAAuditLog to use Carbon icons (Server, User, Filter, History, Launch, ChevronLeft, ChevronRight) and 4px rounded corners.
// REASON  : Consistency with NAS visual layout system and CNIAP-wide standard.
// IMPACT  : RADIUS Sessions forensic CoA audit trail.
// REF     : BORDER-RADIUS-HARMONIZATION-2

"use client";

import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCoALogs } from '@/services/radius-api';
import { 
    Network_2,
    User,
    Filter,
    Time,
    Launch,
    ChevronLeft,
    ChevronRight
} from '@carbon/icons-react';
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
        <div className="bg-transparent border-0 flex flex-col overflow-hidden">
            {/* Control Bar Header */}
            <div className="flex items-center justify-between px-4 py-2 bg-[#0f0f11] border-b border-zinc-800/60">
                <div className="flex items-center gap-2">
                    <Time className="w-4 h-4 text-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.2)]" />
                    <span className="text-[11px] font-black text-zinc-400 tracking-widest uppercase">Forensic Audit Trail</span>
                </div>

                <div className="flex items-center gap-2">
                    <Filter className="w-3 h-3 text-zinc-600 mr-1" />
                    <Select value={selectedYear} onValueChange={setSelectedYear}>
                        <SelectTrigger className="w-[80px] h-7 text-[10px] bg-zinc-950 border-zinc-800 rounded font-black uppercase tracking-tighter cursor-pointer">
                            <SelectValue placeholder="Year" />
                        </SelectTrigger>
                        <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-300 rounded shadow-2xl">
                            {years.map(y => (
                                <SelectItem key={y.value} value={y.value} className="text-[10px] font-bold py-2 focus:bg-primary/10 focus:text-primary rounded">
                                    {y.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                        <SelectTrigger className="w-[100px] h-7 text-[10px] bg-zinc-950 border-zinc-800 rounded font-black uppercase tracking-tighter cursor-pointer">
                            <SelectValue placeholder="Month" />
                        </SelectTrigger>
                        <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-300 rounded shadow-2xl">
                            {months.map(m => (
                                <SelectItem key={m.value} value={m.value} className="text-[10px] font-bold py-2 focus:bg-primary/10 focus:text-primary rounded">
                                    {m.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* List Body */}
            <div className="min-h-[400px] max-h-[600px] overflow-y-auto custom-scrollbar">
                {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-4">
                        <Spinner size="lg" className="text-emerald-500/20" />
                        <span className="text-[10px] font-black text-zinc-600 uppercase tracking-[0.2em] animate-pulse">Querying Registry...</span>
                    </div>
                ) : logs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-2">
                        <Time className="w-6 h-6 text-zinc-800" />
                        <span className="text-[11px] text-zinc-600 font-black uppercase tracking-widest">Zero Forensic Data Found</span>
                    </div>
                ) : (
                    <div className="divide-y divide-zinc-800/30">
                        {logs.map((log) => {
                            const isSuccess = log.status === 'success';
                            const isFailed = log.status === 'failed';
                            return (
                                <div key={log.request_id} className="px-4 py-3 hover:bg-zinc-900/40 transition-colors flex items-center justify-between group relative">
                                    <div className="flex items-center gap-4">
                                        <div className={cn(
                                            "w-1.5 h-1.5 rounded-full shadow-[0_0_8px_rgba(0,0,0,0.5)]",
                                            isSuccess ? "bg-emerald-500 shadow-emerald-500/20" : 
                                            isFailed ? "bg-rose-500 shadow-rose-500/20" : 
                                            "bg-amber-500 animate-pulse"
                                        )} />
                                        
                                        <div className="flex flex-col">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[11px] font-bold text-zinc-200 uppercase tracking-tight">
                                                    {log.request_type.replace(/_/g, ' ')}
                                                </span>
                                                <span className={cn(
                                                    "text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-tighter",
                                                    isSuccess ? "text-emerald-500 border-emerald-500/20 bg-emerald-500/5" : 
                                                    isFailed ? "text-rose-500 border-rose-500/20 bg-rose-500/5" : 
                                                    "text-amber-500 border-amber-500/20 bg-amber-500/5"
                                                )}>
                                                    {log.status}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-3 mt-1">
                                                <span className="text-[10px] text-zinc-500 font-bold tabular-nums flex items-center gap-1">
                                                    <User size={10} className="text-zinc-600" /> {log.username}
                                                </span>
                                                <span className="text-[10px] text-zinc-500 font-bold tabular-nums flex items-center gap-1">
                                                    <Network_2 size={10} className="text-zinc-600" /> {log.nas_ip}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-6">
                                        <div className="flex flex-col items-end">
                                            <span className="text-[10px] text-zinc-400 tabular-nums font-bold">
                                                {format(parseISO(log.created_at), 'dd MMM yyyy HH:mm:ss')}
                                            </span>
                                            <div className="flex items-center gap-3 mt-1">
                                                {log.latency_ms && (
                                                    <span className="text-[9px] text-zinc-600 font-bold uppercase tracking-tighter">
                                                        {log.latency_ms.toFixed(0)}ms Latency
                                                    </span>
                                                )}
                                                <span className="text-[9px] font-mono text-zinc-700 font-bold uppercase tracking-tighter">
                                                    #{log.request_id.split('-')[0]}
                                                </span>
                                            </div>
                                        </div>
                                        <button className="h-8 w-8 flex items-center justify-center text-zinc-600 hover:text-zinc-300 transition-colors opacity-0 group-hover:opacity-100 rounded">
                                            <Launch size={14} />
                                        </button>
                                    </div>

                                    {log.error_message && (
                                        <div className="absolute left-0 right-0 bottom-0 px-4 py-0.5 bg-rose-500/5 text-[9px] text-rose-400/40 font-mono italic truncate pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                                            EXCEPTION_MAP: {log.error_message}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Footer */}
            <div className="h-10 px-4 bg-[#0c0c0e] border-t border-zinc-800/50 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <span className="text-[10px] text-zinc-600 font-bold uppercase tracking-widest">
                        Audit Stream: <span className="text-emerald-500">Active</span>
                    </span>
                    <span className="text-[10px] text-zinc-700 font-bold uppercase tracking-widest border-l border-zinc-800 pl-4">
                        Retention: 90D
                    </span>
                </div>
                <div className="flex items-center gap-4">
                    <div className="text-[10px] font-bold text-zinc-600 tabular-nums uppercase tracking-tighter">
                        Total {logs.length} Records
                    </div>
                    <div className="flex items-center gap-1 border-l border-zinc-800 pl-4">
                        <button className="p-1 text-zinc-600 hover:text-zinc-300 disabled:opacity-20 transition-colors rounded">
                            <ChevronLeft size={16} />
                        </button>
                        <span className="text-[10px] font-mono font-bold text-zinc-400 px-2 uppercase tracking-tighter">
                            Page 01
                        </span>
                        <button className="p-1 text-zinc-600 hover:text-zinc-300 disabled:opacity-20 transition-colors rounded">
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
