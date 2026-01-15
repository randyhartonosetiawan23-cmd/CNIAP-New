import { render, screen } from '@testing-library/react';
import React from 'react';
// vi is available globally with `globals: true` in vitest.config.ts

// Mock components used in Dashboard
vi.mock('@/components/features/dashboard/DashboardGrid', () => ({
    DashboardGrid: () => <div data-testid="dashboard-grid">Mock Grid</div>
}));

vi.mock('@/components/features/dashboard/DashboardContext', () => ({
    DashboardProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useDashboard: () => ({
        isEditMode: false,
        toggleEditMode: vi.fn(),
        resetLayout: vi.fn(),
        addWidget: vi.fn(),
        saveLayout: vi.fn(),
    }),
}));

vi.mock('@/hooks/useDrillDown', () => ({
    useDrillDown: () => ({
        breadcrumbs: [],
        scope: { type: 'global', label: 'Global' },
        reset: vi.fn(),
        setTimePreset: vi.fn(),
        setTimeRange: vi.fn(),
    }),
}));

vi.mock('@/context/TimeRangeContext', () => ({
    useTimeRange: () => ({
        timeRange: '24h',
        customRange: { start: null, end: null },
    }),
}));

// Import after mocks
import { DashboardClient } from '@/components/features/dashboard/DashboardClient';

describe('Dashboard Page Integration', () => {
    it('renders dashboard with grid component', () => {
        render(<DashboardClient />);
        expect(screen.getByTestId('dashboard-grid')).toBeInTheDocument();
    });

    it('displays page header with title', () => {
        render(<DashboardClient />);
        // Check for "Overview" or scope label
        expect(screen.getByText('Overview')).toBeInTheDocument();
    });

    it('shows Customize button when not in edit mode', () => {
        render(<DashboardClient />);
        expect(screen.getByText('Customize')).toBeInTheDocument();
    });
});
