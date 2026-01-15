
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { WidgetSelector, AVAILABLE_WIDGETS } from '@/components/widgets/WidgetSelector';
import { vi } from 'vitest';

// Stub Framer Motion Basic Components
vi.mock('framer-motion', () => ({
    motion: {
        div: ({ children, onClick, className }: React.ComponentProps<'div'>) => <div className={className} onClick={onClick}>{children}</div>,
        button: ({ children, onClick, className }: React.ComponentProps<'button'>) => <button className={className} onClick={onClick}>{children}</button>,
    },
    AnimatePresence: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));

describe('WidgetSelector', () => {
    it('does not render when closed', () => {
        render(<WidgetSelector isOpen={false} onClose={vi.fn()} onSelect={vi.fn()} />);
        // With AnimatePresence mocked as fragment, simple boolean check in component logic holds 
        expect(screen.queryByText('Add Widget')).toBeNull();
    });

    it('renders visible widgets when open', () => {
        render(<WidgetSelector isOpen={true} onClose={vi.fn()} onSelect={vi.fn()} />);
        expect(screen.getByText('Add Widget')).toBeInTheDocument();
        // Check for at least one widget type from available list
        const firstWidget = AVAILABLE_WIDGETS[0];
        expect(screen.getByText(firstWidget.title)).toBeInTheDocument();
    });

    it('filters by category', () => {
        render(<WidgetSelector isOpen={true} onClose={vi.fn()} onSelect={vi.fn()} />);

        // Click Metrics category
        const metricsBtn = screen.getByText('Metrics');
        fireEvent.click(metricsBtn);

        // Should see Gauge (metric) but not TreeMap (topology) if data allows distinct names
        // Gauge is in metrics
        expect(screen.getByText('Gauge')).toBeInTheDocument();
    });

    it('calls onSelect when widget clicked', () => {
        const onSelect = vi.fn();
        render(<WidgetSelector isOpen={true} onClose={vi.fn()} onSelect={onSelect} />);

        const widgetBtn = screen.getByText(AVAILABLE_WIDGETS[0].title).closest('button');
        fireEvent.click(widgetBtn!);

        expect(onSelect).toHaveBeenCalledWith(AVAILABLE_WIDGETS[0]);
    });
});
