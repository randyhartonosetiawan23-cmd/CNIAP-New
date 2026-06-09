"use client";

/**
 * RealtimeStatusDot — Minimal WebSocket connection indicator.
 *
 * Shows in the Header as a coloured dot:
 *   🟢  Connected   — live data streaming
 *   🔴  Disconnected — trying to reconnect
 *
 * Clicking it shows a tooltip with flow stats and anomaly count.
 */

import { cn } from "@/lib/utils";
import { useRealtimeDashboard } from "@/context/RealtimeContext";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@/components/ui/Tooltip";
import { Activity, WifiOff, AlertTriangle } from "lucide-react";

function _formatBps(bps: number): string {
    if (bps >= 1e9) return `${(bps / 1e9).toFixed(1)} Gbps`;
    if (bps >= 1e6) return `${(bps / 1e6).toFixed(1)} Mbps`;
    if (bps >= 1e3) return `${(bps / 1e3).toFixed(1)} Kbps`;
    return `${bps.toFixed(0)} bps`;
}

export interface RealtimeStatusDotProps {
    className?: string;
    status?: 'online' | 'offline' | 'warning' | 'error' | string;
    size?: 'sm' | 'md' | 'lg';
    pulse?: boolean;
}

export function RealtimeStatusDot({ 
    className, 
    status: manualStatus,
    size = 'md',
    pulse = true 
}: RealtimeStatusDotProps) {
    const realtime = useRealtimeDashboard();
    
    const isConnected = manualStatus ? (manualStatus === 'online' || manualStatus === 'success') : realtime.isConnected;
    const { flowStats, activeAnomalyCount } = realtime;

    const sizeClasses = {
        sm: 'h-1.5 w-1.5',
        md: 'h-1.5 w-1.5',
        lg: 'h-2 w-2'
    }[size];

    const containerClasses = cn(
        "flex h-8 items-center gap-2 px-3 rounded-md border transition-all duration-300 select-none",
        isConnected
            ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-500 hover:bg-emerald-500/10"
            : "border-rose-500/20 bg-rose-500/5 text-rose-500 hover:bg-rose-500/10",
        className,
    );

    const dotContent = (
        <span className={cn("relative flex shrink-0", sizeClasses)}>
            {isConnected && pulse && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500" style={{ opacity: 0.6 }} />
            )}
            <span className={cn("relative inline-flex rounded-full", sizeClasses, isConnected ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]")} />
        </span>
    );

    const trigger = (
        <button
            className={containerClasses}
            aria-label={isConnected ? "Status: online" : "Status: offline"}
        >
            {dotContent}
            <span className="text-[10px] font-bold uppercase tracking-widest">
                {isConnected ? "Live" : "Offline"}
            </span>
            {!manualStatus && (isConnected ? <Activity className="h-3 w-3 opacity-50" /> : <WifiOff className="h-3 w-3 opacity-50" />)}
        </button>
    );

    if (manualStatus) {
        return trigger;
    }

    return (
        <Tooltip>
            <TooltipTrigger asChild>
                {trigger}
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-[#111318] border-[#1f2230] p-3 text-[11px] shadow-2xl">
                {isConnected ? (
                    <div className="space-y-2">
                        <div className="flex items-center justify-between gap-4">
                            <span className="font-bold uppercase tracking-wider text-emerald-500">Node Connected</span>
                            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        </div>
                        <div className="h-px bg-[#1f2230]" />
                        {flowStats ? (
                            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                                <span className="text-zinc-500 uppercase font-semibold text-[9px]">Flow Rate</span>
                                <span className="text-zinc-200 text-right">{flowStats.flowsPerSecond.toLocaleString()} FPS</span>
                                
                                <span className="text-zinc-500 uppercase font-semibold text-[9px]">Throughput</span>
                                <span className="text-zinc-200 text-right">{_formatBps(flowStats.bandwidth * 8)}</span>
                                
                                <span className="text-zinc-500 uppercase font-semibold text-[9px]">Active Nodes</span>
                                <span className="text-zinc-200 text-right">{flowStats.activeExporters}</span>
                            </div>
                        ) : (
                            <p className="text-zinc-500 italic">Syncing stream telemetry...</p>
                        )}
                        {activeAnomalyCount > 0 && (
                            <div className="mt-2 px-2 py-1 bg-amber-500/10 border border-amber-500/20 rounded text-amber-500 text-[10px] font-bold uppercase flex items-center gap-2">
                                <AlertTriangle className="w-3 h-3" />
                                {activeAnomalyCount} Active Anomalies
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="space-y-1">
                        <p className="font-bold uppercase text-rose-500 tracking-wider">Interface Offline</p>
                        <p className="text-zinc-500">Attempting core reconnect...</p>
                    </div>
                )}
            </TooltipContent>
        </Tooltip>
    );
}
