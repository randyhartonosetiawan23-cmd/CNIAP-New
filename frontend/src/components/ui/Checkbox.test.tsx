import * as React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Checkbox } from './Checkbox';

describe('Checkbox Component', () => {
    it('renders without label correctly', () => {
        render(<Checkbox data-testid="basic-checkbox" />);
        // The underlying input checkbox has sr-only class but should be in document
        const inputElement = screen.getByRole('checkbox', { hidden: true });
        expect(inputElement).toBeInTheDocument();
    });

    it('renders with label and description', () => {
        render(<Checkbox label="Accept Terms" description="You must accept the terms" />);
        expect(screen.getByText('Accept Terms')).toBeInTheDocument();
        expect(screen.getByText('You must accept the terms')).toBeInTheDocument();
    });

    it('handles checked state and triggers onChange and onCheckedChange events', () => {
        const handleCheckedChange = vi.fn();
        const handleChange = vi.fn();

        render(<Checkbox
            data-testid="interactive-checkbox"
            onCheckedChange={handleCheckedChange}
            onChange={handleChange}
        />);

        const inputElement = screen.getByRole('checkbox', { hidden: true });

        // Initial state
        expect(inputElement).not.toBeChecked();

        // Click action
        fireEvent.click(inputElement);

        expect(handleChange).toHaveBeenCalled();
        expect(handleCheckedChange).toHaveBeenCalledWith(true);
    });

    it('reflects disabled state on input and label wrapper', () => {
        render(<Checkbox label="Disabled option" disabled />);

        const inputElement = screen.getByRole('checkbox', { hidden: true });
        expect(inputElement).toBeDisabled();

        const labelElement = screen.getByText('Disabled option').closest('label');
        expect(labelElement).toHaveClass('opacity-[0.5]', 'cursor-not-allowed');
    });

    it('applies sizings correctly', () => {
        const { container: containerSm } = render(<Checkbox size="sm" />);
        const labelSm = containerSm.querySelector('label');
        expect(labelSm).toHaveClass('gap-2'); // config.gap for sm

        const { container: containerLg } = render(<Checkbox size="lg" />);
        const labelLg = containerLg.querySelector('label');
        expect(labelLg).toHaveClass('gap-3'); // config.gap for lg
    });
});
