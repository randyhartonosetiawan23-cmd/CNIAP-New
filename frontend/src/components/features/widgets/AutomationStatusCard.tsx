import React from "react";
import { Zap } from "lucide-react";
import { SectionHeader } from "./SectionHeader";
import { cn } from "@/lib/utils";
import type { SystemHealth } from "@/components/ui/SystemHealthIndicator";

export interface AutomationStatus {
    status: SystemHealth;
    queuedJobs: number;
    runningJobs: number;
    failedJobs24h: number;
    lastCompleted: string;
}

interface AutomationStatusCardProps {
    data: AutomationStatus;
    onViewAll?: () => void;
}

export const AutomationStatusCard: React.FC<AutomationStatusCardProps> = ({ data, onViewAll }) => {
    return (
        <div className="p-5 rounded-2xl border border-[rgba(255,255,255,0.05)] bg-[rgba(255,255,255,0.05)] backdrop-blur-sm hover:bg-white/[0.07] transition-colors relative overflow-hidden">
            <div className="absolute top-0 right-0 p-3 opacity-[0.05] pointer-events-none">
                <Zap size={80} />
            </div>
            <SectionHeader
                title="Automation Queue"
                status={data.status}
                icon={Zap}
                onViewAll={onViewAll}
            />
            <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] hover:border-[rgba(6,182,212,0.2)] transition-colors">
                    <span className="text-2xl font-bold font-mono text-blue-400 mb-1">{data.queuedJobs}</span>
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Queued</span>
                </div>
                <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] hover:border-amber-400/20 transition-colors">
                    <span className="text-2xl font-bold font-mono text-amber-400 mb-1">{data.runningJobs}</span>
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Running</span>
                </div>
                <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] hover:border-red-400/20 transition-colors">
                    <span className={cn(
                        "text-2xl font-bold font-mono mb-1",
                        data.failedJobs24h > 0 ? "text-red-400" : "text-emerald-400"
                    )}>
                        {data.failedJobs24h}
                    </span>
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Failed</span>
                </div>
            </div>
        </div>
    );
};
