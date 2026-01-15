
import React from 'react';
import { render, screen } from '@testing-library/react';
import { SmartGraph } from '@/components/widgets/SmartGraph';
import { vi } from 'vitest';

// Mock ECharts
vi.mock('echarts-for-react', () => ({
    default: () => <div data-testid="echarts-react" />
}));

describe('SmartGraph', () => {
    const defaultProps = {
        title: 'AI Network Graph',
        options: { series: [] },
        height: '300px'
    };

    it('renders title and chart', () => {
        render(<SmartGraph {...defaultProps} />);
        expect(screen.getByText('AI Network Graph')).toBeInTheDocument();
        expect(screen.getByTestId('echarts-react')).toBeInTheDocument();
    });

    it('renders AI Badge when context is provided', () => {
        render(<SmartGraph {...defaultProps} aiContext={{
            anomalyDetected: true,
            message: 'High Latency Detected',
            level: 'critical',
            confidence: 98
        }} />);

        expect(screen.getByText('98% AI Confidence')).toBeInTheDocument();
        expect(screen.getByText('High Latency Detected')).toBeInTheDocument();
    });

    it('shows refresh button when onRefresh provided', () => {
        const onRefresh = vi.fn();
        render(<SmartGraph {...defaultProps} onRefresh={onRefresh} />);
        const btn = screen.getByRole('button');
        btn.click();
        expect(onRefresh).toHaveBeenCalled();
    });
});
