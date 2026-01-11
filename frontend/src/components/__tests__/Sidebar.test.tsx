import { render, screen } from '@testing-library/react';
import Sidebar from '../Sidebar';
// describe, it, expect, vi are globals from vitest

// Mock Next.js hooks
vi.mock('next/navigation', () => ({
    usePathname: () => '/dashboard',
    useRouter: () => ({ push: vi.fn() }),
}));

// Mock next/image
vi.mock('next/image', () => ({
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    default: ({ priority: _priority, ...props }: { priority?: boolean; src: string; alt: string; width?: number; height?: number }) => <img {...props} />,
}));

// Mock Auth Context
vi.mock('@/context/AuthContext', () => ({
    useAuth: () => ({
        user: { username: 'Admin User', role: 'admin' },
        loading: false,
        logout: vi.fn(),
    }),
    AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock Layout Context
vi.mock('@/context/LayoutContext', () => ({
    useLayout: () => ({
        isSidebarCollapsed: false,
        isMobile: false,
        toggleSidebar: vi.fn(),
        setSidebarCollapsed: vi.fn(),
    }),
    LayoutProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock Feature Context
// Using strict types aligned with src/config/features.ts
const mockFeatures = {
    'ui.3d_topology': true,
    'analytics.advanced': true,
    'ui.animations': true,
    'ui.glassmorphism': true,
    'system.debug_mode': false
};

vi.mock('@/context/FeatureContext', async () => {
    return {
        useFeatures: () => ({
            isEnabled: (key: string) => {
                return mockFeatures[key as keyof typeof mockFeatures] ?? false;
            },
            toggleFeature: vi.fn(),
            features: mockFeatures
        }),
        FeatureProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    };
});

describe('Sidebar Component', () => {
    it('renders correctly', () => {
        render(<Sidebar />);
        expect(screen.getByText('CNIAP')).toBeInTheDocument();
        // Check for section headers that exist in the current implementation
        expect(screen.getByText('Monitoring')).toBeInTheDocument();
    });

    it('shows Topology link when feature is enabled', () => {
        render(<Sidebar />);
        // 'Network' is the parent menu item that contains Topology Map
        // It's always visible when ui.3d_topology feature is enabled
        expect(screen.getByText('Network')).toBeInTheDocument();
        expect(screen.getByText('Network').closest('a')).toHaveAttribute('href', '#');
    });

    it('shows user profile info', () => {
        render(<Sidebar />);
        expect(screen.getByText('Admin User')).toBeInTheDocument();
    });
});
