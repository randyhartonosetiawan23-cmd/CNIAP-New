
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { DailySummaryWidget } from '@/components/widgets/DailySummaryWidget';
import { vi } from 'vitest';

const mockGetDailySummary = vi.fn();
vi.mock('@/services/analyticsApi', () => ({
    default: {
        getDailySummary: () => mockGetDailySummary(),
        formatBytes: (b: number) => `${b} B`,
        formatDuration: (s: number) => `${s}s`
    }
}));

describe('DailySummaryWidget', () => {
    it('renders summary data correctly', async () => {
        mockGetDailySummary.mockResolvedValue({
            date: '2026-01-01',
            total_sessions: 1500,
            unique_users: 200,
            total_bandwidth_bytes: 1000,
            avg_session_time_seconds: 300,
            peak_hour: 14,
            peak_sessions: 100
        });

        render(<DailySummaryWidget />);

        await waitFor(() => {
            expect(screen.getByText('Daily Summary')).toBeInTheDocument();
            expect(screen.getByText('1,500')).toBeInTheDocument(); // Sessions
            expect(screen.getByText('14:00')).toBeInTheDocument(); // Peak Hour
        });
    });
});
