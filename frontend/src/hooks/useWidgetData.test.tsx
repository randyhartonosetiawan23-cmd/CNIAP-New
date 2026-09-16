import { renderHook, waitFor } from '@testing-library/react';
import { useWidgetData } from './useWidgetData';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const createWrapper = () => {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: {
                retry: false,
            },
        },
    });
    return function QueryWrapper({ children }: { children: React.ReactNode }) {
        return (
            <QueryClientProvider client={queryClient}>
                {children}
            </QueryClientProvider>
        );
    };
};

describe('useWidgetData', () => {
    it('should return loading state initially', async () => {
        const fetchFn = vi.fn().mockImplementation(() => new Promise(() => {}));
        const { result } = renderHook(() => useWidgetData({ fetchFn }), {
            wrapper: createWrapper(),
        });

        expect(result.current.isLoading).toBe(true);
        expect(result.current.state.status).toBe('loading');
    });

    it('should return idle state with data upon success', async () => {
        const mockData = { test: 'value' };
        const fetchFn = vi.fn().mockResolvedValue(mockData);
        
        const { result } = renderHook(() => useWidgetData({ fetchFn }), {
            wrapper: createWrapper(),
        });

        await waitFor(() => {
            expect(result.current.isLoading).toBe(false);
        });

        expect(result.current.data).toEqual(mockData);
        expect(result.current.state.status).toBe('idle');
    });

    it('should return error state upon failure', async () => {
        const mockError = new Error('Fetch failed');
        const fetchFn = vi.fn().mockRejectedValue(mockError);
        
        const { result } = renderHook(() => useWidgetData({ fetchFn }), {
            wrapper: createWrapper(),
        });

        await waitFor(() => {
            expect(result.current.isLoading).toBe(false);
        });

        expect(result.current.state.status).toBe('error');
        expect(result.current.state.error).toEqual(mockError);
    });

    it('should return empty state when fetch succeeds but data is null', async () => {
        const fetchFn = vi.fn().mockResolvedValue(null);
        
        const { result } = renderHook(() => useWidgetData({ fetchFn }), {
            wrapper: createWrapper(),
        });

        await waitFor(() => {
            expect(result.current.isLoading).toBe(false);
        });

        expect(result.current.data).toBeNull();
        expect(result.current.state.status).toBe('empty');
    });

    it('preserves falsy widget values instead of treating them as empty', async () => {
        const fetchFn = vi.fn().mockResolvedValue(false);

        const { result } = renderHook(() => useWidgetData({ fetchFn }), {
            wrapper: createWrapper(),
        });

        await waitFor(() => {
            expect(result.current.isLoading).toBe(false);
        });

        expect(result.current.data).toBe(false);
        expect(result.current.state.status).toBe('idle');
    });
});
