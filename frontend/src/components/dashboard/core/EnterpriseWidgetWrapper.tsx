"use client";

import React from "react";
import type { OperationalState } from "@/types/widget-enterprise";
import { Loader2, AlertTriangle, RefreshCw, ServerCrash, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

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
    headerAction
}: WrapperProps) {

    return (
        <Card className={cn(
            "flex flex-col h-full border-white/10 bg-black/40 backdrop-blur-xl shadow-xl transition-all duration-300",
            state === 'ERROR' && "border-red-500/50 shadow-red-500/10",
            state === 'DEGRADED' && "border-orange-500/50",
            state === 'STALE' && "opacity-90",
            className
        )}>
            {/* Header */}
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 px-4 pt-4 border-b border-white/5">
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
            <CardContent className={cn("flex-1 relative min-h-0 p-4", contentClassName)}>
                {/* Error Overlay */}
                {state === 'ERROR' && (
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm p-4 text-center rounded-b-xl">
                        <ServerCrash className="w-8 h-8 text-red-500 mb-2" />
                        <p className="text-sm font-medium text-foreground">Widget Unavailable</p>
                        <p className="text-xs text-muted-foreground mb-3">Failed to load data source</p>
                        {onRetry && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={onRetry}
                                className="h-7 text-xs"
                            >
                                Retry Connection
                            </Button>
                        )}
                    </div>
                )}

                {/* Empty Overlay */}
                {state === 'EMPTY' && (
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-4 text-center">
                        <Inbox className="w-8 h-8 text-muted-foreground/30 mb-2" />
                        <p className="text-sm text-muted-foreground">No data available for this range</p>
                    </div>
                )}

                {/* Main Content */}
                <div className={cn(
                    "w-full h-full transition-opacity duration-300",
                    (state === 'LOADING' && !children) ? "opacity-0" : "opacity-100",
                    (state === 'EMPTY') && "opacity-30 pointer-events-none"
                )}>
                    {children}
                </div>

                {/* Loading Spinner Overlay (only if no children/skeleton provided) */}
                {state === 'LOADING' && !children && (
                    <div className="absolute inset-0 z-20 flex items-center justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-primary" />
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
