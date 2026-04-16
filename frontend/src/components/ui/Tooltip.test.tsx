import * as React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TooltipProvider, InfoTooltip } from './Tooltip';

describe('Tooltip Component', () => {
    // InfoTooltip relies on TooltipProvider being around it (usually at app root),
    // so we wrap our tests with TooltipProvider.
    it('renders InfoTooltip correctly and reveals content on hover', async () => {
        render(
            <TooltipProvider>
                <InfoTooltip title="Helper Title" content="Detailed help text">
                    <button data-testid="trigger-btn">Hover Me</button>
                </InfoTooltip>
            </TooltipProvider>
        );

        const trigger = screen.getByTestId('trigger-btn');
        expect(trigger).toBeInTheDocument();

        // Content should not be visible initially
        expect(screen.queryByText('Helper Title')).not.toBeInTheDocument();

        // Radix Tooltip uses focus and pointer events
        fireEvent.mouseEnter(trigger);
        fireEvent.focus(trigger);

        // Radix tooltips require an act or async findBy because of delays/animations
        const titleElements = await screen.findAllByText('Helper Title');
        expect(titleElements.length).toBeGreaterThan(0);

        const contentElements = screen.getAllByText('Detailed help text');
        expect(contentElements.length).toBeGreaterThan(0);
    });

    it('renders a default trigger if no children are provided to InfoTooltip', () => {
        render(
            <TooltipProvider>
                <InfoTooltip title="Help?" />
            </TooltipProvider>
        );

        // The default fallback trigger is a span containing '?'
        const fallbackTrigger = screen.getByText('?');
        expect(fallbackTrigger).toBeInTheDocument();
        expect(fallbackTrigger.tagName).toBe('SPAN');
    });
});
