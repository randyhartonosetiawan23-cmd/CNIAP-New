/**
 * Standard Widget Content Wrapper - CNIAP v2
 * 
 * Handles loading, error, and empty states generically.
 */

import React from 'react';
import type { WidgetState } from '@/types/widget-base';
import { cn } from '@/lib/utils';
import { WidgetStates } from '@/components/widgets/states/WidgetStates';

interface WidgetContentProps {
    state: WidgetState;
    children: React.ReactNode;
    onRetry?: () => void;
    className?: string;
}

export function WidgetContent({
    state,
    children,
    onRetry,
    className,
}: WidgetContentProps) {

    if (state.status === 'loading' && !children) {
        // Only show full skeleton if no children (first load)
        // If refreshing, we might keep showing old data with overlay
        return (
            <div className={cn("h-full", className)}>
                <WidgetStates.Loading
                    variant="skeleton"
                    message="Loading widget data"
                    subMessage="Preparing insights"
                />
            </div>
        );
    }

    if (state.status === 'error' && !children) {
        return (
            <div className={cn("h-full", className)}>
                <WidgetStates.Error
                    title="Data unavailable"
                    error={state.error?.message || "An unexpected error occurred while fetching data."}
                    retry={onRetry}
                    help="Check data source connectivity and permissions."
                />
            </div>
        );
    }

    if (state.status === 'empty') {
        return (
            <div className={cn("h-full", className)}>
                <WidgetStates.Empty
                    title="No data available"
                    message="There is no information to display at this time."
                    help="Adjust scope or time range to view data."
                />
            </div>
        );
    }

    return <div className={cn("h-full w-full", className)}>{children}</div>;
}
