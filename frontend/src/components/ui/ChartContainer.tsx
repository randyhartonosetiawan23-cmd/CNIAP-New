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

import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { AlertCircle, Loader2 } from "lucide-react";
import type { ReactNode } from "react";

interface ChartContainerProps {
    children: ReactNode;
    /** Minimum height in pixels (default: 200) */
    height?: number;
    /** Additional CSS classes */
    className?: string;
    /** Enable aspect ratio instead of fixed height */
    aspect?: number;
    /** Optional header (use semantic tokens / PageHeader patterns) */
    title?: string;
    subtitle?: string;
    unit?: string;
    isLoading?: boolean;
    errorMessage?: string | null;
    emptyMessage?: string | null;
    onRetry?: () => void;
}

export function ChartContainer({
    children,
    height = 200,
    className,
    aspect,
    title,
    subtitle,
    unit,
    isLoading,
    errorMessage,
    emptyMessage,
    onRetry,
}: ChartContainerProps) {
    const style = aspect ? { aspectRatio: aspect } : { minHeight: `${height}px` };

    const showBody = !isLoading && !errorMessage && !emptyMessage;

    return (
        <div
            className={cn(
                "flex w-full flex-col gap-2 rounded-xl border border-border/60 bg-card/30 p-3",
                className
            )}
        >
            {(title || subtitle || unit) && (
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/40 pb-2">
                    <div>
                        {title && <h3 className="text-sm font-semibold text-foreground">{title}</h3>}
                        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
                    </div>
                    {unit && <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{unit}</span>}
                </div>
            )}
            <div className={cn("relative w-full", showBody && "h-full")} style={style}>
                {isLoading && (
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-lg bg-background/60 backdrop-blur-sm">
                        <Loader2 className="h-6 w-6 animate-spin text-primary" />
                        <span className="text-xs text-muted-foreground">Loading chart…</span>
                    </div>
                )}
                {errorMessage && (
                    <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-2 p-4 text-center">
                        <AlertCircle className="h-6 w-6 text-destructive" />
                        <p className="text-sm text-destructive">{errorMessage}</p>
                        {onRetry && (
                            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                                Retry
                            </Button>
                        )}
                    </div>
                )}
                {emptyMessage && !errorMessage && (
                    <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-1 p-4 text-center text-sm text-muted-foreground">
                        {emptyMessage}
                    </div>
                )}
                {showBody ? children : null}
            </div>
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
