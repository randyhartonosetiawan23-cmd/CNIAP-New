"use client";

import React from "react";
import { Card } from "@/components/ui/Card";
import { 
    Activity, 
    Zap,
    Target,
    BarChart3
} from "lucide-react";
import { useCoAMetrics } from "@/hooks/useRadiusData";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export function CoAMetricsWidget() {
    const { data: metrics, isLoading } = useCoAMetrics(24);

    if (isLoading) return (
        <Card className="p-6 h-full bg-surface-subtle/30 backdrop-blur-xl border-[rgba(255,255,255,0.05)] animate-pulse">
            <div className="h-full flex items-center justify-center">
                 <Activity className="w-8 h-8 text-muted-foreground/20 animate-pulse" />
            </div>
        </Card>
    );

    const successRate = metrics?.success_rate || 0;
    
    return (
        <Card className="p-6 h-full bg-surface-subtle/30 backdrop-blur-xl border-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)] transition-all group overflow-hidden relative">
            {/* Background Decoration */}
            <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-info/5 rounded-full blur-3xl -z-10 group-hover:bg-info/10 transition-colors duration-700" />
            
            <div className="flex items-center gap-4 mb-8">
                <div className="p-2.5 bg-info/10 rounded-xl group-hover:scale-110 transition-transform duration-500">
                    <Target className="w-6 h-6 text-info" />
                </div>
                <div>
                    <h3 className="text-xl font-black tracking-tight">CoA Engine</h3>
                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Policy Enforcement Health</p>
                </div>
            </div>

            <div className="space-y-8">
                {/* Success Rate Circle/Gauge style */}
                <div className="relative flex flex-col items-center justify-center py-6">
                    <div className="relative w-32 h-32">
                        {/* Static background circle */}
                        <svg className="w-full h-full -rotate-90">
                            <circle
                                cx="64"
                                cy="64"
                                r="58"
                                fill="transparent"
                                stroke="rgba(255,255,255,0.05)"
                                strokeWidth="8"
                            />
                            {/* Animated success circle */}
                            <motion.circle
                                cx="64"
                                cy="64"
                                r="58"
                                fill="transparent"
                                stroke={successRate > 90 ? "currentColor" : successRate > 70 ? "#f59e0b" : "#ef4444"}
                                className={cn(
                                    successRate > 90 ? "text-success" : "text-warning"
                                )}
                                strokeWidth="8"
                                strokeDasharray={364.4} // 2 * PI * r
                                initial={{ strokeDashoffset: 364.4 }}
                                animate={{ strokeDashoffset: 364.4 - (364.4 * successRate) / 100 }}
                                transition={{ duration: 1.5, ease: "easeOut" }}
                                strokeLinecap="round"
                            />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-2xl font-black">{successRate.toFixed(1)}%</span>
                            <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">Success</span>
                        </div>
                    </div>
                </div>

                {/* Detailed Metrics Grid */}
                <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-surface-highlight/20 border border-[rgba(255,255,255,0.03)]">
                        <div className="flex items-center gap-2 mb-1">
                            <Zap size={12} className="text-primary" />
                            <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Avg Latency</span>
                        </div>
                        <p className="text-lg font-black">{metrics?.avg_latency_ms?.toFixed(0) || 0}ms</p>
                    </div>
                    <div className="p-4 rounded-2xl bg-surface-highlight/20 border border-[rgba(255,255,255,0.03)]">
                        <div className="flex items-center gap-2 mb-1">
                            <BarChart3 size={12} className="text-info" />
                            <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Total Req</span>
                        </div>
                        <p className="text-lg font-black">{metrics?.total || 0}</p>
                    </div>
                </div>

                {/* Status Bar */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest">
                        <span className="text-muted-foreground">Enforcement Status</span>
                        <span className={cn(
                            successRate > 90 ? "text-success" : "text-warning"
                        )}>
                            {successRate > 90 ? "Operational" : "Degraded"}
                        </span>
                    </div>
                    <div className="h-1.5 w-full bg-surface-highlight/20 rounded-full overflow-hidden">
                        <motion.div 
                            className={cn(
                                "h-full rounded-full",
                                successRate > 90 ? "bg-success shadow-[0_0_10px_rgba(34,197,94,0.3)]" : "bg-warning"
                            )}
                            initial={{ width: 0 }}
                            animate={{ width: `${successRate}%` }}
                            transition={{ duration: 1, delay: 0.5 }}
                        />
                    </div>
                </div>
            </div>
        </Card>
    );
}
