
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ActionCenter } from '@/components/widgets/ActionCenter';
import { vi } from 'vitest';

describe('ActionCenter', () => {
    const mockActions = [
        { id: '1', title: 'Fix DB', description: 'DB issue', severity: 'critical' as const, impact: 'High', type: 'remediation' as const }
    ];

    it('renders empty state', () => {
        render(<ActionCenter actions={[]} onExecute={vi.fn()} onDismiss={vi.fn()} />);
        expect(screen.getByText('All Systems Nominal')).toBeInTheDocument();
    });

    it('renders actions and handles clicks', () => {
        const onExec = vi.fn();
        const onDismiss = vi.fn();
        render(<ActionCenter actions={mockActions} onExecute={onExec} onDismiss={onDismiss} />);

        expect(screen.getByText('Fix DB')).toBeInTheDocument();

        fireEvent.click(screen.getByText('Execute Action'));
        expect(onExec).toHaveBeenCalledWith('1');

        fireEvent.click(screen.getByTitle('Dismiss'));
        expect(onDismiss).toHaveBeenCalledWith('1');
    });
});
