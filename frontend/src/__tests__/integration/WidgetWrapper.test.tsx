import React from 'react';
import { render, screen } from '@testing-library/react';
import { EnterpriseWidgetWrapper } from '@/components/dashboard/core/EnterpriseWidgetWrapper';

describe('EnterpriseWidgetWrapper', () => {
    it('renders title correctly', () => {
        render(
            <EnterpriseWidgetWrapper state="IDLE" title="Test Widget">
                <div>Content</div>
            </EnterpriseWidgetWrapper>
        );
        expect(screen.getByText('Test Widget')).toBeInTheDocument();
    });

    it('shows loading spinner when state is LOADING', () => {
        render(
            <EnterpriseWidgetWrapper state="LOADING" title="Loading Widget">
                {null}
            </EnterpriseWidgetWrapper>
        );
        // Loading state should have spinner
        const spinner = document.querySelector('.animate-spin');
        expect(spinner).toBeInTheDocument();
    });

    it('shows error overlay when state is ERROR', () => {
        const mockRetry = vi.fn();
        render(
            <EnterpriseWidgetWrapper state="ERROR" title="Error Widget" onRetry={mockRetry}>
                <div>Content</div>
            </EnterpriseWidgetWrapper>
        );
        expect(screen.getByText('Widget Unavailable')).toBeInTheDocument();
        expect(screen.getByText('Retry Connection')).toBeInTheDocument();
    });

    it('shows empty state when state is EMPTY', () => {
        render(
            <EnterpriseWidgetWrapper state="EMPTY" title="Empty Widget">
                <div>Content</div>
            </EnterpriseWidgetWrapper>
        );
        expect(screen.getByText('No data available for this range')).toBeInTheDocument();
    });

    it('shows stale indicator when state is STALE', () => {
        render(
            <EnterpriseWidgetWrapper state="STALE" title="Stale Widget">
                <div>Content</div>
            </EnterpriseWidgetWrapper>
        );
        expect(screen.getByText('Stale')).toBeInTheDocument();
    });

    it('shows degraded indicator when state is DEGRADED', () => {
        render(
            <EnterpriseWidgetWrapper state="DEGRADED" title="Degraded Widget">
                <div>Content</div>
            </EnterpriseWidgetWrapper>
        );
        expect(screen.getByText('Degraded')).toBeInTheDocument();
    });

    it('displays last updated time when provided', () => {
        const testDate = new Date('2026-01-08T12:30:00');
        render(
            <EnterpriseWidgetWrapper state="IDLE" title="Timed Widget" lastUpdated={testDate}>
                <div>Content</div>
            </EnterpriseWidgetWrapper>
        );
        // Time format depends on locale, just check it's rendered
        expect(screen.getByText(/12:30/)).toBeInTheDocument();
    });

    it('renders children correctly in IDLE state', () => {
        render(
            <EnterpriseWidgetWrapper state="IDLE" title="Content Widget">
                <p data-testid="child-content">Child Content</p>
            </EnterpriseWidgetWrapper>
        );
        expect(screen.getByTestId('child-content')).toBeInTheDocument();
    });
});
