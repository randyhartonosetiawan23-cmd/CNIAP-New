// [2026-05-01] Antigravity
// CHANGE  : Professionalized MetricCard by removing 'AI Slop' (glows, blurs) and ensuring WCAG contrast
// REASON  : Meet Enterprise Grade standards and accessibility compliance
// IMPACT  : MetricCard UI consistency
// REF     : UI-UX-PROFESSIONALIZATION

import React from "react";
import { Card } from "./Card";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MetricCardProps {
    title: string;
    value: string | number;
    subValue?: string;
    trend?: {
        value: number;
        isPositive: boolean;
        label?: string;
    } | number;
    icon?: React.ReactNode;
    className?: string;
    sparkline?: React.ReactNode;
    sparklineData?: number[];
    variant?: "default" | "compact";
    color?: "primary" | "success" | "warning" | "danger" | "info" | "neutral" | "secondary";
    loading?: boolean;
    action?: React.ReactNode;
    onClick?: () => void;
    isPulsing?: boolean;
}

const HealthTimeline = ({ data, color }: { data: number[]; color: string }) => {
    if (data.length < 2) return null;
    return (
        <div className="flex gap-[0.5px] h-full items-end pb-1.5 px-2 relative group/timeline">
            {/* Subtle background track */}
            <div className="absolute inset-x-2 bottom-1.5 h-1/2 bg-zinc-800/20 rounded-sm -z-0" />
            
            {data.map((v, i) => (
                <div
                    key={i}
                    className="flex-1 rounded-[0.5px] transition-all duration-700 ease-out z-10"
                    style={{
                        height: `${Math.max(v * 100, 8)}%`,
                        backgroundColor: color,
                        opacity: Math.max(v * 0.9, 0.05),
                        boxShadow: v > 0.8 ? `0 0 4px ${color}20` : 'none',
                    }}
                />
            ))}
        </div>
    );
};

export const MetricCard: React.FC<MetricCardProps> = ({
    title,
    value,
    subValue,
    trend,
    icon,
    className,
    sparklineData,
    variant = "default",
    color = "primary",
    loading = false,
    action,
    onClick,
}) => {
    const trendObj = typeof trend === "number" ? {
        value: Math.abs(trend),
        isPositive: trend >= 0,
        label: "vs last period"
    } : trend;

    const colorStyles = {
        primary: "text-cyan-400 bg-cyan-400/10 border-cyan-400/20",
        success: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20",
        warning: "text-amber-400 bg-amber-400/10 border-amber-400/20",
        danger: "text-rose-400 bg-rose-400/10 border-rose-400/20",
        info: "text-blue-400 bg-blue-400/10 border-blue-400/20",
        neutral: "text-zinc-300 bg-zinc-800 border-zinc-700",
        secondary: "text-zinc-400 bg-zinc-800/50 border-zinc-700",
    };

    const hexColors = {
        primary: "hsl(var(--primary))",
        success: "hsl(var(--success))",
        warning: "hsl(var(--warning))",
        danger: "hsl(var(--destructive))",
        info: "hsl(var(--info))",
        neutral: "hsl(var(--muted-foreground))",
        secondary: "hsl(var(--secondary))",
    };

    if (loading) {
        return (
            <Card className={cn("p-6 flex flex-col gap-4 min-h-[140px] bg-zinc-900 border-zinc-800", className)}>
                <div className="flex justify-between">
                    <div className="h-4 w-24 bg-zinc-800 animate-pulse rounded-none" />
                    <div className="h-10 w-10 bg-zinc-800 animate-pulse rounded-none" />
                </div>
                <div className="h-8 w-32 bg-zinc-800 animate-pulse rounded-none" />
            </Card>
        );
    }

    if (variant === "compact") {
        return (
            <Card className={cn(
                "relative overflow-hidden transition-all group flex flex-col justify-between h-28 p-4 border-border bg-zinc-900",
                onClick && "cursor-pointer hover:bg-zinc-800 active:scale-[0.98]",
                className
            )} onClick={onClick}>
                <div className="flex items-center gap-3 z-10">
                    {icon && <div className={cn("p-1.5 rounded-none border", colorStyles[color])}>
                        {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-3.5 h-3.5" }) : icon}
                    </div>}
                    <span className="text-[10px] uppercase tracking-widest text-foreground-muted/90 font-bold">{title}</span>
                </div>

                <div className="flex flex-col gap-1.5 z-10 pt-1">
                    <div className="flex items-baseline gap-2">
                        <div className="text-2xl font-bold tracking-tight text-foreground font-mono tabular-nums">{value}</div>
                        {trendObj && (
                            <div className={cn(
                                "flex items-center gap-0.5 text-[10px] font-bold",
                                trendObj.isPositive ? "text-emerald-400" : "text-rose-400"
                            )}>
                                {trendObj.isPositive ? <ArrowUpRight className="h-2.5 w-2.5" /> : <ArrowDownRight className="h-2.5 w-2.5" />}
                                <span>{trendObj.value}%</span>
                            </div>
                        )}
                    </div>
                    {subValue && <div className="text-[10px] text-foreground-muted/90 font-bold uppercase tracking-wider mt-0.5">{subValue}</div>}
                </div>

                {sparklineData && (
                    <div className="absolute bottom-0 left-0 right-0 h-8 opacity-20 group-hover:opacity-40 transition-opacity pointer-events-none">
                        <HealthTimeline data={sparklineData} color={hexColors[color]} />
                    </div>
                )}
            </Card>
        );
    }

    return (
        <Card 
            onClick={onClick}
            className={cn(
                "p-5 flex flex-col justify-between h-full min-h-[140px] relative group overflow-hidden border-border bg-zinc-900", 
                onClick && "cursor-pointer hover:border-border-strong active:scale-[0.98] transition-all",
                className
            )}
        >
            <div className="flex justify-between items-start z-10">
                <div className="space-y-3.5">
                    <p className="text-[10px] font-bold text-foreground-muted/90 uppercase tracking-widest">
                        {title}
                    </p>
                    <div className="flex items-baseline gap-3">
                        <h3 className="text-[28px] font-bold text-foreground tracking-tight tabular-nums">
                            {value}
                        </h3>
                        {subValue && <span className="text-[10px] text-foreground-muted/90 font-bold uppercase tracking-widest pb-0.5">{subValue}</span>}
                    </div>
                </div>
                {icon && (
                    <div className={cn("p-1.5 rounded-none border mt-0.5", colorStyles[color])}>
                        {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-[18px] h-[18px]" }) : icon}
                    </div>
                )}
            </div>

            <div className="mt-4 flex items-end justify-between z-10">
                {trendObj ? (
                    <div className={cn(
                        "flex items-center text-[11px] font-bold px-2 py-0.5 rounded-none",
                        trendObj.isPositive ? "text-emerald-400 bg-emerald-400/10" : "text-rose-400 bg-rose-400/10"
                    )}>
                        {trendObj.isPositive ? <ArrowUpRight className="h-3 w-3 mr-1" /> : <ArrowDownRight className="h-3 w-3 mr-1" />}
                        <span>{trendObj.value}%</span>
                    </div>
                ) : <div />}

                {sparklineData && (
                    <div className="h-10 w-full opacity-60">
                        <HealthTimeline data={sparklineData} color={hexColors[color]} />
                    </div>
                )}
            </div>

            {action && (
                <div className="mt-4 pt-3 border-t border-border z-20">
                    {action}
                </div>
            )}
        </Card>
    );
};

