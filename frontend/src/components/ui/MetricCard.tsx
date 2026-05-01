import React from "react";
import { Card } from "./Card";
import { ArrowUpRight, ArrowDownRight, Activity } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

export interface MetricCardProps {
    title: string;
    value: string | number;
    subValue?: string;
    trend?: {
        value: number;
        isPositive: boolean;
        label?: string;
    } | number; // Support object or raw number
    icon?: React.ReactNode;
    className?: string;
    sparkline?: React.ReactNode; // Keep legacy support
    sparklineData?: number[]; // New standardized data support
    variant?: "default" | "compact" | "minimal";
    color?: "primary" | "success" | "warning" | "danger" | "info" | "neutral" | "secondary";
    loading?: boolean;
    action?: React.ReactNode; // New interactive footer support
    onClick?: () => void;
    isPulsing?: boolean;
}

// Internal Sparkline Component (Mini version of GrafanaWidgets Sparkline)
const MiniSparkline = ({ data, color }: { data: number[]; color: string }) => {
    if (data.length < 2) return null;
    const height = 40;
    const width = 100;
    const max = Math.max(...data);
    const min = Math.min(...data);
    const range = max - min || 1;

    const points = data.map((v, i) => {
        const x = (i / (data.length - 1)) * width;
        const y = height - ((v - min) / range) * height * 0.8 - height * 0.1;
        return `${x},${y}`;
    });

    return (
        <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
            <path
                d={`M${points.join(" L")}`}
                fill="none"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="opacity-80"
            />
            <path
                d={`M${points.join(" L")} L${width},${height} L0,${height} Z`}
                fill={color}
                className="opacity-20"
            />
        </svg>
    );
};

