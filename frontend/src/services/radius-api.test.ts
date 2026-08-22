import { describe, expect, it, vi } from 'vitest';
import { fetchNasInventory, getNasPortStats } from './radius-api';
import type { NasPortStatsResponse } from '@/types';

// [2026-07-17] OpenCode
// CHANGE  : Add a frontend contract regression test for NAS port statistics.
// REASON  : Keep the frontend route and additive freshness metadata aligned with FastAPI.
// IMPACT  : NAS port statistics API client and NAS detail rendering.
// REF     : ADR-001-nas-read-model-v2-daily-ledger

vi.mock('@/lib/api-client', () => ({
    apiFetch: vi.fn(),
}));

describe('getNasPortStats', () => {
    it('requests the backend port-stats route and preserves freshness metadata', async () => {
        const payload = {
            nas_id: 7,
            nas_name: 'nas-7',
            ports: [
                {
                    port_index: 2,
                    port_name: 'ether2',
                    vlan_id: null,
                    enabled: true,
                    status: 'up',
                    admin_status: 'up',
                    speed_bps: 1_000_000_000,
                    throughput_in_mbps: 12.5,
                    throughput_out_mbps: 4.25,
                    errors_in: 0,
                    errors_out: 0,
                    discards_in: 0,
                    discards_out: 0,
                    bandwidth_utilization_pct: 1.67,
                    error_rate_in_pct: 0,
                    error_rate_out_pct: 0,
                    discard_rate_in_pct: 0,
                    discard_rate_out_pct: 0,
                    timestamp: '2026-07-17T00:00:00Z',
                    sample_state: 'fresh' as const,
                    sample_reason: null,
                    metric_meta: {
                        source: 'redis_live' as const,
                        observed_at: '2026-07-17T00:00:00Z',
                        state: 'fresh' as const,
                        reason: null,
                        quality: 'complete' as const,
                        scope: null,
                        calculation_version: 'v1',
                    },
                },
            ],
            total_throughput_mbps: 16.75,
            total_errors: 0,
            total_discards: 0,
            timestamp: '2026-07-17T00:00:00Z',
            overall_sample_state: 'fresh' as const,
            metric_calculation_version: 'v1',
        } satisfies NasPortStatsResponse;

        const { apiFetch } = await import('@/lib/api-client');
        vi.mocked(apiFetch).mockResolvedValueOnce(payload);

        const result = await getNasPortStats(7, 2);

        expect(apiFetch).toHaveBeenCalledWith('/radius/nas/7/ports/stats?hours=2');
        expect(result.overall_sample_state).toBe('fresh');
        expect(result.ports[0]?.metric_meta?.source).toBe('redis_live');
    });
});

// [2026-08-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add a frontend contract regression test for cursor-based NAS inventory.
// REASON  : The deployed backend exposes /radius/nas/page, but the page must preserve its query and cursor contract.
// IMPACT  : NAS inventory API client and bounded registry loading.
// REF     : NAS-CURSOR-INVENTORY-2026-08-20
describe('fetchNasInventory', () => {
    it('serializes the bounded inventory query and returns the page envelope', async () => {
        const { apiFetch } = await import('@/lib/api-client');
        vi.mocked(apiFetch).mockResolvedValueOnce({
            items: [],
            meta: {
                next_cursor: null,
                has_more: false,
                total: 0,
                page_size: 100,
                snapshot_at: '2026-08-20T00:00:00Z',
            },
        });

        const result = await fetchNasInventory({ limit: 100, query: 'edge' });

        expect(apiFetch).toHaveBeenCalledWith('/radius/nas/page?limit=100&query=edge');
        expect(result.meta.has_more).toBe(false);
    });

    // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Cover AbortSignal forwarding through the NAS cursor-page service.
    // REASON  : The page created an AbortController but the service contract discarded it.
    // IMPACT  : NAS inventory request cancellation and stale-response prevention.
    // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
    it('forwards the caller AbortSignal to apiFetch', async () => {
        const controller = new AbortController();
        const { apiFetch } = await import('@/lib/api-client');
        vi.mocked(apiFetch).mockResolvedValueOnce({
            items: [],
            meta: { next_cursor: null, has_more: false, total: 0, page_size: 25, snapshot_at: '2026-08-22T00:00:00Z' },
        });

        await fetchNasInventory({ limit: 25 }, { signal: controller.signal });

        expect(apiFetch).toHaveBeenCalledWith('/radius/nas/page?limit=25', { signal: controller.signal });
    });
});
