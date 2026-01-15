
import React from 'react';
import { render, screen } from '@testing-library/react';
import ListWidget from '@/components/widgets/ListWidget';
import { vi } from 'vitest';

const mockUseWidgetData = vi.fn();
vi.mock('@/hooks/useWidgetData', () => ({
    useWidgetData: () => mockUseWidgetData()
}));

describe('ListWidget', () => {
    const mockDef = { title: 'Top Users', id: 'list-1', type: 'list', config: {} };
    const mockInst = { i: 'list-1', w: 1, h: 1, x: 0, y: 0 };

    it('renders list items', () => {
        mockUseWidgetData.mockReturnValue({
            loading: false,
            data: [
                { username: 'user1', total_bytes: 1024 },
                { name: 'user2', value: 2048 }
            ],
            error: null
        });

        render(<ListWidget definition={mockDef as unknown as any} instance={mockInst as unknown as any} />);

        expect(screen.getByText('user1')).toBeInTheDocument();
        expect(screen.getByText('1 KB')).toBeInTheDocument();
        expect(screen.getByText('user2')).toBeInTheDocument();
    });

    it('renders empty state', () => {
        it('renders empty state', () => {
            mockUseWidgetData.mockReturnValue({ loading: false, data: [], error: null });
            render(<ListWidget definition={mockDef as unknown as any} instance={mockInst as unknown as any} />);
            expect(screen.getByText('No data available')).toBeInTheDocument();
        });
    });
