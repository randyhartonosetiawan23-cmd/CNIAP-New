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
    variant?: "default" | "compact" | "industrial";
    color?: "primary" | "success" | "warning" | "danger" | "info" | "neutral" | "secondary";
    loading?: boolean;
    action?: React.ReactNode;
    onClick?: () => void;
}

const HealthTimeline = ({ data, color }: { data: number[]; color: string }) => {
    if (data.length < 2) return null;
    return (
        <div className="flex gap-[0.5px] h-full items-end pb-1 px-1 relative group/timeline">
            {/* Subtle background track */}
            <div className="absolute inset-x-1 bottom-1 h-1/2 bg-zinc-800/20 rounded-none -z-0" />
            
            {data.map((v, i) => (
                <div
                    key={i}
                    className="flex-1 rounded-none transition-all duration-700 ease-out z-10"
                    style={{
                        height: `${Math.max(v * 100, 4)}%`,
                        backgroundColor: color,
                        opacity: Math.max(v * 0.9, 0.1),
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
        primary: "text-zinc-100",
        success: "text-emerald-500",
        warning: "text-amber-500",
        danger: "text-rose-500",
        info: "text-blue-500",
        neutral: "text-zinc-500",
        secondary: "text-zinc-600",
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
            <Card className={cn("p-6 flex flex-col gap-4 min-h-[140px] bg-zinc-950 border-zinc-800", className)}>
                <div className="flex justify-between">
                    <div className="h-4 w-24 bg-zinc-900 animate-pulse rounded-none" />
                    <div className="h-10 w-10 bg-zinc-900 animate-pulse rounded-none" />
                </div>
                <div className="h-8 w-32 bg-zinc-900 animate-pulse rounded-none" />
            </Card>
        );
    }

    // [2026-05-09] UNI-SPLUNK WIDGET VARIANT
    if (variant === "industrial") {
        return (
            <Card 
                onClick={onClick}
                className={cn(
                    "bg-surface-1 border border-border/40 p-5 group transition-all relative overflow-hidden shadow-xl",
                    onClick ? "cursor-pointer hover:border-primary/40 active:scale-[0.98]" : "cursor-default",
                    className
                )}
            >
                <div className="absolute inset-0 bg-gradient-to-br from-white/[0.01] to-transparent pointer-events-none" />
                
                {/* UniFi-style Status Ring Overlay */}
                <div className="absolute -right-4 -top-4 opacity-[0.05] group-hover:opacity-[0.12] transition-all duration-700 pointer-events-none">
                    <div className={cn(
                        "w-24 h-24 rounded-full border-[12px] transition-all duration-500",
                        color === 'success' ? "border-success/40" :
                        color === 'warning' ? "border-warning/40" :
                        color === 'danger' ? "border-destructive/40" :
                        "border-primary/40"
                    )} />
                </div>

                <div className="flex flex-col h-full justify-between relative z-10">
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className={cn(
                                    "w-1.5 h-1.5 rounded-none shadow-[0_0_8px]",
                                    color === 'success' ? "bg-success shadow-success/40" :
                                    color === 'warning' ? "bg-warning shadow-warning/40" :
                                    color === 'danger' ? "bg-destructive shadow-destructive/40" :
                                    "bg-primary shadow-primary/40"
                                )} />
                                <div className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] group-hover:text-foreground-secondary transition-colors">
                                    {title}
                                </div>
                            </div>
                            {icon && (
                                <div className="text-zinc-700 group-hover:text-zinc-500 transition-colors">
                                    {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ size?: number; strokeWidth?: number }>, { size: 14, strokeWidth: 2.5 }) : icon}
                                </div>
                            )}
                        </div>
                        
                        <div className="flex flex-col gap-1">
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black text-zinc-100 tabular-nums leading-none tracking-tight font-mono group-hover:text-white transition-colors">
                                    {value}
                                </span>
                                {subValue && (
                                    <span className="text-[9px] font-black text-zinc-600 uppercase tracking-widest">
                                        {subValue}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="mt-6 flex flex-col gap-3">
                        {sparklineData && (
                            <div className="h-6 w-full opacity-20 group-hover:opacity-60 transition-all duration-500 border-b border-border/20">
                                <HealthTimeline data={sparklineData} color={hexColors[color]} />
                            </div>
                        )}
                        
                        {trendObj && (
                            <div className={cn(
                                "text-[9px] font-black tracking-widest uppercase flex items-center gap-1.5 transition-colors",
                                trendObj.isPositive ? "text-success/60 group-hover:text-success" : "text-destructive/60 group-hover:text-destructive"
                            )}>
                                {trendObj.isPositive ? <ArrowUpRight size={11} strokeWidth={3} /> : <ArrowDownRight size={11} strokeWidth={3} />}
                                {trendObj.value}% {trendObj.label || 'PERFORMANCE'}
                            </div>
                        )}
                    </div>
                </div>
            </Card>
        );
    }

    if (variant === "compact") {
        return (
            <Card className={cn(
                "relative overflow-hidden transition-all group flex flex-col justify-between h-28 p-4 border-zinc-800/50 bg-zinc-950 shadow-sm hover:shadow-md",
                onClick && "cursor-pointer hover:bg-zinc-900/50 active:scale-[0.98]",
                className
            )} onClick={onClick}>
                <div className="absolute inset-0 bg-gradient-to-b from-white/[0.02] to-transparent pointer-events-none" />
                <div className="flex items-center gap-3 z-10">
                    {icon && <div className={cn("opacity-80 transition-transform group-hover:scale-110 duration-500", colorStyles[color])}>
                        {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-4 h-4" }) : icon}
                    </div>}
                    <span className="text-[10px] tracking-tight text-zinc-500 font-bold group-hover:text-zinc-400 transition-colors">{title}</span>
                </div>

                <div className="flex flex-col gap-1.5 z-10 pt-1">
                    <div className="flex items-baseline gap-2">
                        <div className="text-2xl font-black tracking-tight text-foreground font-mono tabular-nums">{value}</div>
                        {trendObj && (
                            <div className={cn(
                                "flex items-center gap-0.5 text-[10px] font-bold",
                                trendObj.isPositive ? "text-emerald-500" : "text-rose-500"
                            )}>
                                {trendObj.isPositive ? <ArrowUpRight className="h-2.5 w-2.5" /> : <ArrowDownRight className="h-2.5 w-2.5" />}
                                <span>{trendObj.value}%</span>
                            </div>
                        )}
                    </div>
                    {subValue && <div className="text-[10px] text-zinc-500 font-bold tracking-tight mt-0.5">{subValue}</div>}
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
                "p-5 flex flex-col justify-between h-full min-h-[140px] relative group overflow-hidden border-zinc-800/60 bg-zinc-950 shadow-lg", 
                onClick && "cursor-pointer hover:border-zinc-700/80 hover:bg-zinc-900/20 active:scale-[0.98] transition-all",
                className
            )}
        >
            <div className="absolute inset-0 bg-gradient-to-br from-white/[0.03] via-transparent to-transparent pointer-events-none" />
            <div className="flex justify-between items-start gap-4 z-10">
                <div className="flex flex-col gap-2 min-w-0">
                    <p className="text-[10px] font-bold text-zinc-500 tracking-tight whitespace-nowrap">
                        {title}
                    </p>
                    <div className="flex items-baseline gap-2 flex-wrap">
                        <h3 className="text-[30px] font-black text-zinc-100 font-mono tracking-tighter tabular-nums leading-none whitespace-nowrap">
                            {value}
                        </h3>
                        {subValue && <span className="text-[10px] text-zinc-600 font-bold tracking-tight whitespace-nowrap">{subValue}</span>}
                    </div>
                </div>
                {icon && (
                    <div className={cn("opacity-90", colorStyles[color])}>
                        {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-5 h-5" }) : icon}
                    </div>
                )}
            </div>

            {(trendObj || sparklineData) && (
                <div className="mt-4 flex items-end justify-between z-10">
                    {trendObj ? (
                        <div className={cn(
                            "flex items-center text-[11px] font-bold px-2 py-0.5 rounded-none",
                            trendObj.isPositive ? "text-emerald-500 bg-emerald-500/10" : "text-rose-500 bg-rose-500/10"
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
            )}

            {action && (
                <div className="mt-4 pt-3 border-t border-zinc-800 z-20">
                    {action}
                </div>
            )}
        </Card>
    );
};


