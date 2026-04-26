import React from "react";
import { Activity, ChevronRight, Shield, Zap } from "lucide-react";
import { SectionHeader } from "./SectionHeader";
import { cn } from "@/lib/utils";

export interface RecentAction {
    id: string;
    type: "coa" | "policy" | "config" | "user" | "system";
    action: string;
    target: string;
    performer: string;
    timestamp: string;
    severity: "info" | "warning" | "critical";
}

interface RecentActionsListProps {
    data: RecentAction[];
    onViewAll?: () => void;
}

export const RecentActionsList: React.FC<RecentActionsListProps> = ({ data, onViewAll }) => {
    return (
        <div>
            <SectionHeader
                title="Recent Actions"
                icon={Activity}
                onViewAll={onViewAll}
            />
            <div className="flex flex-col gap-2">
                {data.length === 0 ? (
                    <div className="p-8 text-center rounded-xl border border-dashed border-[rgba(255,255,255,0.1)] bg-white/[0.02]">
                        <Activity className="w-6 h-6 text-slate-600 mx-auto mb-2" />
                        <p className="text-sm text-slate-500">No recent critical actions recorded</p>
                    </div>
                ) : (
                    data.map((action) => (
                        <div
                            key={action.id}
                            className="group flex items-center justify-between p-3 rounded-xl bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] border border-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)] transition-all cursor-pointer"
                        >
                            <div className="flex items-center gap-4">
                                <div className={cn(
                                    "flex items-center justify-center w-10 h-10 rounded-lg border shadow-sm",
                                    action.severity === "critical" ? "bg-red-500/10 border-red-500/20 text-red-400" :
                                        action.severity === "warning" ? "bg-amber-500/10 border-amber-500/20 text-amber-400" : "bg-blue-500/10 border-blue-500/20 text-blue-400"
                                )}>
                                    {action.type === "coa" ? <Zap className="w-5 h-5" /> :
                                        action.type === "policy" ? <Shield className="w-5 h-5" /> :
                                            <Activity className="w-5 h-5" />}
                                </div>
                                <div>
                                    <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">
                                        {action.action}
                                    </p>
                                    <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                                        <span className="font-mono text-xs text-slate-400 bg-[rgba(255,255,255,0.05)] px-1.5 rounded">{action.target}</span>
                                        <span>•</span>
                                        <span className="font-medium text-slate-400">{action.performer}</span>
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="text-xs text-slate-500 font-mono bg-[rgba(255,255,255,0.05)] px-2 py-1 rounded">
                                    {new Date(action.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                                <ChevronRight className="w-4 h-4 text-slate-700 group-hover:text-slate-400 transition-colors" />
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
};
