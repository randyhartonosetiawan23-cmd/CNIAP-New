import React from 'react';
import { render, screen } from '@testing-library/react';
import Sidebar from '@/components/Sidebar';
import * as AuthContext from '@/context/AuthContext';
import * as LayoutContext from '@/context/LayoutContext';
import * as FeatureContext from '@/context/FeatureContext';

// Mock Lucide icons to avoid rendering SVG issues
vi.mock('lucide-react', async () => {
    const actual = await vi.importActual('lucide-react');
    return {
        ...actual,
        // Mock specific icons if needed, or leave actual
    };
});

// Mock Next.js navigation
vi.mock('next/navigation', () => ({
    usePathname: () => '/dashboard',
    useRouter: () => ({
        push: vi.fn(),
        replace: vi.fn(),
        prefetch: vi.fn(),
    }),
}));

// Mock next/image
vi.mock('next/image', () => ({
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    default: ({ priority: _priority, ...props }: { priority?: boolean; src: string; alt: string;[key: string]: unknown }) => <img {...props} />,
}));

describe('App Integration Sanity', () => {
    beforeEach(() => {
        // Setup default mock values
        vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
            user: { username: 'testuser', role: 'admin' },
            logout: vi.fn(),
            isAuthenticated: true,
            login: vi.fn(),
        } as any); // eslint-disable-line @typescript-eslint/no-explicit-any

        vi.spyOn(LayoutContext, 'useLayout').mockReturnValue({
            isSidebarCollapsed: false,
            toggleSidebar: vi.fn(),
            isMobile: false,
        } as any); // eslint-disable-line @typescript-eslint/no-explicit-any

        vi.spyOn(FeatureContext, 'useFeatures').mockReturnValue({
            isEnabled: vi.fn().mockReturnValue(true),
        } as any); // eslint-disable-line @typescript-eslint/no-explicit-any
    });

    afterEach(() => {
        vi.clearAllMocks();
    });

    it('renders the Sidebar with Dashboard link', () => {
        render(<Sidebar />);

        // Check for main text items
        expect(screen.getByText('Dashboard')).toBeInTheDocument();
        expect(screen.getByText('Monitoring')).toBeInTheDocument();
        expect(screen.getByText('System')).toBeInTheDocument();

        // Check for user info
        expect(screen.getByText('testuser')).toBeInTheDocument();
        expect(screen.getByText('admin')).toBeInTheDocument(); // Role from mock
    });

    it('renders Sidebar in collapsed mode', () => {
        vi.spyOn(LayoutContext, 'useLayout').mockReturnValue({
            isSidebarCollapsed: true,
            toggleSidebar: vi.fn(),
            isMobile: false,
        } as any); // eslint-disable-line @typescript-eslint/no-explicit-any

        render(<Sidebar />);
        // In collapsed mode, text might be hidden or different based on logic
        // But the logo area and icons should be present.
        // We can check if the semantic nav is there
        const nav = screen.getByRole('navigation');
        expect(nav).toBeInTheDocument();
    });
});
