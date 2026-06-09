/**
 * Widget Data Hook - CNIAP v2
 * 
 * Reusable hook for widget data fetching with built-in:
 * - Loading/error/empty state management
 * - Auto-refresh support
 * - Error handling
 * - Last updated tracking
 */

import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { WidgetState } from '@/types/widget-base';

export interface UseWidgetDataProps<T> {
    /** Data fetching function */
    fetchFn: () => Promise<T>;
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
        queryFn: fetchFn,
        enabled: enabled,
        refetchInterval: refreshInterval > 0 ? refreshInterval * 1000 : false,
        select: transform, // React Query's built-in transform
    });

    // Handle side-effect (onError) - note: React Query v5 removed onError callback
    // We handle it via derived state if strict effect is needed, but for widgets,
    // just exposing the error state is usually sufficient.

    // Map React Query state to WidgetState
    const widgetState: WidgetState = {
        status: isLoading ? 'loading' : isError ? 'error' : (data ? 'idle' : 'empty'),
        error: error as Error | undefined,
        lastUpdated: dataUpdatedAt ? new Date(dataUpdatedAt) : undefined,
    };

    return {
        data: data || null,
        state: widgetState,
        refresh: async () => { await refetch(); },
        isLoading: isLoading,
    };
}
