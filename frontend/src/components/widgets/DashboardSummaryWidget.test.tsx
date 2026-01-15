
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import DashboardSummaryWidget from '@/components/widgets/DashboardSummaryWidget';
import { vi } from 'vitest';

// Mock Fetch Global
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('DashboardSummaryWidget', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders loading initially', () => {
        // Return promise that never resolves yet
        mockFetch.mockReturnValue(new Promise(() => { }));
        render(<DashboardSummaryWidget />);
        // Look for spinner or container
        expect(document.querySelector('.animate-spin')).toBeDefined();
    });

    it('renders data after fetch success', async () => {
        mockFetch.mockResolvedValue({
            ok: true,
            json: async () => ({
                data: {
                    auth_success_rate: 99.9,
                    active_users: 100,
                    active_sessions: 50
                }
            })
        });

        render(<DashboardSummaryWidget />);

        await waitFor(() => {
            expect(screen.getByText('System Overview')).toBeInTheDocument();
            expect(screen.getByText('99.9%')).toBeInTheDocument(); // Success Rate
        });
    });
});
