import { cn } from "@/lib/utils";
import React from "react";

// =============================================================================
// STATUS INDICATOR - Live status with pulse animation
// =============================================================================

export interface StatusIndicatorProps {
    status: 'online' | 'offline' | 'warning' | 'unknown';
    label?: string;
    size?: 'sm' | 'md' | 'lg';
    showPulse?: boolean;
    className?: string;
}

export function StatusIndicator({
    status,
    label,
    size = 'md',
    showPulse = true,
    className,
}: StatusIndicatorProps) {
    const statusClasses = {
        online: "bg-emerald-500",
        offline: "bg-destructive",
        warning: "bg-amber-500",
        unknown: "bg-muted-foreground",
    };

    const textClasses = {
        online: "text-emerald-500",
        offline: "text-destructive",
        warning: "text-amber-500",
        unknown: "text-muted-foreground",
    };

    const dotSizes = { sm: 'w-2 h-2', md: 'w-2.5 h-2.5', lg: 'w-3 h-3' };
    const textSizes = { sm: 'text-[10px]', md: 'text-xs', lg: 'text-sm' };

    const colorClass = statusClasses[status] || statusClasses.unknown;
    const textColorClass = textClasses[status] || textClasses.unknown;

    return (
        <div className={cn("flex items-center gap-2", className)}>
            <div className="relative flex items-center justify-center">
                <div
                    className={cn(dotSizes[size], "rounded-full shadow-sm z-10", colorClass)}
                />
                {showPulse && status === 'online' && (
                    <div
                        className={cn("absolute inset-0 rounded-full animate-ping opacity-[0.75]", dotSizes[size], colorClass)}
                    />
                )}
            </div>
            {label && (
                <span className={cn(textSizes[size], "font-medium uppercase tracking-wider", textColorClass)}>
                    {label}
                </span>
            )}
        </div>
    );
}
