
import { render, screen, fireEvent } from '@testing-library/react';
import SettingsPage from './page';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import '@testing-library/jest-dom';

// Mock Dependencies
vi.mock('@/context/AuthContext', () => ({
    useAuth: vi.fn(),
}));

vi.mock('@/context/ThemeContext', () => ({
    useTheme: vi.fn(),
    THEMES: [
        { id: 'midnight', name: 'Midnight', type: 'dark', colors: { bg: '#000', accent: '#fff' }, description: 'Dark theme' },
        { id: 'slate', name: 'Slate', type: 'light', colors: { bg: '#fff', accent: '#000' }, description: 'Light theme' },
    ],
}));

vi.mock('framer-motion', () => ({
    motion: {
        div: ({ children, className, onClick }: React.ComponentProps<'div'>) => <div className={className} onClick={onClick}>{children}</div>,
    },
    AnimatePresence: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));

vi.mock('@/components/settings/MfaSetupModal', () => ({
    default: ({ isOpen, mode }: { isOpen: boolean; mode: string }) => (
        isOpen ? <div data-testid="mfa-modal">{mode}</div> : null
    ),
}));

// Mock UI Components
vi.mock('@/components/ui/BentoCard', () => ({
    BentoCard: ({ title, children }: { title: string; children: React.ReactNode }) => (
        <div>
            <h2>{title}</h2>
            {children}
        </div>
    ),
}));

vi.mock('@/components/ui/BentoGrid', () => ({
    BentoGrid: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

describe('SettingsPage', () => {
    const mockSetTheme = vi.fn();
    const mockUser = {
        username: 'testadmin',
        email: 'admin@example.com',
        full_name: 'Test Admin',
        is_superuser: true,
        mfa_enabled: false,
    };

    beforeEach(() => {
        (useAuth as unknown as { mockReturnValue: () => void }).mockReturnValue({ user: mockUser });
        (useTheme as unknown as { mockReturnValue: () => void }).mockReturnValue({ theme: 'midnight', setTheme: mockSetTheme });
        vi.clearAllMocks();
    });

    it('renders all settings sections', () => {
        render(<SettingsPage />);
        expect(screen.getByText('Theme & Appearance')).toBeInTheDocument();
        expect(screen.getByText('Account Profile')).toBeInTheDocument();
        expect(screen.getByText('Security & Access')).toBeInTheDocument();
        expect(screen.getByText('Global Preferences')).toBeInTheDocument();

        // Admin only section
        expect(screen.getByText('System Configuration')).toBeInTheDocument();
    });

    it('displays user profile information', () => {
        render(<SettingsPage />);
        expect(screen.getByText('testadmin')).toBeInTheDocument();
        expect(screen.getByText('admin@example.com')).toBeInTheDocument();
        expect(screen.getByText('Test Admin')).toBeInTheDocument();
    });

    it('hides admin sections for non-superuser', () => {
        (useAuth as unknown as { mockReturnValue: () => void }).mockReturnValue({
            user: { ...mockUser, is_superuser: false }
        });
        render(<SettingsPage />);

        expect(screen.queryByText('System Configuration')).not.toBeInTheDocument();
        expect(screen.queryByText('Captive Portal')).not.toBeInTheDocument();
    });

    it('opens MFA setup modal when switch is toggled on', () => {
        render(<SettingsPage />);

        // Find the switch. Radix UI switch uses role="switch"
        const mfaSwitch = screen.getByRole('switch');
        fireEvent.click(mfaSwitch);

        expect(screen.getByTestId('mfa-modal')).toBeInTheDocument();
        expect(screen.getByText('setup')).toBeInTheDocument();
    });

    it('shows regenerate option when MFA is enabled', () => {
        (useAuth as unknown as { mockReturnValue: () => void }).mockReturnValue({
            user: { ...mockUser, mfa_enabled: true }
        });

        // Mock window.confirm
        const confirmSpy = vi.spyOn(window, 'confirm').mockImplementation(() => true);

        render(<SettingsPage />);

        expect(screen.getByText('Regenerate')).toBeInTheDocument();

        fireEvent.click(screen.getByText('Regenerate'));

        expect(confirmSpy).toHaveBeenCalled();
        expect(screen.getByTestId('mfa-modal')).toBeInTheDocument();
        expect(screen.getByText('regenerate')).toBeInTheDocument();
    });

    it('changes theme on click', () => {
        render(<SettingsPage />);

        const slateThemeBtn = screen.getByText('Slate');
        fireEvent.click(slateThemeBtn); // Need to find the button wrapping it.
        // The text is inside button -> div -> div...
        // Actually the button contains the text.

        // Let's target the button by text directly since it bubbles up or is clean text
        fireEvent.click(slateThemeBtn.closest('button')!);

        expect(mockSetTheme).toHaveBeenCalledWith('slate');
    });
});
