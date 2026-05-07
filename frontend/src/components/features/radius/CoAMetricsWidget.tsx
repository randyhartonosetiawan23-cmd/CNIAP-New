"use client";

import React from "react";
import { Card } from "@/components/ui/Card";
import { 
    Zap,
    Target,
    BarChart3,
    ShieldCheck,
    AlertTriangle
} from "lucide-react";
import { useCoAMetrics } from "@/hooks/useRadiusData";
import { cn } from "@/lib/utils";

// [2026-05-07] Antigravity
// CHANGE  : Simplified CoAMetricsWidget
// REASON  : User requested to avoid "vibecoder" aesthetics and excessive jargon
// IMPACT  : CoA Engine Visibility
// REF     : RADIUS-UI-SIMPLIFICATION

export function CoAMetricsWidget() {
    const { data: metrics, isLoading } = useCoAMetrics(24);

    if (isLoading) return (
        <Card className="p-6 h-full bg-zinc-950/40 border-zinc-800 animate-pulse">
            <div className="h-full bg-zinc-900/50 rounded-lg" />
        </Card>
    );

    const successRate = metrics?.success_rate || 0;
    
    return (
        <Card className="p-6 h-full bg-zinc-950/40 backdrop-blur-3xl border-zinc-800 flex flex-col group">
            <div className="flex items-center gap-3 mb-6">
                <Target size={14} className="text-zinc-500" />
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">CoA Engine Status</h3>
            </div>

            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Success Rate</span>
                        <div className="text-2xl font-bold text-zinc-100 font-mono">{successRate.toFixed(1)}%</div>
                    </div>
                    <div className={cn(
                        "p-2 rounded-lg border",
                        successRate > 95 ? "bg-emerald-500/5 border-emerald-500/10 text-emerald-500" : "bg-amber-500/5 border-amber-500/10 text-amber-500"
                    )}>
                        {successRate > 95 ? <ShieldCheck size={20} /> : <AlertTriangle size={20} />}
                    </div>
                </div>

                <div className="space-y-2">
                    <div className="h-1.5 w-full bg-zinc-900 rounded-full overflow-hidden border border-white/5">
                        <div 
                            className={cn(
                                "h-full rounded-full transition-all duration-1000",
                                successRate > 95 ? "bg-emerald-500" : "bg-amber-500"
                            )}
                            style={{ width: `${successRate}%` }}
                        />
                    </div>
                    <div className="flex justify-between text-[8px] font-bold text-zinc-600 uppercase">
                        <span>0%</span>
                        <span>100%</span>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
                        <div className="flex items-center gap-2 mb-1">
                            <Zap size={10} className="text-blue-500" />
                            <span className="text-[9px] font-bold uppercase text-zinc-500">Latency</span>
                        </div>
                        <p className="text-lg font-bold text-zinc-100 font-mono">{(metrics?.avg_latency_ms || 0).toFixed(0)}ms</p>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
                        <div className="flex items-center gap-2 mb-1">
                            <BarChart3 size={10} className="text-emerald-500" />
                            <span className="text-[9px] font-bold uppercase text-zinc-500">Total Req</span>
                        </div>
                        <p className="text-lg font-bold text-zinc-100 font-mono">{metrics?.total || 0}</p>
                    </div>
                </div>
            </div>
        </Card>
    );
}
