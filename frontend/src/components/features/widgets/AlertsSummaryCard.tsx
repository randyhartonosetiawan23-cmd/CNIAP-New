import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { SectionHeader } from "./SectionHeader";

export interface AlertSummary {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
}

interface AlertsSummaryCardProps {
    data: AlertSummary;
    onViewAll?: () => void;
}

export const AlertsSummaryCard: React.FC<AlertsSummaryCardProps> = ({ data, onViewAll }) => {
    return (
        <div className="p-5 rounded-2xl border border-[rgba(255,255,255,0.05)] bg-[rgba(255,255,255,0.05)] backdrop-blur-sm hover:bg-white/[0.07] transition-colors relative overflow-hidden">
            <div className="absolute top-0 right-0 p-3 opacity-[0.05] pointer-events-none">
                <AlertTriangle size={80} />
            </div>
            <SectionHeader
                title="Active Alerts"
                icon={AlertTriangle}
                onViewAll={onViewAll}
            />
            <div className="flex items-center gap-3 pt-4 h-24">
                {data.total === 0 ? (
                    <div className="flex flex-col items-center justify-center w-full h-full text-emerald-400">
                        <div className="p-3 rounded-full bg-[rgba(16,185,129,0.1)] mb-2 border border-[rgba(16,185,129,0.2)]">
                            <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <span className="text-sm font-medium">All Systems Nominal</span>
                    </div>
                ) : (
                    <div className="grid grid-cols-3 gap-3 w-full">
                        {data.critical > 0 && (
                            <div className="flex flex-col items-center justify-center p-2 rounded-xl bg-red-500/10 border border-red-500/20">
                                <span className="text-xl font-bold text-red-400">{data.critical}</span>
                                <span className="text-[10px] uppercase font-semibold text-red-400/80">Critical</span>
                            </div>
                        )}
                        {data.high > 0 && (
                            <div className="flex flex-col items-center justify-center p-2 rounded-xl bg-orange-500/10 border border-orange-500/20">
                                <span className="text-xl font-bold text-orange-400">{data.high}</span>
                                <span className="text-[10px] uppercase font-semibold text-orange-400/80">High</span>
                            </div>
                        )}
                        {data.medium > 0 && (
                            <div className="flex flex-col items-center justify-center p-2 rounded-xl bg-amber-500/10 border border-amber-500/20">
                                <span className="text-xl font-bold text-amber-400">{data.medium}</span>
                                <span className="text-[10px] uppercase font-semibold text-amber-400/80">Medium</span>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};
