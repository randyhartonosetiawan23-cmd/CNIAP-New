// [2026-05-14] Antigravity
// CHANGE  : Created useInfrastructure hook for centralized topology asset management.
// REASON  : Eliminate redundant fetch logic across multiple dashboard pages and improve state consistency.
// IMPACT  : Global Infrastructure visibility; improves code reuse and maintainability.
// REF     : NOC-UI-ARCHITECTURE-MODERNIZATION

import { useState, useCallback, useEffect } from 'react';
import { apiFetch } from '@/lib/api-client';
import type { Site } from '@/types';

type ApiCollectionEnvelope<T> = {
    items?: T[];
    data?: T[];
    results?: T[];
};

function extractCollection<T>(payload: unknown): T[] {
    if (Array.isArray(payload)) return payload as T[];
    if (payload && typeof payload === 'object') {
        const envelope = payload as ApiCollectionEnvelope<T>;
        return envelope.items || envelope.data || envelope.results || [];
    }
    return [];
}

export interface InfrastructureData {
    sites: Site[];
    racks: unknown[];
    rooms: unknown[];
    loading: boolean;
    refresh: () => Promise<void>;
}

export function useInfrastructure(): InfrastructureData {
    const [sites, setSites] = useState<Site[]>([]);
    const [racks, setRacks] = useState<unknown[]>([]);
    const [rooms, setRooms] = useState<unknown[]>([]);
    const [loading, setLoading] = useState(true);

    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            const [sitesData, racksData, roomsData] = await Promise.all([
                apiFetch<unknown>('/topology/sites', {}).catch(() => []),
                apiFetch<unknown>('/topology/racks', {}).catch(() => []),
                apiFetch<unknown>('/topology/rooms', {}).catch(() => [])
            ]);
            setSites(extractCollection<Site>(sitesData));
            setRacks(extractCollection<unknown>(racksData));
            setRooms(extractCollection<unknown>(roomsData));
        } catch (error) {
            console.error('Failed to synchronize infrastructure topology:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    return {
        sites,
        racks,
        rooms,
        loading,
        refresh
    };
}
