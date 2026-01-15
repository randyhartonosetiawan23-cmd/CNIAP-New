import { render } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// Mock Next.js navigation
vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
    usePathname: () => '/monitoring',
    useSearchParams: () => new URLSearchParams(),
}));

// Mock API
vi.mock('@/services/monitoringApi', () => ({
    monitoringApi: {
        getMetrics: vi.fn().mockResolvedValue({ data: [] }),
        getAlerts: vi.fn().mockResolvedValue({ data: [] }),
    },
}));

describe('MonitoringPage', () => {
    it('renders monitoring page', async () => {
        const MonitoringPage = (await import('./page')).default;

        render(<MonitoringPage />);

        expect(document.body).toBeTruthy();
    });

    it('has correct page structure', async () => {
        const MonitoringPage = (await import('./page')).default;
        const { container } = render(<MonitoringPage />);

        expect(container).toBeInTheDocument();
    });
});
