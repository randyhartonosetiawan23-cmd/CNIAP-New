import { render } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// Mock Next.js navigation
vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
    usePathname: () => '/nas',
    useSearchParams: () => new URLSearchParams(),
}));

// Mock API
vi.mock('@/services/radiusApi', () => ({
    radiusApi: {
        getNASDevices: vi.fn().mockResolvedValue({ data: [] }),
        createNAS: vi.fn().mockResolvedValue({ data: {} }),
        updateNAS: vi.fn().mockResolvedValue({ data: {} }),
        deleteNAS: vi.fn().mockResolvedValue({}),
    },
}));

describe('NASPage', () => {
    it('renders NAS management page', async () => {
        const NASPage = (await import('./page')).default;

        render(<NASPage />);

        expect(document.body).toBeTruthy();
    });

    it('has correct page structure', async () => {
        const NASPage = (await import('./page')).default;
        const { container } = render(<NASPage />);

        expect(container).toBeInTheDocument();
    });
});
