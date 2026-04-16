import * as React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tabs, TabsList, TabsTrigger, TabsContent } from './TabsRadix';

describe('Tabs Component (TabsRadix)', () => {
    it('renders tabs and handles content switching', async () => {
        render(
            <Tabs defaultValue="tab1" data-testid="tabs-root">
                <TabsList>
                    <TabsTrigger value="tab1">Tab 1</TabsTrigger>
                    <TabsTrigger value="tab2">Tab 2</TabsTrigger>
                </TabsList>
                <TabsContent value="tab1" data-testid="content-1">
                    Content for Tab 1
                </TabsContent>
                <TabsContent value="tab2" data-testid="content-2">
                    Content for Tab 2
                </TabsContent>
            </Tabs>
        );

        // Initial default state
        const tab1Trigger = screen.getByRole('tab', { name: 'Tab 1' });
        const tab2Trigger = screen.getByRole('tab', { name: 'Tab 2' });

        expect(tab1Trigger).toHaveAttribute('data-state', 'active');
        expect(tab2Trigger).toHaveAttribute('data-state', 'inactive');

        const content1 = screen.getByTestId('content-1');
        expect(content1).toBeInTheDocument();
        expect(content1).toHaveTextContent('Content for Tab 1');

        // Note: Radix usually hides inactive tabs entirely from DOM or hides them via attributes
        // The most accurate test without asserting Radix's internal DOM structure is ensuring
        // clicking the other tab switches the active state.
        // Using userEvent to correctly simulate all events Radix needs (pointer down, focus, click)
        const user = userEvent.setup();
        await user.click(tab2Trigger);

        await waitFor(() => {
            expect(tab1Trigger).toHaveAttribute('data-state', 'inactive');
            expect(tab2Trigger).toHaveAttribute('data-state', 'active');
        });

        const content2 = screen.getByTestId('content-2');
        expect(content2).toBeInTheDocument();
        expect(content2).toHaveTextContent('Content for Tab 2');
    });
});
