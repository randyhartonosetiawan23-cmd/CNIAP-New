
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MfaSetupModal from './MfaSetupModal';
import { useAuth } from '@/context/AuthContext';
import { apiPost } from '@/utils/api';
import '@testing-library/jest-dom';

// Mock Dependencies
vi.mock('@/context/AuthContext', () => ({
    useAuth: vi.fn(),
}));

vi.mock('@/utils/api', () => ({
    apiPost: vi.fn(),
}));

vi.mock('qrcode.react', () => ({
    QRCodeSVG: () => <div data-testid="qr-code" />,
}));

describe('MfaSetupModal', () => {
    const mockValidateSession = vi.fn();
    const mockOnClose = vi.fn();
    const mockOnSuccess = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        (useAuth as unknown as { mockReturnValue: () => void }).mockReturnValue({ validateSession: mockValidateSession });
    });

    it('does not render when isOpen is false', () => {
        render(<MfaSetupModal isOpen={false} onClose={mockOnClose} onSuccess={mockOnSuccess} />);
        expect(screen.queryByText('Setup 2-Step Verification')).not.toBeInTheDocument();
    });

    it('renders intro step when opened', () => {
        render(<MfaSetupModal isOpen={true} onClose={mockOnClose} onSuccess={mockOnSuccess} />);
        expect(screen.getByText('Setup 2-Step Verification')).toBeInTheDocument();
        expect(screen.getByText('Get Started')).toBeInTheDocument();
    });

    it('flows through password verification to scan step', async () => {
        // Mock API responses
        (apiPost as unknown as { mockImplementation: () => void }).mockImplementation((url: string) => {
            if (url === '/auth/verify-password') return Promise.resolve({ success: true });
            if (url === '/auth/mfa/setup') return Promise.resolve({ secret: 'SECRET123', qr_uri: 'otpauth://...' });
            return Promise.reject(new Error('Unknown URL'));
        });

        render(<MfaSetupModal isOpen={true} onClose={mockOnClose} onSuccess={mockOnSuccess} />);

        // 1. Intro -> Password
        fireEvent.click(screen.getByText('Get Started'));
        expect(screen.getByPlaceholderText('Current Password')).toBeInTheDocument();

        // 2. Enter Password -> Verify
        fireEvent.change(screen.getByPlaceholderText('Current Password'), { target: { value: 'password123' } });
        fireEvent.click(screen.getByText('Verify'));

        // 3. Wait for Scan Step (QR Code)
        await waitFor(() => {
            expect(screen.getByTestId('qr-code')).toBeInTheDocument();
        });
        expect(apiPost).toHaveBeenCalledWith('/auth/verify-password', expect.any(Object));
        expect(apiPost).toHaveBeenCalledWith('/auth/mfa/setup', {});
    });

    it('completes setup on valid OTP', async () => {
        // Setup initial state directly ideally, but since we can't export state, we flow through
        (apiPost as unknown as { mockImplementation: () => void }).mockImplementation((url: string) => {
            if (url === '/auth/verify-password') return Promise.resolve({ success: true });
            if (url === '/auth/mfa/setup') return Promise.resolve({ secret: 'ABC', qr_uri: 'test' });
            if (url === '/auth/mfa/enable') return Promise.resolve({ success: true });
            if (url === '/auth/mfa/recovery-codes') return Promise.resolve({ recovery_codes: ['CODE1', 'CODE2'] });
            return Promise.reject(new Error('Unknown URL' + url));
        });

        render(<MfaSetupModal isOpen={true} onClose={mockOnClose} onSuccess={mockOnSuccess} />);

        // Fast forward to Scan (relying on previous test logic but repeating for clarity/isolation)
        fireEvent.click(screen.getByText('Get Started'));
        fireEvent.change(screen.getByPlaceholderText('Current Password'), { target: { value: 'pw' } });
        fireEvent.click(screen.getByText('Verify'));
        await waitFor(() => screen.getByTestId('qr-code'));

        // 4. Enter OTP
        const otpInput = screen.getByPlaceholderText('000000');
        fireEvent.change(otpInput, { target: { value: '123456' } });

        // Wait for input to be processed (controlled component)

        // 5. Submit
        fireEvent.click(screen.getByText(/Scan the QR code & Enable/));

        // 6. Verify Success / Backup Step
        await waitFor(() => {
            expect(screen.getByText('✓ MFA Enabled Successfully')).toBeInTheDocument();
            expect(screen.getByText('CODE1')).toBeInTheDocument();
        });

        expect(mockValidateSession).toHaveBeenCalled();

        // 7. Close
        fireEvent.click(screen.getByText('Done'));
        expect(onSuccess).toHaveBeenCalled();
        expect(mockOnClose).toHaveBeenCalled();
    });

    it('shows error on invalid password', async () => {
        (apiPost as unknown as { mockRejectedValueOnce: () => void }).mockRejectedValueOnce(new Error('Invalid password'));

        render(<MfaSetupModal isOpen={true} onClose={mockOnClose} onSuccess={mockOnSuccess} />);

        fireEvent.click(screen.getByText('Get Started'));
        fireEvent.change(screen.getByPlaceholderText('Current Password'), { target: { value: 'wrong' } });
        fireEvent.click(screen.getByText('Verify'));

        await waitFor(() => {
            expect(screen.getByText('Invalid password')).toBeInTheDocument();
        });
    });
});
