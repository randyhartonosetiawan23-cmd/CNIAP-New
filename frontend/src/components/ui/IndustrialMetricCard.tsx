// [2026-05-05] Antigravity
// CHANGE  : Polished card layout — icon now anchors bottom-right; value/sub-value are primary read targets
// REASON  : With status pill removed, layout needed structural rebalancing for NOC density and readability
// IMPACT  : All telemetry dashboards (NAS, Users, etc.)
// REF     : UI-UX-CONSOLIDATION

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
    statusLabel?: string; // retained for API compatibility, not rendered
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

    // Status expressed through icon border/text color only.
    // Nominal = muted zinc. Warning = amber. Danger = rose.
    const iconColorMap = {
        success: "border-zinc-800 text-zinc-600",
        warning: "border-amber-600/50 text-amber-600/80",
        danger:  "border-rose-600/50 text-rose-500/80",
        info:    "border-blue-600/50 text-blue-500/80",
        neutral: "border-zinc-800 text-zinc-600",
    };

    const iconHoverMap = {
        success: "group-hover:text-zinc-300 group-hover:border-zinc-700",
        warning: "group-hover:text-amber-400 group-hover:border-amber-500/70",
        danger:  "group-hover:text-rose-400 group-hover:border-rose-500/70",
        info:    "group-hover:text-blue-400 group-hover:border-blue-500/70",
        neutral: "group-hover:text-zinc-300 group-hover:border-zinc-700",
    };

    return (
        <div className={cn(
            "bg-zinc-900 px-5 py-5 flex flex-col justify-between group hover:bg-zinc-800/80 transition-all duration-300 relative overflow-hidden border border-zinc-800 min-h-[148px]",
            className
        )}>
            {/* Header: title top-left */}
            <span className="text-[9px] font-bold uppercase tracking-[0.22em] text-zinc-300 group-hover:text-zinc-100 transition-colors">
                {title}
            </span>

            {/* Body: value + subValue bottom-left, icon bottom-right */}
            <div className="flex items-end justify-between mt-auto pt-4">
                <div className="flex flex-col gap-0.5">
                    <span className="text-[2.1rem] font-black tracking-tighter tabular-nums text-zinc-100 leading-none">
                        {loading ? '—' : value}
                    </span>
                    {subValue && (
                        <span className="text-[9px] text-zinc-200 font-bold uppercase tracking-[0.14em]">
                            {subValue}
                        </span>
                    )}
                </div>

                {/* Icon box — color encodes status */}
                <div className={cn(
                    "p-2 bg-zinc-950 border transition-all flex items-center justify-center shrink-0",
                    iconColorMap[color],
                    iconHoverMap[color]
                )}>
                    {React.isValidElement(icon)
                        ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-4 h-4 stroke-[1.5px]" })
                        : icon}
                </div>
            </div>

            {/* Scanline — very subtle, avoids AI Slop feel */}
            <div className="absolute inset-0 pointer-events-none opacity-[0.02] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.03),rgba(0,255,0,0.01),rgba(0,0,255,0.03))] bg-[length:100%_2px,3px_100%]" />
        </div>
    );
}
