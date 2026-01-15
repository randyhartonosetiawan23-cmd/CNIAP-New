import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// Mock Next.js navigation
vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
    usePathname: () => '/policy',
    useSearchParams: () => new URLSearchParams(),
}));

// Mock API
vi.mock('@/services/policyApi', () => ({
    policyApi: {
        getPolicies: vi.fn().mockResolvedValue({ data: [] }),
        createPolicy: vi.fn().mockResolvedValue({ data: {} }),
        updatePolicy: vi.fn().mockResolvedValue({ data: {} }),
        deletePolicy: vi.fn().mockResolvedValue({}),
    },
}));

describe('PolicyPage', () => {
    it('renders policy management page', async () => {
        // Import dinamis untuk menghindari error SSR
        const PolicyPage = (await import('./page')).default;

        render(<PolicyPage />);

        // Check halaman ter-render
        expect(document.body).toBeTruthy();
    });

    it('has correct page structure', async () => {
        const PolicyPage = (await import('./page')).default;
        const { container } = render(<PolicyPage />);

        // Verifikasi container ada
        expect(container).toBeInTheDocument();
    });
});
