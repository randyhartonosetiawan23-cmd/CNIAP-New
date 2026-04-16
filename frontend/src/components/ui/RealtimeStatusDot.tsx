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

export function RealtimeStatusDot({ className }: { className?: string }) {
    const { isConnected, flowStats, activeAnomalyCount } = useRealtimeDashboard();

    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <button
                    className={cn(
                        "flex items-center gap-1.5 rounded-full px-2 py-1 text-xs",
                        "border transition-colors duration-300",
                        isConnected
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                            : "border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20",
                        className,
                    )}
                    aria-label={isConnected ? "Realtime: connected" : "Realtime: disconnected"}
                >
                    {isConnected ? (
                        <>
                            {/* Animated pulse dot */}
                            <span className="relative flex h-2 w-2">
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                            </span>
                            <Activity className="h-3 w-3" />
                        </>
                    ) : (
                        <>
                            <span className="relative flex h-2 w-2">
                                <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                            </span>
                            <WifiOff className="h-3 w-3" />
                        </>
                    )}
                </button>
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
