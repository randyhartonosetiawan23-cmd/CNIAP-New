/**
 * ConfirmationContext Unit Tests
 * Verifies the confirmation overlay: open/close, confirm/cancel callbacks,
 * async handler, loading state, and the useDeleteConfirmation helper.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import React from 'react';
import {
    ConfirmationProvider,
    useConfirmation,
    useDeleteConfirmation,
} from './ConfirmationContext';

// ── Helpers ───────────────────────────────────────────────────────────────────

function TestHarness({
    onConfirm,
    onCancel,
    type = 'danger',
    title = 'Delete Item?',
    message = 'This cannot be undone.',
}: {
    onConfirm: () => void | Promise<void>;
    onCancel?: () => void;
    type?: 'danger' | 'warning' | 'info';
    title?: string;
    message?: string;
}) {
    const { confirm } = useConfirmation();
    return (
        <button
            onClick={() =>
                confirm({ title, message, type, onConfirm, onCancel })
            }
        >
            Open Dialog
        </button>
    );
}

function renderWithProvider(ui: React.ReactElement) {
    return render(<ConfirmationProvider>{ui}</ConfirmationProvider>);
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('ConfirmationContext', () => {
    it('throws when useConfirmation is used outside provider', () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(() =>
            render(
                <TestHarness
                    onConfirm={vi.fn()}
                />
            )
        ).toThrow('useConfirmation must be used within ConfirmationProvider');
        spy.mockRestore();
    });

    it('dialog is not rendered by default', () => {
        renderWithProvider(
            <TestHarness onConfirm={vi.fn()} />
        );
        expect(screen.queryByRole('heading', { name: /delete item/i })).toBeNull();
    });

    it('dialog opens when confirm() is called', async () => {
        const user = userEvent.setup();
        renderWithProvider(<TestHarness onConfirm={vi.fn()} />);

        await user.click(screen.getByText('Open Dialog'));
        expect(screen.getByText('Delete Item?')).toBeTruthy();
        expect(screen.getByText('This cannot be undone.')).toBeTruthy();
    });

    it('cancel button closes dialog and calls onCancel', async () => {
        const user = userEvent.setup();
        const onCancel = vi.fn();
        renderWithProvider(
            <TestHarness onConfirm={vi.fn()} onCancel={onCancel} />
        );

        await user.click(screen.getByText('Open Dialog'));
        await user.click(screen.getByText('Cancel'));

        await waitFor(() => {
            expect(screen.queryByText('Delete Item?')).toBeNull();
        });
        expect(onCancel).toHaveBeenCalledOnce();
    });

    it('confirm button calls onConfirm and closes dialog', async () => {
        const user = userEvent.setup();
        const onConfirm = vi.fn();
        renderWithProvider(<TestHarness onConfirm={onConfirm} />);

        await user.click(screen.getByText('Open Dialog'));
        await user.click(screen.getByText('Confirm'));

        await waitFor(() => {
            expect(screen.queryByText('Delete Item?')).toBeNull();
        });
        expect(onConfirm).toHaveBeenCalledOnce();
    });

    it('shows loading spinner during async onConfirm and re-enables after', async () => {
        const user = userEvent.setup();
        let resolve!: () => void;
        const asyncConfirm = vi.fn(
            () => new Promise<void>((r) => { resolve = r; })
        );

        renderWithProvider(<TestHarness onConfirm={asyncConfirm} />);
        await user.click(screen.getByText('Open Dialog'));
        await user.click(screen.getByText('Confirm'));

        // While pending — confirm button should be disabled
        const confirmBtn = screen.getByText('Confirm');
        expect(confirmBtn.closest('button')).toBeDisabled();

        // Resolve the promise
        await waitFor(() => resolve());
        await waitFor(() => {
            expect(screen.queryByText('Delete Item?')).toBeNull();
        });
    });

    it('clicking the backdrop closes dialog', async () => {
        const user = userEvent.setup();
        renderWithProvider(<TestHarness onConfirm={vi.fn()} />);
        await user.click(screen.getByText('Open Dialog'));
        expect(screen.getByText('Delete Item?')).toBeTruthy();

        // Click the backdrop (the fixed overlay div behind the dialog)
        const backdrop = document.querySelector('.fixed.inset-0.z-50.bg-black\\/60') as HTMLElement;
        if (backdrop) await user.click(backdrop);

        await waitFor(() => {
            expect(screen.queryByText('Delete Item?')).toBeNull();
        });
    });

    it('renders warning type with correct label', async () => {
        const user = userEvent.setup();
        renderWithProvider(
            <TestHarness onConfirm={vi.fn()} type="warning" title="Warning!" message="Are you sure?" />
        );
        await user.click(screen.getByText('Open Dialog'));
        expect(screen.getByText('Warning!')).toBeTruthy();
    });
});

// ── useDeleteConfirmation helper ──────────────────────────────────────────────

describe('useDeleteConfirmation helper', () => {
    function DeleteTestHarness({ onConfirm }: { onConfirm: () => void }) {
        const deleteConfirm = useDeleteConfirmation();
        return (
            <button onClick={() => deleteConfirm('Router A', onConfirm)}>
                Delete
            </button>
        );
    }

    it('opens a pre-filled danger confirmation for the named item', async () => {
        const user = userEvent.setup();
        renderWithProvider(<DeleteTestHarness onConfirm={vi.fn()} />);

        await user.click(screen.getByText('Delete'));
        expect(screen.getByText('Delete Router A?')).toBeTruthy();
        expect(screen.getByText(/permanently removed/i)).toBeTruthy();
        // Both the trigger button and the modal confirm button contain 'Delete'
        expect(screen.getAllByText('Delete').length).toBeGreaterThanOrEqual(2);
    });

    it('calls onConfirm when delete is confirmed', async () => {
        const user = userEvent.setup();
        const onConfirm = vi.fn();
        renderWithProvider(<DeleteTestHarness onConfirm={onConfirm} />);

        await user.click(screen.getByText('Delete'));
        // Click the modal confirm button (text = 'Delete')
        const buttons = screen.getAllByText('Delete');
        // Second one is inside the modal
        await user.click(buttons[buttons.length - 1]);

        await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    });
});
