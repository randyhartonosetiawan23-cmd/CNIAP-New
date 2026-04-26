/**
 * Quick Stats Bar Widget - CNIAP v2
 * 
 * Compact horizontal stats bar for key metrics display
 * with micro-sparklines and trend indicators.
 */

"use client";

import React from "react";
import { motion } from "framer-motion";
import {
    Users,
    Network,
    Shield,
    Server,
    Zap,
    ArrowUp,
    ArrowDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useWidgetData } from "@/hooks/useWidgetData";
import { apiFetch } from "@/lib/api-client";
import { BaseWidget } from "@/components/widgets/base/BaseWidget";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";
import type { BaseWidgetProps } from "@/types/widget-base";

interface QuickStat {
    id: string;
    label: string;
    value: string | number;
    trend: number;
    icon: "users" | "network" | "shield" | "server" | "zap";
    color: "primary" | "success" | "warning" | "danger" | "info";
    sparkline?: number[];
}

interface QuickStatsResponse {
    stats: QuickStat[];
    last_updated: string;
}

const iconMap = {
    users: Users,
    network: Network,
    shield: Shield,
    server: Server,
    zap: Zap,
} as const;

const colorMap = {
    primary: {
        text: "text-primary",
        bg: "bg-[rgba(6,182,212,0.1)]",
        border: "border-[rgba(6,182,212,0.2)]",
        glow: "shadow-[rgba(6,182,212,0.2)]",
    },
    success: {
        text: "text-success",
        bg: "bg-success/10",
        border: "border-success/20",
        glow: "shadow-success/20",
    },
    warning: {
        text: "text-warning",
        bg: "bg-warning/10",
        border: "border-warning/20",
        glow: "shadow-warning/20",
    },
    danger: {
        text: "text-destructive",
        bg: "bg-destructive/10",
        border: "border-destructive/20",
        glow: "shadow-destructive/20",
    },
    info: {
        text: "text-info",
        bg: "bg-info/10",
        border: "border-info/20",
        glow: "shadow-info/20",
    },
} as const;

// Mini Sparkline Component
function MiniSparkline({ data, color }: { data: number[]; color: string }) {
    if (!data || data.length < 2) return null;

    const height = 20;
    const width = 50;
    const max = Math.max(...data);
    const min = Math.min(...data);
    const range = max - min || 1;

    const points = data.map((v, i) => {
        const x = (i / (data.length - 1)) * width;
        const y = height - ((v - min) / range) * (height - 4) - 2;
        return `${x},${y}`;
    });

    return (
        <svg width={width} height={height} className="overflow-visible">
            <path
                d={`M${points.join(" L")}`}
                fill="none"
                stroke={color}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="opacity-[0.7]"
            />
        </svg>
    );
}

// Single Stat Item
function StatItem({ stat }: { stat: QuickStat }) {
    const Icon = iconMap[stat.icon];
    const colors = colorMap[stat.color];
    const isPositive = stat.trend > 0;
    const isNeutral = stat.trend === 0;

    return (
        <div
            className={cn(
                "flex items-center gap-4 px-4 py-3 rounded-xl border border-[rgba(255,255,255,0.05)] bg-[rgba(255,255,255,0.05)] transition-all duration-300",
                "hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.1)] group relative overflow-hidden"
            )}
        >
            {/* Ambient Glow */}
            <div
                className={cn(
                    "absolute -right-4 -bottom-4 w-20 h-20 rounded-full blur-2xl opacity-0 group-hover:opacity-[0.2] transition-opacity pointer-events-none",
                    colors.bg
                )}
            />

            {/* Icon */}
            <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-[rgba(255,255,255,0.05)] transition-colors", colors.bg, colors.text)}>
                <Icon className="w-5 h-5" />
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-0.5 truncate">{stat.label}</div>
                <div className="flex items-center justify-between">
                    <span className={cn("text-2xl font-black tracking-tighter tabular-nums", colors.text)}>{stat.value}</span>

                    {stat.sparkline && stat.sparkline.length > 0 && (
                        <div className="opacity-[0.5] group-hover:opacity-100 transition-opacity">
                            <MiniSparkline data={stat.sparkline} color="currentColor" />
                        </div>
                    )}
                </div>
            </div>

            {/* Trend */}
            {!isNeutral && (
                <div
                    className={cn(
                        "flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.05)] shrink-0",
                        isPositive ? "text-emerald-400" : "text-rose-400"
                    )}
                >
                    {isPositive ? <ArrowUp className="w-2.5 h-2.5" /> : <ArrowDown className="w-2.5 h-2.5" />}
                    <span>{Math.abs(stat.trend)}%</span>
                </div>
            )}
        </div>
    );
}

export function QuickStatsWidget(props: BaseWidgetProps) {
    const { data, state, refresh } = useWidgetData<QuickStatsResponse>({
        fetchFn: () => apiFetch<QuickStatsResponse>("/dashboard/data/quick-stats"),
        refreshInterval: props.config?.refreshInterval || 30,
        queryKey: ["quick-stats", props.id],
    });

    // Default stats when no data
    const defaultStats: QuickStat[] = [
        { id: "users", label: "Active Users", value: "-", trend: 0, icon: "users", color: "primary" },
        { id: "bandwidth", label: "Bandwidth", value: "-", trend: 0, icon: "network", color: "info" },
        { id: "threats", label: "Threats", value: "-", trend: 0, icon: "shield", color: "danger" },
        { id: "uptime", label: "Uptime", value: "-", trend: 0, icon: "server", color: "success" },
    ];

    const stats = data?.stats || defaultStats;
    const isPlaceholder = !data?.stats || data.stats.length === 0;

    return (
        <BaseWidget
            {...props}
            title={props.config?.title || "Quick Stats"}
            state={state}
            onRefresh={refresh}
            showHeader={props.config?.showHeader ?? false}
            contentClassName="p-4"
        >
            {isPlaceholder ? (
                <WidgetStates.Empty
                    title="No quick stats"
                    message="Summary metrics are not available for this scope."
                    help="Check data source connectivity and time range."
                    tips={["Verify API service is healthy.", "Expand the time range."]}
                />
            ) : (
                <motion.div
                    className="grid grid-cols-2 lg:grid-cols-4 gap-3"
                    initial="hidden"
                    animate="visible"
                    variants={{
                        hidden: {},
                        visible: { transition: { staggerChildren: 0.07 } },
                    }}
                >
                    {stats.map((stat) => (
                        <motion.div
                            key={stat.id}
                            variants={{
                                hidden: { opacity: 0, y: 12, scale: 0.97 },
                                visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } },
                            }}
                        >
                            <StatItem stat={stat} />
                        </motion.div>
                    ))}
                </motion.div>
            )}
        </BaseWidget>
    );
}

export default QuickStatsWidget;
