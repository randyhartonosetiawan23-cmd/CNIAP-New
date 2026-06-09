/**
 * useConfirmAction — convenience wrapper around ConfirmationContext.
 *
 * Provides a single `confirmAction` function that opens the branded
 * confirmation dialog without requiring boilerplate on every call site.
 *
 * Usage:
 *   const { confirmAction, confirmDelete } = useConfirmAction();
 *
 *   // Generic:
 *   confirmAction({
 *     title: 'Are you sure?',
 *     message: 'This cannot be undone.',
 *     type: 'warning',
 *     onConfirm: async () => { await doSomething(); },
 *   });
 *
 *   // Delete shorthand:
 *   confirmDelete('Router A', async () => { await deleteRouter(id); });
 */

import React from 'react';
import { useConfirmation } from '@/context/ConfirmationContext';

interface ConfirmActionOptions {
    title: string;
    message: string;
    type?: 'danger' | 'warning' | 'info';
    confirmLabel?: string;
    cancelLabel?: string;
    onConfirm: () => void | Promise<void>;
    onCancel?: () => void;
}

export function useConfirmAction() {
    const { confirm } = useConfirmation();
    
    return React.useMemo(() => {
        const confirmAction = (options: ConfirmActionOptions) => {
            confirm({
                type: 'danger',
                ...options,
            });
        };

        const confirmDelete = (
            itemName: string,
            onConfirm: () => void | Promise<void>,
            extraMessage?: string
        ) => {
            confirm({
                title: `Delete ${itemName}?`,
                message: extraMessage ?? `This action cannot be undone. ${itemName} will be permanently removed.`,
                confirmLabel: 'Delete',
                type: 'danger',
                onConfirm,
            });
        };

        const confirmWarning = (
            title: string,
            message: string,
            onConfirm: () => void | Promise<void>,
            confirmLabel = 'Confirm'
        ) => {
            confirm({
                title,
                message,
                confirmLabel,
                type: 'warning',
                onConfirm,
            });
        };

        return { confirmAction, confirmDelete, confirmWarning };
    }, [confirm]);
}
