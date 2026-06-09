import { cn } from "@/lib/utils";
import React from "react";

// =============================================================================
// PROGRESS RING - Circular progress indicator
// =============================================================================

export interface ProgressRingProps {
    value: number;
    max?: number;
    size?: number;
    strokeWidth?: number;
    color?: "primary" | "success" | "warning" | "danger" | "info";
    label?: string;
    sublabel?: string;
    showValue?: boolean;
    className?: string;
}

export function ProgressRing({
    value,
    max = 100,
    size = 120,
    strokeWidth = 8,
    color = 'primary',
    label,
    sublabel,
    showValue = true,
    className,
}: ProgressRingProps) {
    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;
    const percentage = Math.min((value / max) * 100, 100);
    const strokeDashoffset = circumference - (percentage / 100) * circumference;

    const colorClasses = {
        primary: "text-primary",
        success: "text-emerald-500",
        warning: "text-amber-500",
        danger: "text-destructive",
        info: "text-sky-500",
    };

    const strokeColorClass = colorClasses[color] || colorClasses.primary;

    return (
        <div className={cn("relative inline-flex flex-col items-center justify-center", className)}>
            <svg width={size} height={size} className="-rotate-90">
                {/* Background Ring */}
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={strokeWidth}
                    className="text-muted/20"
                />

                {/* Progress Ring */}
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className={cn("transition-all duration-500 ease-out drop-shadow-sm", strokeColorClass)}
                />
            </svg>

            {/* Center Content */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                {showValue && (
                    <span className="text-2xl font-bold text-foreground">
                        {percentage.toFixed(0)}%
                    </span>
                )}
                {label && (
                    <span className={cn("text-xs font-medium uppercase tracking-wider", strokeColorClass)}>
                        {label}
                    </span>
                )}
                {sublabel && (
                    <span className="text-xs text-muted-foreground">
                        {sublabel}
                    </span>
                )}
            </div>
        </div>
    );
}
