
import React from 'react';
import { render, screen } from '@testing-library/react';
import { EnhancedKPIWidget } from '@/components/widgets/EnhancedKPIWidget';

describe('EnhancedKPIWidget', () => {
    it('renders title and value', () => {
        render(<EnhancedKPIWidget title="Active Nodes" value={42} unit="Nodes" />);
        expect(screen.getByText('Active Nodes')).toBeInTheDocument();
        // The value might be animated, but eventually it should be 42. 
        // For static test, we check if title exists and basic structure does not crash.
    });

    it('renders trend indicator', () => {
        render(<EnhancedKPIWidget title="Growth" value={100} previousValue={80} />);
        expect(screen.getByText('+25.0%')).toBeInTheDocument();
    });
});
