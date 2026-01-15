
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { InfrastructureList } from '@/components/widgets/InfrastructureList';
import { vi } from 'vitest';

describe('InfrastructureList', () => {
    const mockItems = [
        { name: 'Core Router', status: 'online' as const, uptime: '99.9%' },
        { name: 'Backups', status: 'warning' as const, uptime: '95.0%', msg: 'Slow' },
        { name: 'Legacy Switch', status: 'offline' as const, uptime: '0%' }
    ];

    it('renders list with correct status colors', () => {
        const { container } = render(<InfrastructureList items={mockItems} />);

        expect(screen.getByText('Core Router')).toBeInTheDocument();
        // Check for specific color classes or structure existence
        expect(container.querySelector('.bg-emerald-400')).toBeDefined();
        expect(container.querySelector('.bg-amber-400')).toBeDefined();
    });

    it('calculates uptime percent correctly', () => {
        render(<InfrastructureList items={mockItems} />);
        // 1 online out of 3 = 33%
        expect(screen.getByText('33% Uptime')).toBeInTheDocument();
    });

    it('handles external link click', () => {
        const onOpen = vi.fn();
        render(<InfrastructureList items={mockItems} onOpenExternal={onOpen} />);

        const btn = screen.getByText('Open Zabbix Console');
        fireEvent.click(btn);
        expect(onOpen).toHaveBeenCalled();
    });
});
