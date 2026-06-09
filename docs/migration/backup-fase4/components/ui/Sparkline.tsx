import { cn } from "@/lib/utils";
import React, { useMemo } from "react";

// =============================================================================
// SPARKLINE CHART - Mini inline trend visualization
// =============================================================================

export interface SparklineProps {
    data: number[];
    height?: number;
    width?: number;
    fillOpacity?: number;
    showDots?: boolean;
    animate?: boolean;
    color?: string;
    className?: string;
}

export function Sparkline({
    data,
    height = 40,
    width = 120,
    fillOpacity = 0.15,
    showDots = false,
    animate = true,
    color = "currentColor",
    className,
}: SparklineProps) {
    const path = useMemo(() => {
        if (data.length < 2) return '';
        const max = Math.max(...data);
        const min = Math.min(...data);
        const range = max - min || 1;

        const points = data.map((v, i) => {
            const x = (i / (data.length - 1)) * width;
            const y = height - ((v - min) / range) * height * 0.9 - height * 0.05;
            return `${x},${y}`;
        });

        return `M${points.join(' L')}`;
    }, [data, height, width]);

    const fillPath = useMemo(() => {
        if (data.length < 2) return '';
        return `${path} L${width},${height} L0,${height} Z`;
    }, [path, width, height, data.length]);

    // Internal trend calculation for default coloring
    const isPositive = data.length >= 2 ? data[data.length - 1] >= data[0] : true;
    const defaultStroke = isPositive ? "text-emerald-500" : "text-rose-500";

    return (
        <svg
            width={width}
            height={height}
            className={cn("overflow-visible", animate && "animate-fade-in", className)}
        >
            <defs>
                <linearGradient id={`spark-grad-${width}-${height}-${color}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="currentColor" stopOpacity={fillOpacity} />
                    <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
                </linearGradient>
            </defs>

            <path
                d={fillPath}
                fill={`url(#spark-grad-${width}-${height}-${color})`}
                className={color === "currentColor" ? defaultStroke : ""}
                style={color !== "currentColor" ? { color } : undefined}
            />

            <path
                d={path}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                className={cn("drop-shadow-sm", color === "currentColor" ? defaultStroke : "")}
                style={color !== "currentColor" ? { color } : undefined}
            />

            {showDots && data.length > 0 && (
                <circle
                    cx={width}
                    cy={height - ((data[data.length - 1] - Math.min(...data)) / (Math.max(...data) - Math.min(...data) || 1)) * height * 0.9 - height * 0.05}
                    r={3}
                    fill="currentColor"
                    className={cn("drop-shadow-sm", color === "currentColor" ? defaultStroke : "")}
                    style={color !== "currentColor" ? { color } : undefined}
                />
            )}
        </svg>
    );
}
