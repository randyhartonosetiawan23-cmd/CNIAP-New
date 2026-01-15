import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect } from 'vitest';
import SecurityOpsPage from '@/app/security/page';
import { securityApi } from '@/services/securityApi';

// Mocks
vi.mock('@/services/securityApi', () => ({
    securityApi: {
        getXDPStatus: vi.fn(),
        blockIp: vi.fn(),
        unblockIp: vi.fn(),
        getBlockedIps: vi.fn(),
        checkSpoofing: vi.fn(),
        getSpoofingHistory: vi.fn(),
        getThreatLogs: vi.fn(),
    },
}));

// Mock child components if they are complex
vi.mock('@/components/ui/GlassCard', () => ({
    GlassCard: ({ children, className }: React.PropsWithChildren<{ className?: string }>) => <div className={className}>{children}</div>
}));

describe('SecurityOpsPage Integration', () => {
    it('loads and displays initial security status', async () => {
        (securityApi.getXDPStatus as unknown as { mockResolvedValue: () => void }).mockResolvedValue({
            enabled: true,
            mode: 'Native',
            blocked_count: 5,
            interface: 'eth0'
        });
        (securityApi.getBlockedIps as unknown as { mockResolvedValue: () => void }).mockResolvedValue(['192.168.1.100', '10.0.0.5']);
        (securityApi.getThreatLogs as unknown as { mockResolvedValue: () => void }).mockResolvedValue([]);
        (securityApi.getSpoofingHistory as unknown as { mockResolvedValue: () => void }).mockResolvedValue([]);

        render(<SecurityOpsPage />);

        expect(await screen.findByText('Security Operations Center')).toBeInTheDocument();
        expect(screen.getByText('Native')).toBeInTheDocument(); // XDP Mode
        expect(screen.getByText('5')).toBeInTheDocument(); // Blocked Count
        expect(screen.getByText('192.168.1.100')).toBeInTheDocument(); // Block List
    });

    it('handles manual IP blocking', async () => {
        const mockBlock = vi.fn().mockResolvedValue({ success: true, message: 'Blocked' });
        (securityApi.blockIp as unknown as { mockImplementation: () => void }).mockImplementation(mockBlock);

        render(<SecurityOpsPage />);

        // Find input and button (assuming they have placeholders/text)
        const input = screen.getByPlaceholderText('Enter IP to block...');
        const btn = screen.getByText('Block IP');

        fireEvent.change(input, { target: { value: '1.2.3.4' } });
        fireEvent.click(btn);

        await waitFor(() => {
            expect(mockBlock).toHaveBeenCalledWith('1.2.3.4');
        });
    });

    it('triggers spoofing scan', async () => {
        (securityApi.checkSpoofing as unknown as { mockResolvedValue: () => void }).mockResolvedValue({
            status: 'clean',
            scanned_hosts: 50,
            spoofed_hosts: []
        });

        render(<SecurityOpsPage />);

        const scanBtn = screen.getByText('Run Spoofing Scan');
        fireEvent.click(scanBtn);

        await waitFor(() => {
            expect(securityApi.checkSpoofing).toHaveBeenCalled();
            expect(screen.getByText('Scan Complete')).toBeInTheDocument();
        });
    });
});
