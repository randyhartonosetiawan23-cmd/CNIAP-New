
import { render, screen, waitFor } from '@testing-library/react';
import AnalyticsPage from './page';
import { apiFetch } from '@/utils/api';
import '@testing-library/jest-dom';
import { type Mock } from 'vitest';

vi.mock('framer-motion', () => ({
    motion: {
        div: ({ children, className }: React.PropsWithChildren<{ className?: string }>) => <div className={className}>{children}</div>,
    },
    AnimatePresence: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));

// 1. Mock API
vi.mock('@/utils/api', () => ({
    apiFetch: vi.fn(),
}));

// 2. Mock Charts (Lazy Loaded)
// Since they are lazy loaded, we might need a Suspense boundary in test or allow them to suspend.
// Ideally, we mock the module that exports them.
vi.mock('@/components/charts', () => ({
    DonutChart: () => <div data-testid="donut-chart" />,
    HorizontalBarChart: () => <div data-testid="bar-chart" />,
    SunburstChart: ({ data }: { data: unknown }) => <div data-testid="sunburst-chart">{JSON.stringify(data)}</div>,
    BarRaceChart: () => <div data-testid="bar-race-chart" />,
    CalendarHeatmap: () => <div data-testid="calendar-chart" />,
    TimelineChart: () => <div data-testid="timeline-chart" />,
    NetworkGraph: () => <div data-testid="network-graph" />,
}));

vi.mock('@/components/charts/LiquidFillChart', () => ({
    LiquidFillChart: ({ title, value }: { title: string; value: number }) => <div data-testid="liquid-chart">{title}: {value}</div>,
}));

// 3. Mock Widgets to avoid internal fetching/complexity
vi.mock('@/components/widgets/HourlyBandwidthChart', () => ({ HourlyBandwidthChart: () => <div data-testid="widget-bandwidth" /> }));
vi.mock('@/components/widgets/DailySummaryWidget', () => ({ DailySummaryWidget: () => <div data-testid="widget-daily" /> }));
vi.mock('@/components/widgets/TopTalkersWidget', () => ({ TopTalkersWidget: () => <div data-testid="widget-talkers" /> }));
vi.mock('@/components/widgets/TopWebsitesWidget', () => ({ TopWebsitesWidget: () => <div data-testid="widget-websites" /> }));
vi.mock('@/components/widgets/AnomalyAlertWidget', () => ({ AnomalyAlertWidget: () => <div data-testid="widget-anomaly" /> }));
vi.mock('@/components/widgets/TrendForecastWidget', () => ({ TrendForecastWidget: () => <div data-testid="widget-forecast" /> }));
vi.mock('@/components/widgets/SystemAutomationWidget', () => ({ SystemAutomationWidget: () => <div data-testid="widget-automation" /> }));
vi.mock('@/components/widgets/WidgetSelector', () => ({ WidgetSelector: () => <div data-testid="widget-selector" /> }));

describe('AnalyticsPage', () => {
    const mockStats = {
        active_users: 1234,
        total_aps: 50,
        total_servers: 20,
        uptime_percent: 99.9,
    };

    beforeEach(() => {
        vi.clearAllMocks();
        // Setup default mock responses for Promise.all
        (apiFetch as unknown as Mock).mockImplementation((url: string) => {
            if (url.includes('/dashboard/stats')) return Promise.resolve(mockStats);
            if (url.includes('/protocols')) return Promise.resolve({ protocols: [{ name: 'HTTP', value: 100 }] });
            if (url.includes('/destinations')) return Promise.resolve({ destinations: [{ name: 'Google', value: 500 }] });
            if (url.includes('/top-talkers')) return Promise.resolve({ talkers: [{ username: 'alice', total_bytes: 1024 * 1024 * 10 }] }); // 10MB
            if (url.includes('/daily')) return Promise.resolve({ data: [] });
            if (url.includes('/audit/logs')) return Promise.resolve({ logs: [] });
            if (url.includes('/topology/visual')) return Promise.resolve({ nodes: [], edges: [] });
            if (url.includes('/monitoring/system/metrics')) return Promise.resolve({ cpu: 45, memory: 60, disk: 30 });
            return Promise.resolve({});
        });
    });

    it('renders loading state initially', async () => {
        // Mock a slow response
        (apiFetch as unknown as Mock).mockImplementation(() => new Promise(() => { }));
        render(<AnalyticsPage />);
        expect(screen.getByText('Loading analytics data...')).toBeInTheDocument();

        // Cleanup to avoid hanging test? 
        // Actually, we should just let verify it renders.
        // But for other tests we need to resolve.
    });

    it('renders dashboard with fetched data', async () => {
        render(<AnalyticsPage />);

        // Wait for stats to appear (Cards)
        await waitFor(() => {
            expect(screen.getByText('1,234')).toBeInTheDocument(); // Active Users
        });

        expect(screen.getByText('50')).toBeInTheDocument(); // APs
        expect(screen.getByText('99.9%')).toBeInTheDocument(); // Uptime

        // Check Widgets/Charts Rendered
        expect(screen.getByTestId('donut-chart')).toBeInTheDocument();
        expect(screen.getByTestId('sunburst-chart')).toBeInTheDocument();
        expect(screen.getByTestId('widget-bandwidth')).toBeInTheDocument();

        // Check System Metrics
        expect(screen.getByText('CPU: 45')).toBeInTheDocument();
    });

    it('handles data processing for Sunburst', async () => {
        render(<AnalyticsPage />);
        await waitFor(() => {
            const sunburst = screen.getByTestId('sunburst-chart');
            // Alice starts with A, so Group A
            expect(sunburst).toHaveTextContent('Group A');
            expect(sunburst).toHaveTextContent('alice');
        });
    });
});
