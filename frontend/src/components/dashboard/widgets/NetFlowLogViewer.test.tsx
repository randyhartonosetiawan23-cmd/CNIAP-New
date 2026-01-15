import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import NetFlowLogViewer from '@/components/dashboard/widgets/NetFlowLogViewer';

// Mock API
vi.mock('@/utils/api', () => ({
    apiFetch: vi.fn(),
}));

vi.mock('@/services/trafficApi', () => ({
    default: {
        formatBytes: (b: number) => `${b} B`,
    }
}));

import { apiFetch } from '@/utils/api';

describe('NetFlowLogViewer Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('loads and displays logs', async () => {
        (apiFetch as unknown as { mockResolvedValue: () => void }).mockResolvedValue([
            { src_ip: '10.0.0.1', dst_ip: '8.8.8.8', protocol: 6, bytes: 500, timestamp: new Date().toISOString() },
            { src_ip: '192.168.1.5', dst_ip: '10.0.0.2', protocol: 17, bytes: 120, timestamp: new Date().toISOString() }
        ]);

        render(<NetFlowLogViewer />);

        expect(await screen.findByText('10.0.0.1')).toBeInTheDocument();
        expect(screen.getByText('8.8.8.8')).toBeInTheDocument();
        expect(screen.getByText('TCP')).toBeInTheDocument();
        expect(screen.getByText('UDP')).toBeInTheDocument();
    });

    it('handles empty state', async () => {
        (apiFetch as unknown as { mockResolvedValue: () => void }).mockResolvedValue([]);

        render(<NetFlowLogViewer />);
        expect(await screen.findByText('No logs captured')).toBeInTheDocument();
    });

    it('refreshes on click', async () => {
        (apiFetch as unknown as { mockResolvedValue: () => void }).mockResolvedValue([]);
        render(<NetFlowLogViewer />);

        // Initial call
        await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(1));

        // Click refresh (find button by icon or role, here assuming fetching by role button is safe)
        const btn = screen.getByRole('button');
        fireEvent.click(btn);

        await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(2));
    });
});
