
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { TrendForecastWidget } from '@/components/widgets/TrendForecastWidget';
import { vi } from 'vitest';

// Mock API (using global fetch mock or custom api utils mock)
// The component uses @/utils/api which usually wraps fetch. 
// We will mock the module verify directly.
const mockApiFetch = vi.fn();
vi.mock('@/utils/api', () => ({
    apiFetch: (url: string) => mockApiFetch(url)
}));

describe('TrendForecastWidget', () => {
    it('renders metrics after loading', async () => {
        mockApiFetch.mockResolvedValue([
            {
                metric_name: 'Total Users',
                current_value: 1000,
                predicted_value: 1200,
                trend_percentage: 20,
                is_growth: true
            }
        ]);

        render(<TrendForecastWidget />);

        await waitFor(() => {
            expect(screen.getByText('Total Users')).toBeInTheDocument();
        });

        expect(screen.getByText('20% Growth')).toBeInTheDocument();
    });
});
