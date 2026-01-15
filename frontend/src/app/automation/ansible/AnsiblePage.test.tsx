import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect } from 'vitest';
import AnsiblePage from '@/app/automation/ansible/page';
import { ansibleApi } from '@/services/ansibleApi';

// Mocks
vi.mock('@/services/ansibleApi', () => ({
    ansibleApi: {
        getStatus: vi.fn(),
    },
}));

vi.mock('@/components/automation/PlaybookRunner', () => ({
    default: () => <div data-testid="playbook-runner">Playbook Runner Component</div>,
    FirmwareUpgradeWidget: () => <div data-testid="firmware-widget">Firmware Widget</div>,
}));

vi.mock('@/components/automation/AWXController', () => ({
    default: () => <div data-testid="awx-controller">AWX Controller Component</div>,
}));

vi.mock('@/components/ui/BentoCard', () => ({
    default: ({ title, children }: React.PropsWithChildren<{ title: string }>) => <div><h2>{title}</h2>{children}</div>
}));

describe('AnsiblePage Integration', () => {
    it('renders page layout and checks engine status', async () => {
        (ansibleApi.getStatus as unknown as { mockResolvedValue: () => void }).mockResolvedValue({ available: true, message: 'Ready' });

        render(<AnsiblePage />);

        expect(screen.getByText('Automation Engine')).toBeInTheDocument();
        expect(await screen.findByText('Engine Status')).toBeInTheDocument();
        expect(screen.getByText('Ready')).toBeInTheDocument();
    });

    it('handles offline engine status', async () => {
        (ansibleApi.getStatus as unknown as { mockRejectedValue: () => void }).mockRejectedValue(new Error('Network Error'));

        render(<AnsiblePage />);

        expect(await screen.findByText('API Unreachable')).toBeInTheDocument();
    });

    it('switches between Local Engine and AWX Controller tabs', async () => {
        (ansibleApi.getStatus as unknown as { mockResolvedValue: () => void }).mockResolvedValue({ available: true, message: 'Ready' });

        render(<AnsiblePage />);

        // Default tab is Local
        expect(screen.getByTestId('playbook-runner')).toBeInTheDocument();
        expect(screen.queryByTestId('awx-controller')).not.toBeInTheDocument();

        // Switch to AWX
        const awxTab = screen.getByText('AWX Controller');
        fireEvent.click(awxTab);

        // Wait for tab switch animation/render
        await waitFor(() => {
            expect(screen.getByTestId('awx-controller')).toBeVisible();
        });

        // Switch back
        const localTab = screen.getByText('Local Engine');
        fireEvent.click(localTab);

        await waitFor(() => {
            expect(screen.getByTestId('playbook-runner')).toBeVisible();
        });
    });
});
