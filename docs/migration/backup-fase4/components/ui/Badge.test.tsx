import * as React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Badge } from './Badge';

describe('Badge Component', () => {
    it('renders correctly with default variant', () => {
        render(<Badge>Default Badge</Badge>);
        const badge = screen.getByText('Default Badge');
        expect(badge).toBeInTheDocument();
        // default variant classes
        expect(badge).toHaveClass('bg-primary');
        expect(badge).toHaveClass('text-primary-foreground');
    });

    it('applies custom className', () => {
        render(<Badge className="custom-class">Custom Badge</Badge>);
        const badge = screen.getByText('Custom Badge');
        expect(badge).toHaveClass('custom-class');
    });

    it('renders secondary variant', () => {
        render(<Badge variant="secondary">Secondary Badge</Badge>);
        const badge = screen.getByText('Secondary Badge');
        expect(badge).toHaveClass('bg-secondary');
        expect(badge).toHaveClass('text-secondary-foreground');
    });

    it('renders destructive variant', () => {
        render(<Badge variant="destructive">Destructive Badge</Badge>);
        const badge = screen.getByText('Destructive Badge');
        expect(badge).toHaveClass('bg-destructive');
        expect(badge).toHaveClass('text-destructive-foreground');
    });

    it('renders success variant', () => {
        render(<Badge variant="success">Success Badge</Badge>);
        const badge = screen.getByText('Success Badge');
        expect(badge).toHaveClass('bg-[rgba(16,185,129,0.15)]');
        expect(badge).toHaveClass('text-emerald-500');
    });

    it('renders outline variant', () => {
        render(<Badge variant="outline">Outline Badge</Badge>);
        const badge = screen.getByText('Outline Badge');
        expect(badge).toHaveClass('text-foreground');
    });

    it('forwards HTML attributes', () => {
        render(<Badge data-testid="test-badge" id="my-badge">Badge</Badge>);
        const badge = screen.getByTestId('test-badge');
        expect(badge).toHaveAttribute('id', 'my-badge');
    });
});
