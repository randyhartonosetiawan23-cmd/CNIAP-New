
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { TopTalkersWidget } from '@/components/widgets/TopTalkersWidget';
import { vi } from 'vitest';

const mockGetTopTalkers = vi.fn();
vi.mock('@/services/analyticsApi', () => ({
    default: {
        getTopTalkers: () => mockGetTopTalkers(),
        formatBytes: (b: number) => `${b} B`
    }
}));

describe('TopTalkersWidget', () => {
    it('renders talkers list', async () => {
        mockGetTopTalkers.mockResolvedValue([
            { rank: 1, username: 'heavy_user', total_bytes: 5000 },
            { rank: 2, username: 'light_user', total_bytes: 100 }
        ]);

        render(<TopTalkersWidget />);

        await waitFor(() => {
            expect(screen.getByText('heavy_user')).toBeInTheDocument();
            expect(screen.getByText('light_user')).toBeInTheDocument();
        });
    });

    it('renders error state', async () => {
        mockGetTopTalkers.mockRejectedValue(new Error('API Fail'));
        render(<TopTalkersWidget />);

        await waitFor(() => {
            expect(screen.getByText('Failed to load data')).toBeInTheDocument();
        });
    });
});
