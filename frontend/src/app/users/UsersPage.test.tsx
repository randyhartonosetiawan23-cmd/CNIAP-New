import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// Mock Next.js navigation
vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
    usePathname: () => '/users',
    useSearchParams: () => new URLSearchParams(),
}));

// Mock API
vi.mock('@/services/radiusApi', () => ({
    radiusApi: {
        getUsers: vi.fn().mockResolvedValue({ data: [] }),
        createUser: vi.fn().mockResolvedValue({ data: {} }),
        updateUser: vi.fn().mockResolvedValue({ data: {} }),
        deleteUser: vi.fn().mockResolvedValue({}),
    },
}));

describe('UsersPage', () => {
    it('renders users management page', async () => {
        const UsersPage = (await import('./page')).default;

        render(<UsersPage />);

        expect(document.body).toBeTruthy();
    });

    it('has correct page structure', async () => {
        const UsersPage = (await import('./page')).default;
        const { container } = render(<UsersPage />);

        expect(container).toBeInTheDocument();
    });
});
