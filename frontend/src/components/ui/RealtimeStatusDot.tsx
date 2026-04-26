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
import { Activity, WifiOff } from "lucide-react";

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
        md: 'h-2 w-2',
        lg: 'h-3 w-3'
    }[size];

    const containerClasses = cn(
        "flex items-center gap-1.5 rounded-full border transition-colors duration-300",
        size === 'sm' ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-xs",
        isConnected
            ? "border-[rgba(16,185,129,0.3)] bg-[rgba(16,185,129,0.1)] text-emerald-400 hover:bg-[rgba(16,185,129,0.2)]"
            : "border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20",
        className,
    );

    const dotContent = (
        <span className={cn("relative flex", sizeClasses)}>
            {isConnected && pulse && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400" style={{ opacity: 0.75 }} />
            )}
            <span className={cn("relative inline-flex rounded-full", sizeClasses, isConnected ? "bg-emerald-500" : "bg-red-500")} />
        </span>
    );

    const trigger = (
        <button
            className={containerClasses}
            aria-label={isConnected ? "Status: online" : "Status: offline"}
        >
            {dotContent}
            {!manualStatus && (isConnected ? <Activity className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />)}
        </button>
    );

    // If manualStatus is provided, we return just the dot (no tooltip needed for simple indicator)
    if (manualStatus) {
        return trigger;
    }

    return (
        <Tooltip>
            <TooltipTrigger asChild>
                {trigger}
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs text-xs">
                {isConnected ? (
                    <div className="space-y-1">
                        <p className="font-semibold text-emerald-400">Live — Connected</p>
                        {flowStats ? (
                            <>
                                <p>
                                    <span className="text-muted-foreground">Flow rate: </span>
                                    {flowStats.flowsPerSecond.toLocaleString()} fps
                                </p>
                                <p>
                                    <span className="text-muted-foreground">Throughput: </span>
                                    {_formatBps(flowStats.bytesPerSecond * 8)}
                                </p>
                                <p>
                                    <span className="text-muted-foreground">Exporters: </span>
                                    {flowStats.activeExporters}
                                </p>
                            </>
                        ) : (
                            <p className="text-muted-foreground">Awaiting flow data…</p>
                        )}
                        {activeAnomalyCount > 0 && (
                            <p className="text-amber-400 font-medium">
                                ⚠ {activeAnomalyCount} active anomal{activeAnomalyCount === 1 ? "y" : "ies"}
                            </p>
                        )}
                    </div>
                ) : (
                    <div>
                        <p className="font-semibold text-red-400">Disconnected</p>
                        <p className="text-muted-foreground">Reconnecting…</p>
                    </div>
                )}
            </TooltipContent>
        </Tooltip>
    );
}
