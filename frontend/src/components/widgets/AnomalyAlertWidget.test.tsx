
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { AnomalyAlertWidget } from '@/components/widgets/AnomalyAlertWidget';
import { vi } from 'vitest';

const mockApiFetch = vi.fn();
vi.mock('@/utils/api', () => ({
    apiFetch: (url: string) => mockApiFetch(url)
}));

describe('AnomalyAlertWidget', () => {
    it('renders clean state when no anomalies', async () => {
        mockApiFetch.mockResolvedValue({
            anomalies: [],
            risk_score: 10,
            active_threats: 0
        });

        render(<AnomalyAlertWidget />);

        await waitFor(() => {
            expect(screen.getByText('No threats detected.')).toBeInTheDocument();
        });
    });

    it('renders anomalies', async () => {
        mockApiFetch.mockResolvedValue({
            anomalies: [{
                id: '1',
                type: 'auth_brute_force',
                severity: 'critical',
                description: 'Brute force attack',
                affected_entity: 'User 1',
                timestamp: new Date().toISOString()
            }],
            risk_score: 80,
            active_threats: 1
        });

        render(<AnomalyAlertWidget />);

        await waitFor(() => {
            expect(screen.getByText('AUTH BRUTE FORCE')).toBeInTheDocument();
            expect(screen.getByText('Brute force attack')).toBeInTheDocument();
        });
    });

    it('renders error state on fetch fail', async () => {
        mockApiFetch.mockRejectedValue(new Error('Fail'));
        render(<AnomalyAlertWidget />);

        await waitFor(() => {
            expect(screen.getByText('Connection Failed')).toBeInTheDocument();
        });
    });
});
