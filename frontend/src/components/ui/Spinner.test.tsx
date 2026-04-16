import * as React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Spinner } from './Spinner';

describe('Spinner Component', () => {
    it('renders correctly with default props', () => {
        const { container } = render(<Spinner />);
        // The lucide-react Loader2 component renders an SVG
        const svgElement = container.querySelector('svg');
        expect(svgElement).toBeInTheDocument();
        // Default size md should apply h-6 w-6
        expect(svgElement).toHaveClass('animate-spin', 'text-muted-foreground', 'h-6', 'w-6');
    });

    it('applies sizings correctly', () => {
        const { container: containerSm } = render(<Spinner size="sm" />);
        expect(containerSm.querySelector('svg')).toHaveClass('h-4', 'w-4');

        const { container: containerLg } = render(<Spinner size="lg" />);
        expect(containerLg.querySelector('svg')).toHaveClass('h-8', 'w-8');

        const { container: containerXl } = render(<Spinner size="xl" />);
        expect(containerXl.querySelector('svg')).toHaveClass('h-12', 'w-12');
    });

    it('merges custom className', () => {
        const { container } = render(<Spinner className="text-primary custom-spinner" />);
        const svgElement = container.querySelector('svg');
        expect(svgElement).toHaveClass('custom-spinner', 'text-primary');
        expect(svgElement).toHaveClass('animate-spin'); // Default class
    });
});
