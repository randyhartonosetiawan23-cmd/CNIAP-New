"use client";

import React from "react";
import type { OperationalState } from "@/types/widget-enterprise";
import { Loader2, AlertTriangle, RefreshCw, ServerCrash } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { motion } from "framer-motion";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";

interface WrapperProps {
    state: OperationalState;
    title: string;
    lastUpdated?: Date;
    onRetry?: () => void;
    className?: string;
    contentClassName?: string;
    children: React.ReactNode;
    headerAction?: React.ReactNode;
}

// Status Indicator Component
function StatusIndicator({ state }: { state: OperationalState }) {
    switch (state) {
        case 'LOADING':
            return <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />;
        case 'STALE':
            return (
                <div className="flex items-center gap-1 text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded-full" title="Data is stale">
                    <RefreshCw className="w-3 h-3" />
                    <span className="text-[10px] font-medium uppercase">Stale</span>
                </div>
            );
        case 'DEGRADED':
            return (
                <div className="flex items-center gap-1 text-orange-500 bg-orange-500/10 px-1.5 py-0.5 rounded-full" title="Partial data availability">
                    <AlertTriangle className="w-3 h-3" />
                    <span className="text-[10px] font-medium uppercase">Degraded</span>
                </div>
            );
        case 'ERROR':
            return <ServerCrash className="w-3 h-3 text-red-500" />;
        default:
            return null;
    }
}

export function EnterpriseWidgetWrapper({
    state,
    title,
    lastUpdated,
    onRetry,
    className,
    contentClassName,
    children,
    headerAction,
    chromeless
}: WrapperProps & { chromeless?: boolean }) {

    // Content Core (Shared between styles)
    const ContentCore = (
        <div className={cn("relative h-full flex flex-col", contentClassName)}>
            {/* Error Overlay */}
            {state === 'ERROR' && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4 text-center rounded-xl">
                    <WidgetStates.Error
                        title="Widget unavailable"
                        error="Unable to load data"
                        retry={onRetry}
                        help="Check data source connectivity or permissions."
                    />
                </div>
            )}

            {/* Empty Overlay */}
            {state === 'EMPTY' && (
                <div className="absolute inset-0 z-10 flex items-center justify-center p-4 text-center opacity-[0.8]">
                    <WidgetStates.Empty
                        title="No data available"
                        message="This widget has no data for the selected scope."
                        help="Adjust scope or time range."
                    />
                </div>
            )}

            {/* Main Content */}
            <div className={cn(
                "flex-1 w-full transition-opacity duration-300",
                (state === 'LOADING' && !children) ? "opacity-0" : "opacity-100",
                (state === 'EMPTY') && "opacity-[0.3] pointer-events-none"
            )}>
                {children}
            </div>

            {/* Loading Spinner Overlay */}
            {state === 'LOADING' && !children && (
                <div className="absolute inset-0 z-20 flex items-center justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                </div>
            )}
        </div>
    );

    if (chromeless) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className={cn("h-full w-full", className)}
            >
                {/* Status Indicator (Floating for chromeless) */}
                {state !== 'IDLE' && state !== 'LOADING' && (
                    <div className="absolute top-2 right-2 z-20">
                        <StatusIndicator state={state} />
                    </div>
                )}

                {ContentCore}
            </motion.div>
        );
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="h-full"
        >
            <Card className={cn(
                "flex flex-col h-full border-[rgba(255,255,255,0.05)] bg-surface-1/40 backdrop-blur-xl shadow-glass transition-all duration-300 hover:border-[rgba(6,182,212,0.2)] hover:shadow-glass-lg",
                state === 'ERROR' && "border-destructive/50 shadow-destructive/10 bg-destructive/5",
                state === 'DEGRADED' && "border-warning/50 bg-warning/5",
                state === 'STALE' && "opacity-[0.9] grayscale-[0.2]",
                className
            )}>
                {/* Header */}
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 px-4 pt-4 border-b border-border/10">
                    <div className="flex items-center gap-3">
                        <CardTitle className="text-sm font-medium text-muted-foreground tracking-wide uppercase">
                            {title}
                        </CardTitle>
                        <StatusIndicator state={state} />
                    </div>
                    <div className="flex items-center gap-2">
                        {lastUpdated && state !== 'LOADING' && (
                            <span className="text-[10px] text-muted-foreground font-mono">
                                {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                        )}
                        {headerAction}
                    </div>
                </CardHeader>

                {/* Content Area */}
                <CardContent className="flex-1 relative min-h-0 p-4">
                    {ContentCore}
                </CardContent>
            </Card>
        </motion.div>
    );
}
