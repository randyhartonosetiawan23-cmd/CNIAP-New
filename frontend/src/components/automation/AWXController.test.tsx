/* eslint-disable @typescript-eslint/no-explicit-any */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import AWXController from '@/components/automation/AWXController';
import { awxApi } from '@/services/awxApi';
import { toast } from 'react-hot-toast';

// Mock dependencies
vi.mock('@/services/awxApi', () => ({
    awxApi: {
        listTemplates: vi.fn(),
        launchJob: vi.fn(),
        getJobStatus: vi.fn(),
        getJobStdout: vi.fn(),
    },
}));

vi.mock('@monaco-editor/react', () => ({
    default: ({ onChange }: any) => (
        // @ts-expect-error Mock props
        <textarea
            data-testid="monaco-editor"
            onChange={(e) => onChange(e.target.value)}
        />
    ),
}));

vi.mock('react-hot-toast', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

describe('AWXController Component', () => {
    const mockTemplates = [
        { id: 1, name: 'Backup Config', description: 'Daily Backup', playbook: 'backup.yml', ask_variables_on_launch: true, ask_limit_on_launch: true },
        { id: 2, name: 'Upgrade Firmware', description: '', playbook: 'upgrade.yml', ask_variables_on_launch: false, ask_limit_on_launch: false },
    ];

    beforeEach(() => {
        vi.clearAllMocks();
        (awxApi.listTemplates as any).mockResolvedValue(mockTemplates);
    });

    it('renders and lists templates', async () => {
        render(<AWXController />);

        expect(await screen.findByText('Backup Config')).toBeInTheDocument();
        expect(screen.getByText('Upgrade Firmware')).toBeInTheDocument();
        expect(screen.getByText('Available Templates')).toBeInTheDocument();
    });

    it('selects a template and enables launch configuration', async () => {
        render(<AWXController />);

        const template = await screen.findByText('Backup Config');
        fireEvent.click(template);

        expect(screen.getByText('Selected Template')).toBeInTheDocument();
        // Check if template name appears in configuration area
        const templateNames = screen.getAllByText('Backup Config');
        expect(templateNames.length).toBeGreaterThan(1); // One in list, one in config
    });

    it('launches a job successfully', async () => {
        (awxApi.launchJob as any).mockResolvedValue({ job_id: 101, status: 'pending' });
        (awxApi.getJobStatus as any).mockResolvedValue({ job_id: 101, status: 'running' });

        render(<AWXController />);

        fireEvent.click(await screen.findByText('Backup Config'));

        const launchBtn = screen.getByText('Launch Job');
        fireEvent.click(launchBtn);

        await waitFor(() => {
            expect(awxApi.launchJob).toHaveBeenCalledWith(1, {});
            expect(toast.success).toHaveBeenCalledWith('Job launched: ID 101');
        });
    });

    it('handles JSON parsing errors in variables', async () => {
        render(<AWXController />);
        fireEvent.click(await screen.findByText('Backup Config'));

        const editor = screen.getByTestId('monaco-editor');
        fireEvent.change(editor, { target: { value: '{ invalid json }' } });

        fireEvent.click(screen.getByText('Launch Job'));

        expect(toast.error).toHaveBeenCalledWith('Invalid JSON variables');
        expect(awxApi.launchJob).not.toHaveBeenCalled();
    });

    it('polls for job status and updates output', async () => {
        (awxApi.launchJob as any).mockResolvedValue({ job_id: 102, status: 'pending' });

        // Sequence of status checks
        const getStatusMock = awxApi.getJobStatus as any;
        getStatusMock
            .mockResolvedValueOnce({ job_id: 102, status: 'running', can_view_stdout: false })
            .mockResolvedValueOnce({ job_id: 102, status: 'successful', can_view_stdout: true });

        (awxApi.getJobStdout as any).mockResolvedValue({ job_id: 102, stdout: 'PLAY [Backup] ***\nTASK [Gather Facts] ok' });

        render(<AWXController />);
        fireEvent.click(await screen.findByText('Backup Config'));
        fireEvent.click(screen.getByText('Launch Job'));

        // Wait for polling to complete
        await waitFor(() => {
            expect(awxApi.getJobStdout).toHaveBeenCalledWith(102);
        }, { timeout: 3000 });

        expect(await screen.findByText(/PLAY \[Backup\]/)).toBeInTheDocument();
    });
});
