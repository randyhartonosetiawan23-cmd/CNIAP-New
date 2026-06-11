import * as React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from './Card';

describe('Card Components', () => {
    it('renders a complete Card structure correctly', () => {
        render(
            <Card data-testid="card">
                <CardHeader data-testid="card-header">
                    <CardTitle>Card Title</CardTitle>
                    <CardDescription>Card Description</CardDescription>
                </CardHeader>
                <CardContent data-testid="card-content">
                    Main Content
                </CardContent>
                <CardFooter data-testid="card-footer">
                    Footer Content
                </CardFooter>
            </Card>
        );

        // Assert existence
        expect(screen.getByTestId('card')).toBeInTheDocument();
        expect(screen.getByTestId('card-header')).toBeInTheDocument();
        expect(screen.getByText('Card Title')).toBeInTheDocument();
        expect(screen.getByText('Card Description')).toBeInTheDocument();
        expect(screen.getByTestId('card-content')).toHaveTextContent('Main Content');
        expect(screen.getByTestId('card-footer')).toHaveTextContent('Footer Content');

        // Assert basic default classes for the wrapper Card
        const card = screen.getByTestId('card');
        expect(card).toHaveClass('border-zinc-800', 'bg-zinc-950', 'text-zinc-100');
    });

    it('allows custom classNames to be merged', () => {
        render(<CardTitle className="text-red-500">Custom Title</CardTitle>);
        const title = screen.getByText('Custom Title');
        expect(title).toHaveClass('text-red-500');
    });

    it('forwards refs correctly', () => {
        const ref = React.createRef<HTMLDivElement>();
        render(<Card ref={ref}>Ref Card</Card>);
        expect(ref.current).not.toBeNull();
        expect(ref.current?.textContent).toBe('Ref Card');
    });
});
