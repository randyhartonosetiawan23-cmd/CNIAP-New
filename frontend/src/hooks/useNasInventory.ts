/**
 * [2026-07-27] Cursor-based NAS inventory hook.
 * Replaces the legacy limit=1000 fetch with keyset pagination.
 * Uses TanStack Query for caching and automatic refetching.
 *
 * Usage:
 *   const { pages, fetchNextPage, hasNextPage, isLoading } = useNasInventory();
 *   // pages[0].items, pages[0].meta, etc.
 */

import { useCallback, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchNasInventory, type NasInventoryPage, type NasInventoryItem } from '@/services/radius-api';

interface UseNasInventoryParams {
    /** Page size (default 20) */
    limit?: number;
    /** Initial query search string */
    query?: string;
    /** Sort field (default 'id') */
    sort?: 'id' | 'nasname' | 'shortname';
    /** Sort direction (default 'asc') */
    direction?: 'asc' | 'desc';
    /** Auto-refetch interval in ms (default 30000) */
    refetchInterval?: number;
    /** Enable the query (default true) */
    enabled?: boolean;
}

interface UseNasInventoryReturn {
    /** All fetched pages */
    pages: NasInventoryPage[];
    /** All items across all pages (flattened) */
    items: NasInventoryItem[];
    /** Total count from server */
    total: number;
    /** Load the next page */
    fetchNextPage: () => void;
    /** Whether more pages are available */
    hasNextPage: boolean;
    /** Whether the first page is still loading */
    isLoading: boolean;
    /** Whether any page is fetching in background */
    isFetching: boolean;
    /** Error message if any */
    error: string | null;
    /** Current query search string */
    searchQuery: string;
    /** Update the search query (resets pagination) */
    setSearchQuery: (query: string) => void;
    /** Reset all pages and start fresh */
    reset: () => void;
}

/**
 * Cursor-based NAS inventory hook.
 *
 * Keyset pagination: each page returns a cursor (last item ID).
 * Fetching the next page sends `?cursor=<last_id>`.
 * This is O(1) for the database vs OFFSET which is O(n).
 */
export function useNasInventory(params: UseNasInventoryParams = {}): UseNasInventoryReturn {
    const {
        limit = 20,
        query: initialQuery = '',
        sort = 'id',
        direction = 'asc',
        refetchInterval = 30_000,
        enabled = true,
    } = params;

    const queryClient = useQueryClient();
    const [pages, setPages] = useState<NasInventoryPage[]>([]);
    const [searchQuery, setSearchQueryState] = useState(initialQuery);
    // [2026-07-27] FIX: Keep pagination state reactive under React 19.
    // Refs were read during render, which violates react-hooks/refs and could
    // leave the query key stale after requesting the next page.
    // [2026-08-21] Composite cursors may be opaque strings for non-ID sorts.
    const [cursors, setCursors] = useState<(number | string | undefined)[]>([
        undefined,
    ]);
    const [pageIndex, setPageIndex] = useState(0);

    // Current cursor for the active page
    const currentCursor = cursors[pageIndex];

    // Build query key
    const queryKey = useMemo(
        () => ['nas', 'inventory', { cursor: currentCursor, limit, query: searchQuery, sort, direction }],
        [currentCursor, limit, searchQuery, sort, direction]
    );

    // Fetch current page
    const { data, isLoading, isFetching, error: queryError } = useQuery({
        queryKey,
        queryFn: () => fetchNasInventory({
            cursor: currentCursor,
            limit,
            query: searchQuery || undefined,
            sort,
            direction,
        }),
        refetchInterval,
        enabled,
        staleTime: 15_000,
    });

    // Update pages when data arrives
    const currentData = data ?? null;
    const allPages = useMemo(() => {
        const result = [...pages];
        if (currentData) {
            result[pageIndex] = currentData;
        }
        return result;
    }, [pages, currentData, pageIndex]);

    // Flatten items
    const items = useMemo(
        () => allPages.flatMap(p => p?.items ?? []),
        [allPages]
    );

    // Total from first page
    const total = allPages[0]?.meta?.total ?? 0;

    // Has more pages
    const hasNextPage = currentData?.meta?.has_more ?? false;

    // Fetch next page
    const fetchNextPage = useCallback(() => {
        if (!currentData?.meta?.has_more) return;

        const nextCursor = currentData.meta.next_cursor;
        if (nextCursor === null || nextCursor === undefined) return;

        const nextPageIndex = pageIndex + 1;

        // Store the cursor for the next page and activate it reactively.
        setCursors((currentCursors) => {
            const nextCursors = [...currentCursors];
            nextCursors[nextPageIndex] = nextCursor;
            return nextCursors;
        });
        setPageIndex(nextPageIndex);
    }, [currentData, pageIndex]);

    // Update search query (resets pagination)
    const setSearchQuery = useCallback((newQuery: string) => {
        setSearchQueryState(newQuery);
        setPageIndex(0);
        setCursors([undefined]);
        setPages([]);
        queryClient.invalidateQueries({ queryKey: ['nas', 'inventory'] });
    }, [queryClient]);

    // Reset
    const reset = useCallback(() => {
        setPageIndex(0);
        setCursors([undefined]);
        setPages([]);
        queryClient.invalidateQueries({ queryKey: ['nas', 'inventory'] });
    }, [queryClient]);

    return {
        pages: allPages,
        items,
        total,
        fetchNextPage,
        hasNextPage,
        isLoading,
        isFetching,
        error: queryError ? String(queryError) : null,
        searchQuery,
        setSearchQuery,
        reset,
    };
}
