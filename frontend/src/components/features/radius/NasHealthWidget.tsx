// [2026-04-29] antigravity@cniap-project
// PERUBAHAN: Penyesuaian tipe data health summary dan perbaikan rendering conditional
// ALASAN   : Menyelesaikan error build tsc "Property results does not exist on type {}"
// DAMPAK   : Dashboard UI (NAS Inventory Widget)
// REF      : UI-FIX-2026-04-29
"use client";

import React from "react";
import { Card } from "@/components/ui/Card";
import { 
    Activity, 
    Server, 
    AlertCircle, 
    RefreshCcw,
    Clock,
    Zap
} from "lucide-react";
import { useNasHealth } from "@/hooks/useRadiusData";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

export function NasHealthWidget() {
    const { data: health, isLoading, isError, refetch, isRefetching } = useNasHealth();

    return (
        <Card className="p-6 h-full bg-surface-subtle/30 backdrop-blur-xl border-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)] transition-all group overflow-hidden relative">
            {/* Background Decoration */}
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-primary/5 rounded-full blur-3xl -z-10 group-hover:bg-primary/10 transition-colors duration-700" />
            
            <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                    <div className="p-2.5 bg-primary/10 rounded-xl group-hover:scale-110 transition-transform duration-500">
                        <Server className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                        <h3 className="text-xl font-black tracking-tight">NAS Inventory</h3>
                        <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">Infrastucture Health</p>
                    </div>
                </div>
                <button 
                    onClick={() => refetch()} 
                    disabled={isLoading || isRefetching}
                    className={cn(
                        "p-2 rounded-lg bg-surface-highlight/30 hover:bg-surface-highlight/50 transition-colors text-muted-foreground hover:text-foreground",
                        isRefetching && "animate-spin text-primary"
                    )}
                >
                    <RefreshCcw size={16} />
                </button>
            </div>

            {isLoading ? (
                <div className="space-y-4">
                    {[...Array(3)].map((_, i) => (
                        <div key={i} className="h-16 w-full rounded-2xl bg-surface-highlight/20 animate-pulse" />
                    ))}
                </div>
            ) : isError ? (
                <div className="flex flex-col items-center justify-center py-10 text-center space-y-4">
                    <div className="p-3 rounded-full bg-destructive/10 text-destructive">
                        <AlertCircle className="w-8 h-8" />
                    </div>
                    <div>
                        <p className="text-sm font-black">Connection Failed</p>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-widest mt-1">Telemetry unavailable</p>
                    </div>
                    <button 
                        onClick={() => refetch()}
                        className="px-4 py-2 rounded-xl bg-surface-highlight/30 hover:bg-surface-highlight/50 text-xs font-bold transition-all border border-[rgba(255,255,255,0.05)]"
                    >
                        Try Again
                    </button>
                </div>
            ) : (
                <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                    {health?.results.map((nas, idx) => (
                        <motion.div
                            key={nas.nas_id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.05 }}
                            className="p-4 rounded-2xl bg-surface-highlight/20 border border-[rgba(255,255,255,0.03)] hover:border-[rgba(255,255,255,0.1)] hover:bg-surface-highlight/30 transition-all"
                        >
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-3">
                                    <div className={cn(
                                        "w-2 h-2 rounded-full",
                                        nas.status === 'online' ? "bg-success shadow-[0_0_8px_rgba(34,197,94,0.5)]" : 
                                        nas.status === 'offline' ? "bg-destructive shadow-[0_0_8px_rgba(239,68,68,0.5)]" : "bg-warning"
                                    )} />
                                    <span className="text-sm font-black tracking-tight">{nas.shortname || nas.nasname}</span>
                                </div>
                                <Badge className={cn(
                                    "text-[9px] font-black uppercase tracking-widest",
                                    nas.status === 'online' ? "bg-success/10 text-success border-success/20" : 
                                    nas.status === 'offline' ? "bg-destructive/10 text-destructive border-destructive/20" : "bg-warning/10 text-warning border-warning/20"
                                )}>
                                    {nas.status}
                                </Badge>
                            </div>
                            
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-medium">
                                        <Activity size={12} className="text-primary/50" />
                                        {nas.nasname}
                                    </div>
                                    {nas.latency_ms !== null && (
                                        <div className="flex items-center gap-1.5 text-[10px] text-emerald-500 font-bold">
                                            <Zap size={12} className="opacity-70" />
                                            {nas.latency_ms.toFixed(1)}ms
                                        </div>
                                    )}
                                </div>
                                <div className="flex items-center gap-1.5 text-[9px] text-muted-foreground/60 font-bold uppercase tracking-tighter">
                                    <Clock size={10} />
                                    {format(new Date(nas.last_check), "HH:mm:ss")}
                                </div>
                            </div>

                            {nas.error && (
                                <div className="mt-2 text-[10px] text-destructive/80 font-medium italic flex items-center gap-1 bg-destructive/5 p-1.5 rounded-lg border border-destructive/10">
                                    <AlertCircle size={10} />
                                    {nas.error}
                                </div>
                            )}
                        </motion.div>
                    ))}

                    {health?.results.length === 0 && (
                        <div className="py-12 flex flex-col items-center justify-center text-center opacity-50">
                            <Server className="w-12 h-12 mb-4" />
                            <p className="text-sm font-bold">No NAS Devices Found</p>
                            <p className="text-xs">Add devices in NAS Inventory to monitor health.</p>
                        </div>
                    )}
                </div>
            )}

            {/* Bottom Summary */}
            {!isLoading && health && (
                <div className="mt-6 pt-6 border-t border-[rgba(255,255,255,0.05)] grid grid-cols-3 gap-2">
                    <div className="text-center">
                        <p className="text-lg font-black text-success">{health.online}</p>
                        <p className="text-[8px] uppercase tracking-widest font-black text-muted-foreground">Online</p>
                    </div>
                    <div className="text-center">
                        <p className="text-lg font-black text-destructive">{health.offline}</p>
                        <p className="text-[8px] uppercase tracking-widest font-black text-muted-foreground">Offline</p>
                    </div>
                    <div className="text-center">
                        <p className="text-lg font-black text-warning">{health.unknown}</p>
                        <p className="text-[8px] uppercase tracking-widest font-black text-muted-foreground">Unknown</p>
                    </div>
                </div>
            )}
        </Card>
    );
}
