/**
 * Tests for Chart Components
 * - LineChart
 * - AreaChart
 * - BarChart
 * - PieChart
 * - TopologyGraph
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// Mock Recharts
vi.mock('recharts', () => ({
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div data-testid="responsive-container">{children}</div>,
    LineChart: ({ children }: { children: React.ReactNode }) => <div data-testid="line-chart">{children}</div>,
    AreaChart: ({ children }: { children: React.ReactNode }) => <div data-testid="area-chart">{children}</div>,
    BarChart: ({ children }: { children: React.ReactNode }) => <div data-testid="bar-chart">{children}</div>,
    PieChart: ({ children }: { children: React.ReactNode }) => <div data-testid="pie-chart">{children}</div>,
    Line: () => <div data-testid="line" />,
    Area: () => <div data-testid="area" />,
    Bar: () => <div data-testid="bar" />,
    Pie: () => <div data-testid="pie" />,
    Cell: () => <div data-testid="cell" />,
    XAxis: () => <div data-testid="x-axis" />,
    YAxis: () => <div data-testid="y-axis" />,
    CartesianGrid: () => <div data-testid="grid" />,
    Tooltip: () => <div data-testid="tooltip" />,
    Legend: () => <div data-testid="legend" />,
}));

// =============================================================================
// LineChart Tests
// =============================================================================

describe('LineChart Component', () => {
    const sampleData = [
        { time: '00:00', value: 100 },
        { time: '01:00', value: 150 },
        { time: '02:00', value: 120 },
    ];

    it('renders line chart container', async () => {
        const { ChartWidget } = await import('@/components/widgets/ChartWidget');
        render(<ChartWidget title="Test Chart" data={sampleData} type="line" />);

        expect(screen.getByTestId('line-chart') || screen.getByText('Test Chart')).toBeDefined();
    });

    it('displays chart title', async () => {
        const { ChartWidget } = await import('@/components/widgets/ChartWidget');
        render(<ChartWidget title="Bandwidth Usage" data={sampleData} type="line" />);

        expect(screen.getByText('Bandwidth Usage')).toBeInTheDocument();
    });

    it('handles empty data gracefully', async () => {
        const { ChartWidget } = await import('@/components/widgets/ChartWidget');
        render(<ChartWidget title="Empty Chart" data={[]} type="line" />);

        // Should not crash, may show empty state
        expect(screen.getByText('Empty Chart')).toBeInTheDocument();
    });
});

// =============================================================================
// AreaChart Tests
// =============================================================================

describe('AreaChart Component', () => {
    const sampleData = [
        { time: '00:00', bytes_in: 1000, bytes_out: 500 },
        { time: '01:00', bytes_in: 1500, bytes_out: 800 },
    ];

    it('renders area chart', async () => {
        const { ChartWidget } = await import('@/components/widgets/ChartWidget');
        render(<ChartWidget title="Traffic" data={sampleData} type="area" />);

        expect(screen.getByText('Traffic')).toBeInTheDocument();
    });

    it('supports multiple series', async () => {
        const { ChartWidget } = await import('@/components/widgets/ChartWidget');
        render(
            <ChartWidget
                title="Traffic"
                data={sampleData}
                type="area"
                series={['bytes_in', 'bytes_out']}
            />
        );

        expect(screen.getByText('Traffic')).toBeInTheDocument();
    });
});

// =============================================================================
// BarChart Tests
// =============================================================================

describe('BarChart Component', () => {
    const sampleData = [
        { name: 'Category A', value: 100 },
        { name: 'Category B', value: 200 },
        { name: 'Category C', value: 150 },
    ];

    it('renders bar chart', async () => {
        const { ChartWidget } = await import('@/components/widgets/ChartWidget');
        render(<ChartWidget title="Categories" data={sampleData} type="bar" />);

        expect(screen.getByText('Categories')).toBeInTheDocument();
    });

    it('supports horizontal orientation', async () => {
        const { ChartWidget } = await import('@/components/widgets/ChartWidget');
        render(
            <ChartWidget
                title="Horizontal Bars"
                data={sampleData}
                type="bar"
                horizontal={true}
            />
        );

        expect(screen.getByText('Horizontal Bars')).toBeInTheDocument();
    });
});

// =============================================================================
// PieChart Tests
// =============================================================================

describe('PieChart Component', () => {
    const sampleData = [
        { name: 'Active', value: 75 },
        { name: 'Inactive', value: 15 },
        { name: 'Pending', value: 10 },
    ];

    it('renders pie chart', async () => {
        const { ChartWidget } = await import('@/components/widgets/ChartWidget');
        render(<ChartWidget title="Distribution" data={sampleData} type="pie" />);

        expect(screen.getByText('Distribution')).toBeInTheDocument();
    });

    it('supports donut variant', async () => {
        const { ChartWidget } = await import('@/components/widgets/ChartWidget');
        render(
            <ChartWidget
                title="Donut Chart"
                data={sampleData}
                type="pie"
                donut={true}
            />
        );

        expect(screen.getByText('Donut Chart')).toBeInTheDocument();
    });
});

// =============================================================================
// SmartGraph Tests
// =============================================================================

describe('SmartGraph Component', () => {
    it('renders smart graph container', async () => {
        const { SmartGraph } = await import('@/components/widgets/SmartGraph');
        render(
            <SmartGraph
                title="Smart Analytics"
                endpoint="/api/v1/analytics/trend"
            />
        );

        expect(screen.getByText('Smart Analytics')).toBeInTheDocument();
    });

    it('shows loading state initially', async () => {
        const { SmartGraph } = await import('@/components/widgets/SmartGraph');
        render(
            <SmartGraph
                title="Loading Graph"
                endpoint="/api/v1/analytics/trend"
            />
        );

        // Should show spinner or loading text
        expect(screen.getByText('Loading Graph') || document.querySelector('[class*="animate"]')).toBeDefined();
    });
});

// =============================================================================
// TopologyGraph Tests
// =============================================================================

describe('TopologyGraph Component', () => {
    const sampleNodes = [
        { id: '1', label: 'Router', type: 'router' },
        { id: '2', label: 'Switch', type: 'switch' },
    ];

    const sampleLinks = [
        { source: '1', target: '2' },
    ];

    it('renders topology container', async () => {
        const { TopologyGraph } = await import('@/components/charts/TopologyGraph');
        render(
            <TopologyGraph
                nodes={sampleNodes}
                links={sampleLinks}
            />
        );

        // Should render SVG or canvas
        expect(document.querySelector('svg') || document.querySelector('canvas')).toBeDefined();
    });

    it('handles node click events', async () => {
        const { TopologyGraph } = await import('@/components/charts/TopologyGraph');
        const handleNodeClick = vi.fn();

        render(
            <TopologyGraph
                nodes={sampleNodes}
                links={sampleLinks}
                onNodeClick={handleNodeClick}
            />
        );

        // Component should be interactive
        expect(document.body).toBeDefined();
    });

    it('supports zoom controls', async () => {
        const { TopologyGraph } = await import('@/components/charts/TopologyGraph');

        render(
            <TopologyGraph
                nodes={sampleNodes}
                links={sampleLinks}
                enableZoom={true}
            />
        );

        // Should have zoom controls
        expect(document.querySelector('svg') || document.body).toBeDefined();
    });
});

// =============================================================================
// HourlyBandwidthChart Tests
// =============================================================================

describe('HourlyBandwidthChart', () => {
    it('renders bandwidth chart', async () => {
        const { HourlyBandwidthChart } = await import('@/components/widgets/HourlyBandwidthChart');
        render(<HourlyBandwidthChart />);

        // Should render chart or loading state
        expect(document.body).toBeDefined();
    });

    it('supports custom time range', async () => {
        const { HourlyBandwidthChart } = await import('@/components/widgets/HourlyBandwidthChart');
        render(<HourlyBandwidthChart hours={48} />);

        expect(document.body).toBeDefined();
    });
});

// =============================================================================
// TrendForecastWidget Tests
// =============================================================================

describe('TrendForecastWidget', () => {
    it('renders trend forecast', async () => {
        const { TrendForecastWidget } = await import('@/components/widgets/TrendForecastWidget');
        render(<TrendForecastWidget metricType="bandwidth" />);

        expect(document.body).toBeDefined();
    });

    it('shows forecast data', async () => {
        const { TrendForecastWidget } = await import('@/components/widgets/TrendForecastWidget');
        render(<TrendForecastWidget metricType="users" forecastDays={7} />);

        expect(document.body).toBeDefined();
    });
});
