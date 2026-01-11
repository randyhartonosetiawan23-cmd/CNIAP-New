import React from "react";
import { GlassCard } from "./GlassCard";
import { cn } from "@/lib/utils";
import { ArrowUpRight, ArrowDownRight, Activity } from "lucide-react";

interface MetricCardProps {
    title: string;
    value: string | number;
    trend?: {
        value: number;
        isPositive: boolean;
        label?: string;
    };
    icon?: React.ReactNode;
    className?: string;
    sparkline?: React.ReactNode; // Optional slot for a mini chart
}

export const MetricCard: React.FC<MetricCardProps> = ({
    title,
    value,
    trend,
    icon,
    className,
    sparkline,
}) => {
    return (
        <GlassCard className={cn("p-6 flex flex-col justify-between h-full min-h-[140px]", className)}>
            <div className="flex justify-between items-start">
                <div className="space-y-1">
                    <p className="text-sm font-medium text-foreground-muted uppercase tracking-wider">
                        {title}
                    </p>
                    <div className="flex items-baseline gap-2">
                        <h3 className="text-3xl font-bold text-foreground tracking-tight">
                            {value}
                        </h3>
                    </div>
                </div>
                {icon && (
                    <div className="p-2 rounded-lg bg-surface-highlight/50 text-foreground-muted ring-1 ring-white/5">
                        {icon}
                    </div>
                )}
            </div>

            <div className="mt-4 flex items-end justify-between">
                {trend && (
                    <div className={cn(
                        "flex items-center text-xs font-medium px-2 py-1 rounded-full border",
                        trend.isPositive
                            ? "text-success bg-success/10 border-success/20"
                            : "text-danger bg-danger/10 border-danger/20"
                    )}>
                        {trend.isPositive ? <ArrowUpRight className="h-3 w-3 mr-1" /> : <ArrowDownRight className="h-3 w-3 mr-1" />}
                        <span>{Math.abs(trend.value)}%</span>
                        {trend.label && <span className="ml-1 opacity-70">vs last hour</span>}
                    </div>
                )}
                {sparkline && (
                    <div className="h-10 w-24 opacity-50 contrast-125 grayscale hover:grayscale-0 transition-all">
                        {sparkline}
                    </div>
                )}
            </div>

            {/* Background Decor */}
            <div className="absolute top-0 right-0 p-4 opacity-[0.03] pointer-events-none">
                <Activity size={120} />
            </div>
        </GlassCard>
    );
};
