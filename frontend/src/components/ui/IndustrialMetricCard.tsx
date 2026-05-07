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
        danger: "border-rose-600/50 text-rose-500/80",
        info: "border-blue-600/50 text-blue-500/80",
        neutral: "border-zinc-800 text-zinc-600",
    };

    const iconHoverMap = {
        success: "group-hover:text-zinc-300 group-hover:border-zinc-700",
        warning: "group-hover:text-amber-400 group-hover:border-amber-500/70",
        danger: "group-hover:text-rose-400 group-hover:border-rose-500/70",
        info: "group-hover:text-blue-400 group-hover:border-blue-500/70",
        neutral: "group-hover:text-zinc-300 group-hover:border-zinc-700",
    };

    return (
        <div className={cn(
            "bg-surface-1 px-7 py-7 flex flex-col justify-between group hover:bg-surface-highlight/10 transition-all duration-300 relative overflow-hidden border border-border/10 min-h-[160px]",
            className
        )}>
            {/* Header: title top-left */}
            <div className="flex items-start justify-between">
                <span className="text-[12px] font-semibold text-zinc-400 group-hover:text-zinc-100 transition-colors">
                    {title}
                </span>
                <div className={cn(
                    "p-1.5 opacity-20 group-hover:opacity-100 transition-all duration-500",
                    iconColorMap[color]
                )}>
                    {React.isValidElement(icon)
                        ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-4 h-4 stroke-[1.5px]" })
                        : icon}
                </div>
            </div>

            {/* Body: value + subValue bottom-left */}
            <div className="flex flex-col gap-1 mt-auto">
                <span className="text-[2.4rem] font-bold tracking-tighter tabular-nums text-zinc-100 leading-none">
                    {loading ? '—' : value}
                </span>
                {subValue && (
                    <span className="text-[10px] text-zinc-500 font-medium tracking-wide">
                        {subValue}
                    </span>
                )}
            </div>
        </div>
    );
}
