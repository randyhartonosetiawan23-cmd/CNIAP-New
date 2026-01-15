
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { SystemAutomationWidget } from '@/components/widgets/SystemAutomationWidget';
import { vi } from 'vitest';

describe('SystemAutomationWidget', () => {
    beforeEach(() => {
        global.fetch = vi.fn();
        vi.clearAllMocks();
    });

    it('checks health on mount', async () => {
        (global.fetch as unknown as { mockResolvedValue: () => void }).mockResolvedValue({ ok: true });
        render(<SystemAutomationWidget />);

        await waitFor(() => {
            // Check for "Active" indicator which appears when scheduler_active is true
            // The text "Active" is present initially but might depend on state for styling.
            // Let's check if the fetch was called.
            expect(global.fetch).toHaveBeenCalledWith('/health');
        });
    });

    it('renders default status', () => {
        render(<SystemAutomationWidget />);
        expect(screen.getByText('System Automation')).toBeInTheDocument();
        expect(screen.getByText('Cleanup Tokens')).toBeInTheDocument();
    });
});
