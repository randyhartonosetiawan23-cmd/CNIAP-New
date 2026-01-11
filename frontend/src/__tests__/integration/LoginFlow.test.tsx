import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LoginPage from '@/app/login/page';
import * as AuthContext from '@/context/AuthContext';

// Mock useRouter specifically for this test if needed, but global setup handles basic
import { useRouter } from 'next/navigation';

describe('Login Flow Integration', () => {
    const mockLogin = vi.fn();
    const mockSubmitMfa = vi.fn();
    const mockPush = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();

        // Setup Router Mock
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (useRouter as any).mockReturnValue({
            push: mockPush,
            replace: vi.fn(),
            prefetch: vi.fn(),
        });

        // Setup Auth Context Mock
        vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
            login: mockLogin,
            submitMfaCode: mockSubmitMfa,
            mfaChallenge: null, // Start with normal login
            user: null,
            loading: false,
            isAuthenticated: false,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);
    });

    it('renders login form correctly', () => {
        render(<LoginPage />);
        expect(screen.getByRole('textbox', { name: /username/i })).toBeInTheDocument(); // Input has label "Username" implicitly or by finding input
        // Since input might not have aria-label "Username", we search by placeholder or display text
        expect(screen.getByPlaceholderText('name@organization.com')).toBeInTheDocument();
        expect(screen.getByPlaceholderText('••••••••••••')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    });

    it('validates empty inputs', async () => {
        render(<LoginPage />);
        const submitBtn = screen.getByRole('button', { name: /sign in/i });

        fireEvent.click(submitBtn);

        // Should show validation error
        // Current implementation sets error state. 
        // We look for error message component.
        await waitFor(() => {
            expect(screen.getByText('Username is required')).toBeInTheDocument();
        });

        expect(mockLogin).not.toHaveBeenCalled();
    });

    it('submits credentials and handles success', async () => {
        render(<LoginPage />);

        fireEvent.change(screen.getByPlaceholderText('name@organization.com'), { target: { value: 'admin' } });
        fireEvent.change(screen.getByPlaceholderText('••••••••••••'), { target: { value: 'password123' } });

        fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

        await waitFor(() => {
            expect(mockLogin).toHaveBeenCalledWith('admin', 'password123');
        });
    });

    it('displays error description on failed login', async () => {
        mockLogin.mockRejectedValue(new Error('Invalid credentials'));

        render(<LoginPage />);

        fireEvent.change(screen.getByPlaceholderText('name@organization.com'), { target: { value: 'wrong' } });
        fireEvent.change(screen.getByPlaceholderText('••••••••••••'), { target: { value: 'wrong' } });

        fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

        await waitFor(() => {
            // "Invalid credentials" message from handleError logic
            expect(screen.getByText('Invalid credentials')).toBeInTheDocument();
        });
    });

    it('switches to MFA input when challenge is present', () => {
        vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
            login: mockLogin,
            submitMfaCode: mockSubmitMfa,
            mfaChallenge: { method: 'totp' }, // Active challenge
            user: null,
            loading: false,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

        render(<LoginPage />);

        expect(screen.getByText('Security Verification')).toBeInTheDocument();
        expect(screen.getByText('Enter the 6-digit code from your authenticator app')).toBeInTheDocument();

        // MFA inputs (6 digits)
        const inputs = screen.getAllByRole('textbox');
        // Might be tricky to find by role since inputMode="numeric"
        // But we have 6 copies.
        expect(inputs.length).toBeGreaterThanOrEqual(6);
    });
});
