
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { TopWebsitesWidget } from '@/components/widgets/TopWebsitesWidget';
import { vi } from 'vitest';

const mockApiFetch = vi.fn();
vi.mock('@/utils/api', () => ({
    apiFetch: (url: string) => mockApiFetch(url)
}));

describe('TopWebsitesWidget', () => {
    it('renders domains list', async () => {
        mockApiFetch.mockResolvedValue({
            top_domains: [
                { domain: 'google.com', category: 'Search', hits: 100, bytes: 5000, users_count: 50 }
            ]
        });

        render(<TopWebsitesWidget />);

        await waitFor(() => {
            expect(screen.getByText('google.com')).toBeInTheDocument();
            expect(screen.getByText('Search')).toBeInTheDocument();
        });
    });

    it('renders empty state', async () => {
        mockApiFetch.mockResolvedValue({ top_domains: [] });
        render(<TopWebsitesWidget />);
        await waitFor(() => {
            expect(screen.getByText('No data available yet')).toBeInTheDocument();
        });
    });
});
