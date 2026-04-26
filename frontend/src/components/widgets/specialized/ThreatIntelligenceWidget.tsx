/**
 * Threat Intelligence Widget - CNIAP v2
 * 
 * Security threat feed with geolocation visualization.
 * Shows real-time threat detection and risk assessment.
 */

"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
    Globe, 
    AlertOctagon, 
    AlertTriangle,
    Info,
    MapPin,
    Clock,
    TrendingUp,
    Ban
} from "lucide-react";
import { BaseWidget } from "@/components/widgets/base/BaseWidget";
import { useWidgetData } from "@/hooks/useWidgetData";
import type { BaseWidgetProps } from "@/types/widget-base";
import { cn } from "@/lib/utils";

interface ThreatEvent {
    id: string;
    severity: "critical" | "high" | "medium" | "low";
    type: string;
    sourceIp: string;
    country: string;
    countryCode: string;
    targetAsset: string;
    timestamp: string;
    blocked: boolean;
}

interface ThreatData {
    riskScore: number;
    totalThreats24h: number;
    blocked24h: number;
    activeIncidents: number;
    topCountries: Array<{
        country: string;
        code: string;
        count: number;
    }>;
    recentThreats: ThreatEvent[];
    threatsByType: Array<{
        type: string;
        count: number;
        percentage: number;
    }>;
}

import { apiFetch } from "@/lib/api-client";

// Real API function
const fetchThreatData = async (): Promise<ThreatData> => {
    const response = await apiFetch<ThreatData>("/dashboard/data/threat-intelligence");
    return response;
};

// Risk score gauge
function RiskScoreGauge({ score }: { score: number }) {
    const getColor = (s: number) => {
        if (s >= 70) return { color: "text-red-500", bg: "bg-red-500", label: "CRITICAL" };
        if (s >= 50) return { color: "text-orange-500", bg: "bg-orange-500", label: "HIGH" };
        if (s >= 30) return { color: "text-amber-500", bg: "bg-amber-500", label: "MODERATE" };
        return { color: "text-emerald-500", bg: "bg-emerald-500", label: "LOW" };
    };
    const config = getColor(score);
    
    return (
        <div className="relative">
            <div className="flex items-center gap-3">
                <div className="relative w-16 h-16">
                    {/* Outer ring */}
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 64 64">
                        <circle
                            cx="32" cy="32" r="28"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="4"
                            className="text-slate-800"
                        />
                        <motion.circle
                            cx="32" cy="32" r="28"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="4"
                            strokeLinecap="round"
                            className={config.color}
                            initial={{ strokeDashoffset: 176 }}
                            animate={{ strokeDashoffset: 176 - (score / 100) * 176 }}
                            transition={{ duration: 1, ease: "easeOut" }}
                            style={{ strokeDasharray: 176 }}
                        />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                        <span className={cn("text-xl font-bold", config.color)}>{score}</span>
                    </div>
                </div>
                <div>
                    <div className={cn("text-xs font-bold uppercase tracking-wider", config.color)}>
                        {config.label}
                    </div>
                    <div className="text-[10px] text-slate-500">Risk Level</div>
                </div>
            </div>
        </div>
    );
}

// Threat item
function ThreatItem({ threat, index }: { threat: ThreatEvent; index: number }) {
    const severityConfig = {
        critical: { icon: AlertOctagon, color: "text-red-500", bg: "bg-red-500/10", border: "border-red-500/30" },
        high: { icon: AlertTriangle, color: "text-orange-500", bg: "bg-orange-500/10", border: "border-orange-500/30" },
        medium: { icon: AlertTriangle, color: "text-amber-500", bg: "bg-amber-500/10", border: "border-amber-500/30" },
        low: { icon: Info, color: "text-blue-500", bg: "bg-blue-500/10", border: "border-blue-500/30" },
    };
    
    const config = severityConfig[threat.severity];
    const Icon = config.icon;
    
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            className={cn(
                "p-2 rounded-lg border transition-all hover:scale-[1.02]",
                config.bg, config.border
            )}
        >
            <div className="flex items-start gap-2">
                <Icon className={cn("w-4 h-4 mt-0.5 shrink-0", config.color)} />
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-200">{threat.type}</span>
                        {threat.blocked && (
                            <span className="flex items-center gap-0.5 text-[9px] text-emerald-400 bg-[rgba(16,185,129,0.2)] px-1.5 py-0.5 rounded-full">
                                <Ban className="w-2.5 h-2.5" /> Blocked
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500">
                        <span className="font-mono">{threat.sourceIp}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {threat.country}
                        </span>
                    </div>
                </div>
                <div className="flex items-center gap-1 text-[10px] text-slate-500">
                    <Clock className="w-3 h-3" />
                    {threat.timestamp}
                </div>
            </div>
        </motion.div>
    );
}

// Country stat
function CountryStat({ country, index }: { country: ThreatData["topCountries"][0]; index: number }) {
    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: index * 0.1 }}
            className="flex items-center gap-2 bg-[rgba(2,6,23,0.3)] rounded-lg px-2 py-1.5"
        >
            <Globe className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-xs text-slate-300">{country.code}</span>
            <span className="text-[10px] font-bold text-slate-400 ml-auto">{country.count}</span>
        </motion.div>
    );
}

