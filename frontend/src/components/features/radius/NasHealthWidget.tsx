"use client";

import React from "react";
import { Card } from "@/components/ui/Card";
import { 
    Server, 
    RefreshCcw, 
    Activity
} from "lucide-react";
import { useNasHealth } from "@/hooks/useRadiusData";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/ScrollArea";

// [2026-05-07] Antigravity
// CHANGE  : Simplified NasHealthWidget to be more professional and functional
// REASON  : User requested to avoid "vibecoder" aesthetics and excessive jargon
// IMPACT  : NAS Health Visibility
// REF     : RADIUS-UI-SIMPLIFICATION

export function NasHealthWidget() {
    const { data: nasHealth, isLoading, refetch } = useNasHealth();

    const getStatusLabel = (status: string) => {
        switch (status) {
            case 'online': return 'Online';
            case 'offline': return 'Offline';
            default: return 'Unknown';
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'online': return 'text-emerald-500';
            case 'offline': return 'text-rose-500';
            default: return 'text-zinc-500';
        }
    };

    return (
        <Card className="p-6 border-zinc-800 bg-zinc-950/40 backdrop-blur-3xl h-full flex flex-col group">
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <Server size={14} className="text-zinc-500" />
                    <h3 className="text-[11px] font-bold tracking-tight text-zinc-400">Node Connectivity Status</h3>
                </div>
                <button 
                    onClick={() => refetch()} 
                    className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-500 hover:text-zinc-200 transition-colors"
                >
                    <RefreshCcw size={12} className={cn(isLoading && "animate-spin")} />
                </button>
            </div>

            <ScrollArea className="flex-1 pr-4 max-h-[440px]">
                <div className="space-y-2">
                    {isLoading && Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="h-14 rounded-lg bg-zinc-900/50 animate-pulse border border-zinc-800" />
                    ))}

                    {!isLoading && nasHealth?.results.map((nas) => (
                        <div 
                            key={nas.nasname}
                            className="flex items-center justify-between p-3 rounded-lg bg-zinc-900/30 border border-zinc-800 hover:border-zinc-700 transition-all"
                        >
                            <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-zinc-200">{nas.shortname || nas.nasname}</span>
                                    <span className="text-[10px] font-mono text-zinc-600">{nas.nasname}</span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className={cn("text-[9px] font-bold", getStatusColor(nas.status))}>
                                        {getStatusLabel(nas.status)}
                                    </div>
                                    {nas.latency_ms !== null && (
                                        <div className="flex items-center gap-1 text-[9px] text-zinc-500">
                                            <Activity size={8} />
                                            {typeof nas.latency_ms === 'number' ? nas.latency_ms.toFixed(3) : nas.latency_ms}ms
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className={cn("w-1.5 h-1.5 rounded-full", nas.status === 'online' ? 'bg-emerald-500' : 'bg-rose-500')} />
                        </div>
                    ))}

                    {!isLoading && nasHealth?.results.length === 0 && (
                                <div className="py-12 text-center text-[10px] font-medium text-zinc-600 tracking-tight">
                                    No nodes detected
                                </div>
                    )}
                </div>
            </ScrollArea>

            <div className="mt-4 pt-4 border-t border-zinc-800 grid grid-cols-3 gap-2">
                <div className="flex flex-col">
                    <span className="text-[10px] font-bold text-zinc-600">Total</span>
                    <span className="text-xs font-bold text-zinc-300">{nasHealth?.total || 0}</span>
                </div>
                <div className="flex flex-col">
                    <span className="text-[10px] font-bold text-emerald-600">Online</span>
                    <span className="text-xs font-bold text-emerald-500">{nasHealth?.online || 0}</span>
                </div>
                <div className="flex flex-col">
                    <span className="text-[10px] font-bold text-rose-600">Offline</span>
                    <span className="text-xs font-bold text-rose-500">{nasHealth?.offline || 0}</span>
                </div>
            </div>
        </Card>
    );
}
