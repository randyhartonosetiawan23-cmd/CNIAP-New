"use client";

import { useState, useEffect, useRef, useCallback } from 'react';
import type { WidgetDefinition } from '@/types/widget';

interface UseWidgetDataResult<T = unknown> {
    data: T | null;
    loading: boolean;
    error: Error | null;
    refresh: () => void;
}

// In a real app, use SWR or React Query
export function useWidgetData<T = unknown>(widget: WidgetDefinition): UseWidgetDataResult<T> {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<Error | null>(null);

    // To prevent race conditions
    const abortControllerRef = useRef<AbortController | null>(null);

    const fetchData = useCallback(async () => {
        if (!widget) return;

        // Cancel previous request
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }

        const controller = new AbortController();
        abortControllerRef.current = controller;

        setLoading(true);
        setError(null);

        try {
            // Check if widget has a static or client-side value first? 
            // For now, all data comes from backend API
            const res = await fetch(`/api/v1/widgets/${widget.id}/data`, {
                method: "POST", // POST to support complex params in future
                signal: controller.signal,
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (!res.ok) {
                throw new Error(`Failed to fetch data: ${res.statusText}`);
            }

            const json = await res.json();
            setData(json.data);

        } catch (err: unknown) {
            if (err instanceof Error && err.name === 'AbortError') return;
            console.error(`Error fetching widget data for ${widget.id}:`, err);
            setError(err instanceof Error ? err : new Error(String(err)));
        } finally {
            if (!controller.signal.aborted) {
                setLoading(false);
            }
        }
    }, [widget]);

    useEffect(() => {
        fetchData();

        // Auto-refresh interval
        const intervalMs = (widget.data_source.refresh_interval_sec || 60) * 1000;
        const interval = setInterval(fetchData, intervalMs);

        return () => {
            clearInterval(interval);
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [fetchData, widget.data_source.refresh_interval_sec]);

    return { data, loading, error, refresh: fetchData };
}
