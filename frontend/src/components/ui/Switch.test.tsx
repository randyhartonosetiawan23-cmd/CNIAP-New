import * as React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Switch } from './Switch';

describe('Switch Component', () => {
    it('renders correctly in unchecked state', () => {
        render(<Switch checked={false} onCheckedChange={() => { }} />);
        const btnElement = screen.getByRole('switch');
        expect(btnElement).toBeInTheDocument();
        expect(btnElement).toHaveAttribute('aria-checked', 'false');
        // Unchecked styling
        expect(btnElement).toHaveClass('bg-surface-highlight');
    });

    it('renders correctly in checked state', () => {
        render(<Switch checked={true} onCheckedChange={() => { }} />);
        const btnElement = screen.getByRole('switch');
        expect(btnElement).toHaveAttribute('aria-checked', 'true');
        // Checked styling
        expect(btnElement).toHaveClass('bg-primary');
    });

    it('calls onCheckedChange when clicked', () => {
        const handleCheckedChange = vi.fn();
        render(<Switch checked={false} onCheckedChange={handleCheckedChange} />);

        const btnElement = screen.getByRole('switch');
        fireEvent.click(btnElement);

        expect(handleCheckedChange).toHaveBeenCalledWith(true);
    });

    it('does not call onCheckedChange when disabled', () => {
        const handleCheckedChange = vi.fn();
        render(<Switch checked={false} disabled onCheckedChange={handleCheckedChange} />);

        const btnElement = screen.getByRole('switch');
        expect(btnElement).toBeDisabled();
        expect(btnElement).toHaveClass('opacity-[0.5]', 'cursor-not-allowed');

        fireEvent.click(btnElement);
        expect(handleCheckedChange).not.toHaveBeenCalled();
    });
});
