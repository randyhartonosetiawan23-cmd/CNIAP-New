import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import TrafficPage from '@/app/traffic/page';
import trafficService from '@/services/trafficApi';

vi.mock('@/services/trafficApi', () => ({
    default: {
        getCollectorStatus: vi.fn(),
        getCacheStats: vi.fn(),
        getFlows: vi.fn(),
        getTopTalkers: vi.fn(),
        formatBytes: (bytes: number) => `${bytes} B`, // Simple mock
    },
}));

describe('TrafficPage Integration', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (trafficService.getCollectorStatus as unknown as { mockResolvedValue: () => void }).mockResolvedValue({
            netflow: { packets_received: 1000, enabled: true, port: 2055 },
            sflow: { packets_received: 500, enabled: true, port: 6343 },
            ipfix: { packets_received: 200, enabled: true, port: 4739 },
        });
        (trafficService.getCacheStats as unknown as { mockResolvedValue: () => void }).mockResolvedValue({
            mac_cache: { hits: 80, misses: 20 },
            collector: { running: true }
        });
        (trafficService.getFlows as unknown as { mockResolvedValue: () => void }).mockResolvedValue({ total_flows_ingested: 1700 });
        (trafficService.getTopTalkers as unknown as { mockResolvedValue: () => void }).mockResolvedValue([
            { ip: '192.168.1.10', hostname: 'host-10', total_bytes: 5000000, flows: 100, bytes_in: 2000000, bytes_out: 3000000 },
        ]);
    });

    it('renders traffic dashboard with status cards', async () => {
        render(<TrafficPage />);

        expect(await screen.findByText('Traffic Analytics')).toBeInTheDocument();
        expect(screen.getByText('NetFlow v5/v9')).toBeInTheDocument();
        expect(screen.getByText('1,000')).toBeInTheDocument(); // Netflow packets
        expect(screen.getByText('Cache Hits')).toBeInTheDocument();
        expect(screen.getByText('80')).toBeInTheDocument(); // Hits
    });

    it('renders top talkers table', async () => {
        render(<TrafficPage />);

        expect(await screen.findByText('host-10')).toBeInTheDocument();
        expect(screen.getByText('192.168.1.10')).toBeInTheDocument();
        expect(screen.getByText('5000000 B')).toBeInTheDocument();
    });

    it('refreshes data on button click', async () => {
        render(<TrafficPage />);

        const refreshBtn = screen.getByText('Refresh');
        fireEvent.click(refreshBtn);

        await waitFor(() => {
            expect(trafficService.getCollectorStatus).toHaveBeenCalledTimes(2); // Once on mount, once on click
        });
    });

    it('changes time period for top talkers', async () => {
        render(<TrafficPage />);

        const btn7d = screen.getByText('7d');
        fireEvent.click(btn7d);

        await waitFor(() => {
            expect(trafficService.getTopTalkers).toHaveBeenCalledWith(expect.objectContaining({ period: '7d' }));
        });
    });
});
