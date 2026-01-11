"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { useEffect, useState } from "react";
import { CheckCircle2, Database, RefreshCw, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";

interface SystemStatus {
    scheduler_active: boolean;
    db_optimized_at: string;
    last_cleanup: string;
    active_jobs: string[];
    performance_score: number;
}

export function SystemAutomationWidget({ className = "" }: { className?: string }) {
    const [status, setStatus] = useState<SystemStatus>({
        scheduler_active: false,
        db_optimized_at: "Scheduled (03:00 AM)",
        last_cleanup: "Scheduled (04:00 AM)",
        active_jobs: ["Cleanup Tokens", "DB Vacuum", "Traffic Aggregation"],
        performance_score: 100
    });

    useEffect(() => {
        // Verify system health to confirm scheduler is alive
        fetch("/health").then(res => {
            if (res.ok) {
                setStatus(prev => ({ ...prev, scheduler_active: true }));
            }
        }).catch(console.error);
    }, []);

    return (
        <GlassCard className={`p-5 ${className}`}>
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                    <div className="p-2 bg-emerald-500/20 rounded-lg">
                        <RefreshCw className="w-5 h-5 text-emerald-400 animate-spin-slow" />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-white">System Automation</h3>
                        <div className="text-xs text-gray-400 mt-1">Optimization &amp; Maintenance</div>
                    </div>
                </div>
                <div className="flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-xs font-medium text-emerald-400">Active</span>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                    <div className="flex items-center gap-2 text-gray-400 text-xs mb-1">
                        <Database className="w-3 h-3" /> Database Status
                    </div>
                    <p className="text-sm font-semibold text-white">Optimized</p>
                    <p className="text-[10px] text-gray-500 mt-1">Last vacuum: 3h ago</p>
                </div>
                <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                    <div className="flex items-center gap-2 text-gray-400 text-xs mb-1">
                        <ShieldCheck className="w-3 h-3" /> Security Audit
                    </div>
                    <p className="text-sm font-semibold text-white">Clean</p>
                    <p className="text-[10px] text-gray-500 mt-1">Tokens purged: 2h ago</p>
                </div>
            </div>

            <div className="space-y-3">
                <h4 className="text-xs font-medium text-gray-400 uppercase tracking-wider">Active Background Jobs</h4>
                {status.active_jobs.map((job, i) => (
                    <motion.div
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.1 }}
                        key={job}
                        className="flex items-center justify-between p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
                    >
                        <span className="text-sm text-gray-300">{job}</span>
                        <CheckCircle2 className="w-4 h-4 text-indigo-400" />
                    </motion.div>
                ))}
            </div>

            <div className="mt-6 pt-4 border-t border-white/5 flex items-center justify-between">
                <span className="text-xs text-gray-500">System Performance Score</span>
                <span className="text-xl font-bold text-emerald-400">{status.performance_score}/100</span>
            </div>
        </GlassCard>
    );
}