export function ThreatIntelligenceWidget(props: BaseWidgetProps) {
    const { data, state, refresh } = useWidgetData<ThreatData>({
        fetchFn: fetchThreatData,
        refreshInterval: props.config?.refreshInterval || 30,
        queryKey: ["threat-intelligence", props.id],
    });

    return (
        <BaseWidget
            {...props}
            title={props.config?.title || "Threat Intelligence"}
            state={state}
            onRefresh={refresh}
            contentClassName="bg-gradient-to-b from-[rgba(2,6,23,0.5)] to-red-950/10"
        >
            <div className="flex flex-col h-full gap-3 p-1">
                {/* Header Stats */}
                <div className="flex items-start justify-between">
                    <RiskScoreGauge score={data?.riskScore || 0} />
                    
                    <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="bg-[rgba(2,6,23,0.5)] rounded-lg p-2">
                            <div className="text-lg font-bold text-slate-200">{data?.totalThreats24h?.toLocaleString() || 0}</div>
                            <div className="text-[10px] text-slate-500">Threats 24h</div>
                        </div>
                        <div className="bg-[rgba(16,185,129,0.1)] border border-[rgba(16,185,129,0.2)] rounded-lg p-2">
                            <div className="text-lg font-bold text-emerald-400">{data?.blocked24h?.toLocaleString() || 0}</div>
                            <div className="text-[10px] text-[rgba(16,185,129,0.7)]">Blocked</div>
                        </div>
                        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-2">
                            <div className="text-lg font-bold text-red-400">{data?.activeIncidents || 0}</div>
                            <div className="text-[10px] text-red-500/70">Active</div>
                        </div>
                    </div>
                </div>

                {/* Threat Types Bar */}
                <div className="bg-[rgba(2,6,23,0.3)] rounded-lg p-2">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                        Attack Distribution
                    </div>
                    <div className="flex gap-1 h-3 rounded-full overflow-hidden">
                        {data?.threatsByType.map((t, i) => {
                            const colors = ["bg-red-500", "bg-orange-500", "bg-amber-500", "bg-blue-500", "bg-slate-500"];
                            return (
                                <motion.div
                                    key={t.type}
                                    className={cn("h-full", colors[i])}
                                    initial={{ width: 0 }}
                                    animate={{ width: `${t.percentage}%` }}
                                    transition={{ duration: 0.5, delay: i * 0.1 }}
                                    title={`${t.type}: ${t.count}`}
                                />
                            );
                        })}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2">
                        {data?.threatsByType.slice(0, 4).map((t, i) => {
                            const colors = ["text-red-400", "text-orange-400", "text-amber-400", "text-blue-400"];
                            return (
                                <div key={t.type} className="flex items-center gap-1 text-[10px]">
                                    <div className={cn("w-1.5 h-1.5 rounded-full", colors[i].replace("text-", "bg-"))} />
                                    <span className={colors[i]}>{t.type}</span>
                                    <span className="text-slate-500">{t.count}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Top Countries */}
                <div className="grid grid-cols-4 gap-2">
                    {data?.topCountries.map((country, i) => (
                        <CountryStat key={country.code} country={country} index={i} />
                    ))}
                </div>

                {/* Recent Threats */}
                <div className="flex-1 min-h-0 space-y-1.5 overflow-hidden">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" />
                        Recent Threats
                    </div>
                    <AnimatePresence mode="popLayout">
                        {data?.recentThreats.slice(0, 4).map((threat, i) => (
                            <ThreatItem key={threat.id} threat={threat} index={i} />
                        ))}
                    </AnimatePresence>
                </div>
            </div>
        </BaseWidget>
    );
}

export default ThreatIntelligenceWidget;
