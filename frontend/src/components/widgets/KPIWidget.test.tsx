
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import KPIWidget from '@/components/widgets/KPIWidget';
import { vi } from 'vitest';

// Mock API
const mockGetExecutiveSummary = vi.fn();
vi.mock('@/services/dashboardApi', () => ({
    dashboardApi: {
        getExecutiveSummary: () => mockGetExecutiveSummary()
    }
}));

describe('KPIWidget', () => {
    const mockDefinition = {
        title: 'Security Score',
        id: 'kpi-1',
        type: 'kpi',
        visual_config: { icon: 'Shield', color_scheme: 'emerald' },
        config: {}
    };

    const mockContext = {
        scope: { type: 'global', label: 'Global' },
        timeContext: { preset: '24h' }
    };

    it('renders loading state initially', () => {
        mockGetExecutiveSummary.mockReturnValue(new Promise(() => { }));
        it('renders loading state initially', () => {
            mockGetExecutiveSummary.mockReturnValue(new Promise(() => { }));
            render(<KPIWidget definition={mockDefinition as unknown as any} context={mockContext as unknown as any} />);
            // Skeleton check
            const skeleton = document.querySelector('.animate-pulse');
            expect(skeleton).toBeDefined();
        });

        it('renders value after fetch', async () => {
            mockGetExecutiveSummary.mockResolvedValue({
                security: { compliance_score: 95 },
                infrastructure: { online_hosts: 10 },
                traffic: { avg_throughput: 500 }
            });

            render(<KPIWidget definition={mockDefinition as unknown as any} context={mockContext as unknown as any} />);

            await waitFor(() => {
                expect(screen.getByText('95')).toBeInTheDocument();
                expect(screen.getByText('%')).toBeInTheDocument();
            });
        });

        it('renders different metric based on title', async () => {
            const hostDef = { ...mockDefinition, title: 'Active Hosts' };
            mockGetExecutiveSummary.mockResolvedValue({
                security: { compliance_score: 95 },
                infrastructure: { online_hosts: 42 },
                traffic: { avg_throughput: 500 }
            });

            render(<KPIWidget definition={hostDef as unknown as any} context={mockContext as unknown as any} />);

            await waitFor(() => {
                expect(screen.getByText('42')).toBeInTheDocument();
                expect(screen.getByText('Hosts')).toBeInTheDocument();
            });
        });
    });
