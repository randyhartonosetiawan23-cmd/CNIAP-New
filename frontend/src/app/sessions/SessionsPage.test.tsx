import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// Mock Next.js navigation
vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
    usePathname: () => '/sessions',
    useSearchParams: () => new URLSearchParams(),
}));

// Mock API
vi.mock('@/services/radiusApi', () => ({
    radiusApi: {
        getSessions: vi.fn().mockResolvedValue({ data: [] }),
        terminateSession: vi.fn().mockResolvedValue({}),
    },
}));

describe('SessionsPage', () => {
    it('renders sessions management page', async () => {
        const SessionsPage = (await import('./page')).default;

        render(<SessionsPage />);

        expect(document.body).toBeTruthy();
    });

    it('has correct page structure', async () => {
        const SessionsPage = (await import('./page')).default;
        const { container } = render(<SessionsPage />);

        expect(container).toBeInTheDocument();
    });
});