export const MetricCard: React.FC<MetricCardProps> = ({
    title,
    value,
    subValue,
    trend,
    icon,
    className,
    sparkline,
    sparklineData,
    variant = "default",
    color = "primary",
    loading = false,
    action,
    onClick,
    isPulsing = false,
}) => {
    // Resolve trend object
    const trendObj = typeof trend === "number" ? {
        value: Math.abs(trend),
        isPositive: trend >= 0,
        label: "vs last period"
    } : trend;

    // Color Styles
    const colorStyles = {
        primary: "text-primary bg-primary/[0.08]",
        success: "text-success bg-success/[0.08]",
        warning: "text-warning bg-warning/[0.08]",
        danger: "text-destructive bg-destructive/[0.08]",
        info: "text-info bg-info/[0.08]",
        neutral: "text-slate-400 bg-white/[0.03]",
        secondary: "text-secondary-foreground bg-secondary/[0.08]",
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
            <Card className={cn("p-6 flex flex-col gap-4 min-h-[140px]", className)}>
                <div className="flex justify-between">
                    <div className="h-4 w-24 bg-surface-highlight animate-pulse rounded" />
                    <div className="h-10 w-10 bg-surface-highlight animate-pulse rounded-lg" />
                </div>
                <div className="h-8 w-32 bg-surface-highlight animate-pulse rounded" />
            </Card>
        );
    }

    // Compact Variant (like MetricBox)
    if (variant === "compact") {
        return (
            <Card className={cn(
                "relative overflow-hidden transition-all duration-500 group flex flex-col justify-between h-28 p-4 border-white/[0.04] bg-white/[0.01]",
                onClick && "cursor-pointer hover:bg-white/[0.03]",
                className
            )} onClick={onClick}>
                {/* Header */}
                <div className="flex items-center gap-3 mb-3 z-10">
                    {icon && <div className={cn("p-2 rounded-xl transition-all duration-500 group-hover:scale-110", colorStyles[color])}>
                        {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-4 h-4" }) : icon}
                    </div>}
                    <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60 font-bold">{title}</span>
                </div>

                {/* Content Area */}
                <div className="flex flex-col gap-1 z-10">
                    <div className="flex items-baseline gap-2">
                        <div className="text-3xl font-extrabold tracking-tight text-foreground leading-none font-mono">{value}</div>
                        {trendObj && (
                            <div className={cn(
                                "flex items-center gap-0.5 text-[9px] font-black px-1.5 py-0.5 rounded-md transition-all duration-500",
                                trendObj.isPositive ? "text-emerald-400 bg-emerald-500/10" : "text-rose-400 bg-rose-500/10"
                            )}>
                                {trendObj.isPositive ? <ArrowUpRight className="h-2.5 w-2.5" /> : <ArrowDownRight className="h-2.5 w-2.5" />}
                                <span>{trendObj.value}%</span>
                            </div>
                        )}
                    </div>
                    {subValue && <div className="text-[9px] text-muted-foreground/30 font-bold uppercase tracking-[0.15em]">{subValue}</div>}
                </div>

                {/* Sparkline Overlay (Subtle) */}
                {(sparklineData || sparkline) && (
                    <div className="absolute bottom-0 left-0 right-0 h-10 opacity-30 group-hover:opacity-60 transition-opacity duration-700 pointer-events-none">
                        {sparklineData ? (
                            <MiniSparkline data={sparklineData} color={hexColors[color]} />
                        ) : sparkline}
                    </div>
                )}

                {/* Background Decor */}
                <div className={cn(
                    "absolute -top-12 -right-12 w-24 h-24 rounded-full opacity-[0.02] group-hover:opacity-[0.05] blur-3xl transition-opacity duration-700",
                    color === 'primary' ? 'bg-cyan-500' : 
                    color === 'success' ? 'bg-emerald-500' :
                    color === 'warning' ? 'bg-amber-500' :
                    color === 'danger' ? 'bg-rose-500' :
                    color === 'info' ? 'bg-blue-500' : 
                    color === 'secondary' ? 'bg-indigo-500' : 'bg-slate-500'
                )} />
                
                {/* Pulse Glow */}
                <AnimatePresence>
                    {isPulsing && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: [0, 0.4, 0], scale: [0.9, 1.1, 1.2] }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 1.5, repeat: Infinity }}
                            className={cn(
                                "absolute inset-0 z-0 pointer-events-none rounded-2xl",
                                color === 'primary' ? 'bg-primary/10 shadow-[0_0_30px_rgba(34,211,238,0.2)]' : 
                                color === 'success' ? 'bg-success/10 shadow-[0_0_30px_rgba(16,185,129,0.2)]' :
                                color === 'danger' ? 'bg-destructive/10 shadow-[0_0_30_rgba(244,63,94,0.2)]' : 'bg-white/5'
                            )}
                        />
                    )}
                </AnimatePresence>
            </Card>
        );
    }

    return (
        <Card 
            onClick={onClick}
            className={cn(
                "p-4 md:p-6 flex flex-col justify-between h-full min-h-[140px] md:min-h-[150px] relative group overflow-hidden transition-all duration-500", 
                onClick && "cursor-pointer hover:scale-[1.02] hover:shadow-2xl hover:shadow-[rgba(255,255,255,0.02)] active:scale-95 hover:border-[rgba(255,255,255,0.1)]",
                className
            )}
        >
            <div className="flex justify-between items-start z-10">
                <div className="space-y-1">
                    <p className="text-[9px] md:text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">
                        {title}
                    </p>
                    <div className="flex items-baseline gap-2">
                        <h3 className="text-2xl md:text-3xl lg:text-4xl font-extrabold text-foreground tracking-tight">
                            {value}
                        </h3>
                        {subValue && <span className="text-[10px] md:text-xs text-muted-foreground uppercase tracking-[0.2em]">{subValue}</span>}
                    </div>
                </div>
                {icon && (
                    <div className={cn("p-2.5 rounded-xl transition-colors", colorStyles[color])}>
                        {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-5 h-5" }) : icon}
                    </div>
                )}
            </div>

            <div className="mt-4 flex items-end justify-between z-10">
                {trendObj ? (
                    <div className={cn(
                        "flex items-center text-xs font-semibold px-2.5 py-1 rounded-full",
                        trendObj.isPositive
                            ? "text-emerald-400 bg-emerald-500/[0.08]"
                            : "text-rose-400 bg-rose-500/[0.08]"
                    )}>
                        {trendObj.isPositive ? <ArrowUpRight className="h-3.5 w-3.5 mr-1" /> : <ArrowDownRight className="h-3.5 w-3.5 mr-1" />}
                        <span>{trendObj.value}%</span>
                        {trendObj.label && <span className="ml-1.5 opacity-60 font-medium border-l border-current pl-1.5">{trendObj.label}</span>}
                    </div>
                ) : (
                    <div />
                )}

                {/* Sparkline Handling */}
                {sparklineData && (
                    <div className="h-10 w-24">
                        <MiniSparkline data={sparklineData} color={hexColors[color]} />
                    </div>
                )}
                {sparkline && !sparklineData && (
                    <div className="h-10 w-24 opacity-60 contrast-125 grayscale group-hover:grayscale-0 transition-all duration-500">
                        {sparkline}
                    </div>
                )}

            </div>

            {/* Action Footer (Smart KPI) */}
            {action && (
                <div className="mt-4 pt-3 border-t border-[rgba(255,255,255,0.05)] z-20">
                    {action}
                </div>
            )}

            {/* Background Decor */}
            <div className="absolute top-0 right-0 p-4 opacity-2 group-hover:opacity-5 transition-opacity duration-500 pointer-events-none">
                <Activity size={140} />
            </div>

            {/* Click Hint */}
            {onClick && (
                <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-500">
                    <div className="p-1.5 rounded-full bg-foreground/5 text-foreground/40">
                        <ArrowUpRight size={14} />
                    </div>
                </div>
            )}

            {/* Pulse Glow */}
            <AnimatePresence>
                {isPulsing && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: [0, 0.2, 0] }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 1, repeat: Infinity }}
                        className={cn(
                            "absolute inset-0 z-0 pointer-events-none rounded-2xl ring-2 ring-inset",
                            color === 'primary' ? 'ring-primary/40' : 
                            color === 'success' ? 'ring-success/40' :
                            color === 'danger' ? 'ring-destructive/40' : 'ring-white/40'
                        )}
                    />
                )}
            </AnimatePresence>
        </Card>
    );
};
