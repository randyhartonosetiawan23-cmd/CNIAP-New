import * as React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Alert, AlertTitle, AlertDescription } from './Alert';

describe('Alert Component', () => {
    it('renders default variant correctly', () => {
        const { container } = render(
            <Alert data-testid="alert-default">
                <AlertTitle>Default Title</AlertTitle>
                <AlertDescription>Default Description</AlertDescription>
            </Alert>
        );

        const alertElement = screen.getByTestId('alert-default');
        expect(alertElement).toBeInTheDocument();
        expect(alertElement).toHaveAttribute('role', 'alert');
        expect(alertElement).toHaveClass('bg-background', 'text-foreground');

        expect(screen.getByText('Default Title')).toBeInTheDocument();
        expect(screen.getByText('Default Description')).toBeInTheDocument();

        // Ensure icon is rendered (first generic SVG)
        expect(container.querySelector('svg')).toBeInTheDocument();
    });

    it('renders destructive variant correctly', () => {
        render(
            <Alert variant="destructive" data-testid="alert-destructive">
                <AlertTitle>Error</AlertTitle>
            </Alert>
        );

        const alertElement = screen.getByTestId('alert-destructive');
        expect(alertElement).toHaveClass('border-red-500/50', 'bg-red-500/10', 'text-red-200');
    });

    it('handles onClose callback when close button is clicked', () => {
        const handleClose = vi.fn();
        const { container } = render(
            <Alert onClose={handleClose}>
                <AlertTitle>Dismissible Alert</AlertTitle>
            </Alert>
        );

        // Find the button inside the Alert
        const closeBtn = container.querySelector('button');
        expect(closeBtn).toBeInTheDocument();

        fireEvent.click(closeBtn!);
        expect(handleClose).toHaveBeenCalledTimes(1);
    });

    it('does not render close button when onClose is absent', () => {
        const { container } = render(
            <Alert>
                <AlertTitle>Permanent Alert</AlertTitle>
            </Alert>
        );

        const closeBtn = container.querySelector('button');
        expect(closeBtn).not.toBeInTheDocument();
    });
});
