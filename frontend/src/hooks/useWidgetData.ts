/**
 * Widget Data Hook - CNIAP v2
 * 
 * Reusable hook for widget data fetching with built-in:
 * - Loading/error/empty state management
 * - Auto-refresh support
 * - Error handling
 * - Last updated tracking
 */

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Propagate TanStack Query cancellation and prevent background/focus refresh bursts in widget queries.
// REASON  : Independent widget timers could continue after unmount or refetch every widget together when a tab regained focus.
// IMPACT  : Shared widget request lifecycle and rendering freshness; API contracts are unchanged.
// REF     : WIDGET-REQUEST-LIFECYCLE-2026-09-16

import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { WidgetState } from '@/types/widget-base';

export interface UseWidgetDataProps<T> {
    /** Data fetching function */
    fetchFn: (signal: AbortSignal) => Promise<T>;
    /** Auto-refresh interval in seconds (0 = disabled) */
    refreshInterval?: number;
    /** Enable/disable fetching */
    enabled?: boolean;
    /** Transform function for data */
    transform?: (data: T) => T;
    /** Error handler */
    onError?: (error: Error) => void;
    /** Unique query key for caching */
    queryKey?: string[];
}

export interface UseWidgetDataReturn<T> {
    /** Fetched data */
    data: T | null;
    /** Current widget state */
    state: WidgetState;
    /** Manual refresh trigger */
    refresh: () => Promise<void>;
    /** Check if currently fetching */
    isLoading: boolean;
}

/**
 * Modern Widget Data Hook (React Query Powered)
 * Provides global caching, background updates, and automatic state management.
 */
export function useWidgetData<T>({
    fetchFn,
    refreshInterval = 60,
    enabled = true,
    transform,
    queryKey,
}: UseWidgetDataProps<T>): UseWidgetDataReturn<T> {
    const fallbackId = useId();
    const resolvedQueryKey = queryKey ?? ['widget-data', fallbackId];

    const { data, isLoading, isError, error, refetch, dataUpdatedAt } = useQuery({
        queryKey: resolvedQueryKey,
        queryFn: ({ signal }) => fetchFn(signal),
        enabled: enabled,
        refetchInterval: refreshInterval > 0 ? refreshInterval * 1000 : false,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: false,
        select: transform, // React Query's built-in transform
    });

    // Handle side-effect (onError) - note: React Query v5 removed onError callback
    // We handle it via derived state if strict effect is needed, but for widgets,
    // just exposing the error state is usually sufficient.

    // Map React Query state to WidgetState
    const hasData = data !== undefined && data !== null;
    const widgetState: WidgetState = {
        status: isLoading ? 'loading' : isError ? 'error' : (hasData ? 'idle' : 'empty'),
        error: error as Error | undefined,
        lastUpdated: dataUpdatedAt ? new Date(dataUpdatedAt) : undefined,
    };

    return {
        data: data ?? null,
        state: widgetState,
        refresh: async () => { await refetch(); },
        isLoading: isLoading,
    };
}
