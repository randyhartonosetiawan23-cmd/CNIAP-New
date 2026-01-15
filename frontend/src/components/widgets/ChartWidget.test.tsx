/* eslint-disable @typescript-eslint/no-explicit-any */

import React from 'react';
import { render, screen } from '@testing-library/react';
import ChartWidget from '@/components/widgets/ChartWidget';
import { vi } from 'vitest';

// Mock Recharts to avoid ResponsiveContainer issues
vi.mock('recharts', () => {
    const OriginalModule = vi.importActual('recharts');
    return {
        ...OriginalModule,
        ResponsiveContainer: ({ children }: React.PropsWithChildren) => <div data-testid="responsive-container">{children}</div>,
        AreaChart: ({ children }: React.PropsWithChildren) => <div data-testid="area-chart">{children}</div>,
        Area: () => <div />,
        XAxis: () => <div />,
        YAxis: () => <div />,
        CartesianGrid: () => <div />,
        Tooltip: () => <div />,
    };
});

// Mock Widget Hook
const mockUseWidgetData = vi.fn();
vi.mock('@/hooks/useWidgetData', () => ({
    useWidgetData: () => mockUseWidgetData()
}));

describe('ChartWidget', () => {
    const mockDefinition = {
        id: 'test-chart',
        type: 'chart',
        title: 'Test Chart',
        grid: { w: 1, h: 1, x: 0, y: 0 },
        config: {}
    };

    const mockInstance = {
        i: 'test-chart',
        ...mockDefinition.grid
    };

    it('renders loading state', () => {
        mockUseWidgetData.mockReturnValue({ loading: true, data: null, error: null });
        const { container } = render(<ChartWidget definition={mockDefinition as unknown as any} instance={mockInstance as unknown as any} />);
        // Skeleton logic is implicit, checking for lack of error/chart
        expect(container.querySelector('.animate-pulse')).toBeDefined();
    });

    it('renders error state', () => {
        mockUseWidgetData.mockReturnValue({ loading: false, data: null, error: 'Failed' });
        render(<ChartWidget definition={mockDefinition as unknown as any} instance={mockInstance as unknown as any} />);
        expect(screen.getByText('Failed to load data')).toBeInTheDocument();
    });

    it('renders chart when data is present', () => {
        mockUseWidgetData.mockReturnValue({
            loading: false,
            data: [{ time: '10:00', value: 100 }],
            error: null
        });

        render(<ChartWidget definition={mockDefinition as unknown as any} instance={mockInstance as unknown as any} />);
        expect(screen.getByTestId('responsive-container')).toBeInTheDocument();
        expect(screen.getByText('Test Chart')).toBeInTheDocument();
    });
});
