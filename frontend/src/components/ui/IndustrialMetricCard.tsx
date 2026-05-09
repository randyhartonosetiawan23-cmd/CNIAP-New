// [2026-05-07] Antigravity
// CHANGE  : Redesigned Metric Card for premium NOC fidelity; added status-aware accent bar and refined typography
// REASON  : Standard industrial cards felt too 'flat'; new design provides instant visual context with glow effects
// IMPACT  : Global telemetry (NAS, RADIUS, Hotspot)
// REF     : NOC-PREMIUM-UI

import React from "react";
import { cn } from "@/lib/utils";

interface IndustrialMetricCardProps {
    title: string;
    value: string | number;
    subValue?: string;
    icon: React.ReactNode;
    color?: "success" | "warning" | "danger" | "info" | "neutral";
    loading?: boolean;
    className?: string;
}

export function IndustrialMetricCard({
    title,
    value,
    subValue,
    icon,
    color = "neutral",
    loading = false,
    className,
}: IndustrialMetricCardProps) {

    const colorConfig = {
        success: {
            border: "border-emerald-500/20",
            accent: "bg-emerald-500",
            text: "text-emerald-500",
            glow: "group-hover:shadow-[0_0_20px_-5px_rgba(16,185,129,0.15)]",
            bg: "hover:bg-emerald-500/[0.02]"
        },
        warning: {
            border: "border-amber-500/20",
            accent: "bg-amber-500",
            text: "text-amber-500",
            glow: "group-hover:shadow-[0_0_20px_-5px_rgba(245,158,11,0.15)]",
            bg: "hover:bg-amber-500/[0.02]"
        },
        danger: {
            border: "border-rose-500/20",
            accent: "bg-rose-500",
            text: "text-rose-500",
            glow: "group-hover:shadow-[0_0_20px_-5px_rgba(244,63,94,0.15)]",
            bg: "hover:bg-rose-500/[0.02]"
        },
        info: {
            border: "border-blue-500/20",
            accent: "bg-blue-500",
            text: "text-blue-500",
            glow: "group-hover:shadow-[0_0_20px_-5px_rgba(59,130,246,0.15)]",
            bg: "hover:bg-blue-500/[0.02]"
        },
        neutral: {
            border: "border-border",
            accent: "bg-surface-highlight",
            text: "text-foreground-muted",
            glow: "group-hover:shadow-none",
            bg: "hover:bg-surface-highlight/20"
        },
    };

    const config = colorConfig[color];

    return (
        <div className={cn(
            "relative bg-surface-0 border border-border px-6 py-6 flex flex-col justify-between group transition-all duration-500 overflow-hidden min-h-[150px]",
            config.bg,
            config.glow,
            className
        )}>
            {/* Status Accent Bar */}
            <div className={cn(
                "absolute left-0 top-0 bottom-0 w-[3px] transition-all duration-500 opacity-40 group-hover:opacity-100",
                config.accent
            )} />

            {/* Background Decorative Icon */}
            <div className="absolute -right-2 -bottom-2 opacity-[0.03] group-hover:opacity-[0.08] transition-opacity duration-700 scale-[2.5] pointer-events-none text-foreground">
                {icon}
            </div>

            <div className="flex flex-col gap-1 z-10">
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2.5">
                        <div className={cn(
                            "w-1.5 h-1.5 rounded-none animate-pulse shadow-[0_0_8px]",
                            color === 'success' ? "bg-success shadow-success/40" :
                            color === 'warning' ? "bg-warning shadow-warning/40" :
                            color === 'danger' ? "bg-destructive shadow-destructive/40" :
                            color === 'info' ? "bg-info shadow-info/40" :
                            "bg-surface-highlight shadow-transparent animate-none"
                        )} />
                        <span className="text-[11px] font-bold tracking-tight text-foreground-muted group-hover:text-foreground-secondary transition-colors">
                            {title}
                        </span>
                    </div>
                    <div className={cn(
                        "p-1.5 border transition-all duration-500 rounded-none",
                        config.border,
                        config.text,
                        "opacity-30 group-hover:opacity-100"
                    )}>
                        {React.isValidElement(icon)
                            ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-3.5 h-3.5 stroke-[2px]" })
                            : icon}
                    </div>
                </div>
 
                <div className="flex flex-col gap-0.5 mt-2">
                    <span className="text-3xl font-bold tracking-tight tabular-nums text-foreground group-hover:text-white transition-colors font-mono">
                        {loading ? '—' : value}
                    </span>
                    {subValue && (
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] text-foreground-muted font-bold tracking-tight group-hover:text-foreground-secondary transition-colors uppercase opacity-60">
                                {subValue}
                            </span>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
