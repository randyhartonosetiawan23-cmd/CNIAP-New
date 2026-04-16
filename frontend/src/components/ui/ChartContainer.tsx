"use client";

/**
 * ChartContainer - Universal Chart Wrapper Component
 * 
 * Solves ResponsiveContainer rendering issues by ensuring:
 * 1. Explicit minimum height for chart containers
 * 2. Proper flexbox/grid sizing
 * 3. Consistent responsive behavior
 * 
 * Usage:
 * ```tsx
 * <ChartContainer height={200}>
 *   <ResponsiveContainer width="100%" height="100%">
 *     <AreaChart>...</AreaChart>
 *   </ResponsiveContainer>
 * </ChartContainer>
 * ```
 */

import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

interface ChartContainerProps {
    children: ReactNode;
    /** Minimum height in pixels (default: 200) */
    height?: number;
    /** Additional CSS classes */
    className?: string;
    /** Enable aspect ratio instead of fixed height */
    aspect?: number;
}

export function ChartContainer({
    children,
    height = 200,
    className,
    aspect
}: ChartContainerProps) {
    const style = aspect
        ? { aspectRatio: aspect }
        : { minHeight: `${height}px` };

    return (
        <div
            className={cn(
                "w-full h-full",
                "relative", // For absolute positioned children
                className
            )}
            style={style}
        >
            {children}
        </div>
    );
}

/**
 * ChartSkeleton - Loading placeholder for charts
 */
export function ChartSkeleton({ height = 200 }: { height?: number }) {
    return (
        <div
            className="w-full animate-pulse bg-muted/40 rounded-xl border border-border/50"
            style={{ minHeight: `${height}px` }}
        >
            <div className="h-full flex flex-col justify-between p-4">
                <div className="space-y-2">
                    <div className="h-3 bg-muted rounded w-1/4" />
                    <div className="h-2 bg-muted/60 rounded w-1/3" />
                </div>
                <div className="space-y-1">
                    {[...Array(5)].map((_, i) => (
                        <div
                            key={i}
                            className="h-8 bg-muted/20 rounded"
                            style={{ opacity: 1 - (i * 0.15) }}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}
