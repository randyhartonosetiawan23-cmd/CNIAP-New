import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Sidebar from '@/components/Sidebar';
import { usePathname } from 'next/navigation';

// Mock Router
vi.mock('next/navigation', () => ({
    usePathname: vi.fn(),
    useRouter: () => ({ push: vi.fn() }),
}));

// Mock Lucide icons to avoid render issues in test env? Usually fine.
// Mocking AuthContext if Sidebar uses it (likely for role visibility)
vi.mock('@/context/AuthContext', () => ({
    useAuth: () => ({ user: { role: 'admin' }, logout: vi.fn() }),
}));

describe('Sidebar Integration', () => {
    it('renders all main navigation items', () => {
        (usePathname as unknown as { mockReturnValue: () => void }).mockReturnValue('/dashboard');
        render(<Sidebar />);

        // Dashboard
        expect(screen.getByText('Dashboard')).toBeInTheDocument();

        // Operations
        expect(screen.getByText('Operations')).toBeInTheDocument();
        expect(screen.getByText('Security Ops')).toBeInTheDocument(); // New

        // Automation
        expect(screen.getByText('Automation')).toBeInTheDocument();
        expect(screen.getByText('Ansible Engine')).toBeInTheDocument(); // New

        // Intelligence
        expect(screen.getByText('Intelligence')).toBeInTheDocument();
        expect(screen.getByText('Traffic Analytics')).toBeInTheDocument();
    });

    it('highlights active route', () => {
        (usePathname as unknown as { mockReturnValue: () => void }).mockReturnValue('/automation/ansible');
        render(<Sidebar />);

        const activeLink = screen.getByText('Ansible Engine').closest('a');
        expect(activeLink).toHaveClass('bg-white/10'); // Assuming this class is used for active state
        // Or check unique property
    });
});
