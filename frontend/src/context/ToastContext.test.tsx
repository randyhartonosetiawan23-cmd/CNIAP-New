/**
 * ToastContext Unit Tests
 * Verifies user feedback mechanism: all toast types, auto-dismiss, manual dismiss.
 */
import { renderHook, act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import React from 'react';
import { ToastProvider, useToast } from './ToastContext';

// ── Wrapper ──────────────────────────────────────────────────────────────────

const wrapper = ({ children }: { children: React.ReactNode }) => (
    <ToastProvider>{children}</ToastProvider>
);

// ── useToast hook tests ───────────────────────────────────────────────────────

describe('useToast hook', () => {
    it('throws when used outside ToastProvider', () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(() => renderHook(() => useToast())).toThrow(
            'useToast must be used within a ToastProvider'
        );
        consoleError.mockRestore();
    });

    it('starts with an empty toasts array', () => {
        const { result } = renderHook(() => useToast(), { wrapper });
        expect(result.current.toasts).toHaveLength(0);
    });

    it('showSuccess adds a success toast', () => {
        const { result } = renderHook(() => useToast(), { wrapper });
        act(() => {
            result.current.showSuccess('Done!', 'Operation completed.');
        });
        expect(result.current.toasts).toHaveLength(1);
        expect(result.current.toasts[0].type).toBe('success');
        expect(result.current.toasts[0].title).toBe('Done!');
        expect(result.current.toasts[0].message).toBe('Operation completed.');
    });

    it('showError adds an error toast with longer duration and optional requestId', () => {
        const { result } = renderHook(() => useToast(), { wrapper });
        act(() => {
            result.current.showError('Error!', 'Something went wrong.', 'req-123');
        });
        const toast = result.current.toasts[0];
        expect(toast.type).toBe('error');
        expect(toast.duration).toBe(8000);
        expect(toast.requestId).toBe('req-123');
    });

    it('showWarning adds a warning toast', () => {
        const { result } = renderHook(() => useToast(), { wrapper });
        act(() => result.current.showWarning('Warning', 'Check this.'));
        expect(result.current.toasts[0].type).toBe('warning');
    });

    it('showInfo adds an info toast', () => {
        const { result } = renderHook(() => useToast(), { wrapper });
        act(() => result.current.showInfo('Info', 'For your attention.'));
        expect(result.current.toasts[0].type).toBe('info');
    });

    it('dismissToast removes a specific toast by ID', () => {
        const { result } = renderHook(() => useToast(), { wrapper });
        act(() => {
            result.current.showSuccess('A');
            result.current.showSuccess('B');
        });
        expect(result.current.toasts).toHaveLength(2);
        const idToRemove = result.current.toasts[0].id;
        act(() => result.current.dismissToast(idToRemove));
        expect(result.current.toasts).toHaveLength(1);
        expect(result.current.toasts[0].title).toBe('B');
    });

    it('auto-dismisses a toast after its duration', async () => {
        vi.useFakeTimers();
        const { result } = renderHook(() => useToast(), { wrapper });
        act(() => result.current.showToast({ type: 'info', title: 'Timed', duration: 1000 }));
        expect(result.current.toasts).toHaveLength(1);
        act(() => vi.advanceTimersByTime(1001));
        expect(result.current.toasts).toHaveLength(0);
        vi.useRealTimers();
    });

    it('does not auto-dismiss when duration is 0', async () => {
        vi.useFakeTimers();
        const { result } = renderHook(() => useToast(), { wrapper });
        act(() => result.current.showToast({ type: 'info', title: 'Persistent', duration: 0 }));
        act(() => vi.advanceTimersByTime(60000));
        expect(result.current.toasts).toHaveLength(1);
        vi.useRealTimers();
    });

    it('supports multiple simultaneous toasts', () => {
        const { result } = renderHook(() => useToast(), { wrapper });
        act(() => {
            result.current.showSuccess('First');
            result.current.showError('Second');
            result.current.showWarning('Third');
        });
        expect(result.current.toasts).toHaveLength(3);
    });
});

// ── Dismiss button integration ────────────────────────────────────────────────

describe('ToastContainer dismiss button', () => {
    it('clicking dismiss button removes the toast', async () => {
        const user = userEvent.setup();

        function TestComponent() {
            const { showSuccess } = useToast();
            return <button onClick={() => showSuccess('Hello', 'World')}>Fire</button>;
        }

        render(
            <ToastProvider>
                <TestComponent />
            </ToastProvider>
        );

        await user.click(screen.getByText('Fire'));
        expect(screen.getByText('Hello')).toBeTruthy();

        const dismissBtn = screen.getByRole('button', { name: 'Dismiss' });
        await user.click(dismissBtn);

        await waitFor(() => {
            expect(screen.queryByText('Hello')).toBeNull();
        });
    });
});
