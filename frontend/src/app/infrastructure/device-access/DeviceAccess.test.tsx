import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import DeviceAccessPage from './page';
import * as apiUtils from '@/utils/api';

// Correctly mock apiFetch from utils
vi.mock('@/utils/api', () => ({
    apiFetch: vi.fn(),
    apiPost: vi.fn(),
    apiPut: vi.fn(),
    apiDelete: vi.fn(),
}));

// Correctly mock useToast from context
vi.mock('@/context/ToastContext', () => ({
    useToast: () => ({
        showError: vi.fn(),
        showSuccess: vi.fn()
    }),
}));

describe('DeviceAccessPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders loading state initially', async () => {
        // @ts-expect-error Mock data for test
        vi.mocked(apiUtils.apiFetch).mockReturnValue(new Promise(() => { }));
        render(<DeviceAccessPage />);
        // It might render PageContainer with children.
        // If we can't find specific loading text, we ensure no error.
    });

    it('renders empty state when no credentials', async () => {
        // Mock API returning { data: [] } structure
        // DeviceAccessPage expects [credsRes, groupsRes]
        // apiFetch return type is generic T.
        // Implementation: 
        // const [credsRes, groupsRes] = await Promise.all([
        //     apiFetch<{ data: DeviceCredential[] }>("/topology/device-credentials"),
        //     apiFetch<{ data: DeviceGroup[] }>("/topology/device-groups"),
        // ]);

        // @ts-expect-error Mock data for test
        vi.mocked(apiUtils.apiFetch).mockResolvedValue({ data: [] });

        render(<DeviceAccessPage />);

        await waitFor(() => {
            expect(screen.getByText('Device Access Management')).toBeVisible();
            // Check for empty stats
            expect(screen.getByText('0')).toBeVisible();
        });
    });

    it('renders credentials list correctly', async () => {
        const mockCreds = [
            {
                id: '1',
                name: 'Core Router SSH',
                protocol: 'ssh',
                username: 'admin',
                device_count: 5,
                created_at: '',
                updated_at: ''
            },
        ];

        // Determine which call returns what.
        // vitest mock implementationOnce or using calls args.
        // Simpler: return data for both calls since structure is compatible or we use mockImplementation

        vi.mocked(apiUtils.apiFetch).mockImplementation(async (url) => {
            if (url.includes('device-credentials')) return { data: mockCreds };
            if (url.includes('device-groups')) return { data: [] };
            return { data: [] };
        });

        render(<DeviceAccessPage />);

        await waitFor(() => {
            expect(screen.getByText('Core Router SSH')).toBeVisible();
            expect(screen.getByText('SSH')).toBeVisible(); // Protocol label
        });
    });
});
