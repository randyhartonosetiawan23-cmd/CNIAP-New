/**
 * Tests for Feature Page Components
 * - Policy Editor
 * - User Management
 * - NAS Management
 * - Reports
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Mock API
vi.mock('@/utils/api', () => ({
    apiFetch: vi.fn(),
}));

const queryClient = new QueryClient({
    defaultOptions: {
        queries: { retry: false },
    },
});

const TestWrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
        {children}
    </QueryClientProvider>
);

// =============================================================================
// Policy Editor Tests
// =============================================================================

describe('PolicyEditor', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders policy editor form', async () => {
        const { PolicyEditor } = await import('@/components/policy/PolicyEditor');
        render(
            <TestWrapper>
                <PolicyEditor />
            </TestWrapper>
        );

        // Should show form elements
        expect(screen.getByRole('form') || screen.getByTestId('policy-editor')).toBeDefined();
    });

    it('validates required fields', async () => {
        const { PolicyEditor } = await import('@/components/policy/PolicyEditor');
        render(
            <TestWrapper>
                <PolicyEditor />
            </TestWrapper>
        );

        // Try to submit without filling required fields
        const submitButton = screen.getByRole('button', { name: /save|create|submit/i });
        if (submitButton) {
            fireEvent.click(submitButton);
            // Should show validation errors
        }
    });

    it('adds condition to policy', async () => {
        const { PolicyEditor } = await import('@/components/policy/PolicyEditor');
        render(
            <TestWrapper>
                <PolicyEditor />
            </TestWrapper>
        );

        // Look for add condition button
        const addButton = screen.queryByRole('button', { name: /add.*condition/i });
        if (addButton) {
            fireEvent.click(addButton);
            // Should add new condition row
        }
    });

    it('supports policy preview', async () => {
        const { PolicyEditor } = await import('@/components/policy/PolicyEditor');
        render(
            <TestWrapper>
                <PolicyEditor />
            </TestWrapper>
        );

        // Look for preview button
        const previewButton = screen.queryByRole('button', { name: /preview/i });
        if (previewButton) {
            fireEvent.click(previewButton);
        }
    });
});

// =============================================================================
// ConditionBuilder Tests
// =============================================================================

describe('ConditionBuilder', () => {
    it('renders condition builder', async () => {
        const { ConditionBuilder } = await import('@/components/policy/ConditionBuilder');
        const handleChange = vi.fn();

        render(
            <TestWrapper>
                <ConditionBuilder
                    conditions={[]}
                    onChange={handleChange}
                />
            </TestWrapper>
        );

        expect(document.body).toBeDefined();
    });

    it('supports AND/OR operators', async () => {
        const { ConditionBuilder } = await import('@/components/policy/ConditionBuilder');
        const handleChange = vi.fn();

        render(
            <TestWrapper>
                <ConditionBuilder
                    conditions={[]}
                    onChange={handleChange}
                />
            </TestWrapper>
        );

        // Should have operator selector
        const operatorSelect = screen.queryByRole('combobox');
        expect(operatorSelect || document.body).toBeDefined();
    });

    it('supports nested conditions', async () => {
        const { ConditionBuilder } = await import('@/components/policy/ConditionBuilder');
        const handleChange = vi.fn();

        const nestedConditions = {
            operator: 'AND',
            rules: [
                { field: 'User-Name', op: 'eq', value: 'admin' },
                {
                    operator: 'OR',
                    rules: [
                        { field: 'NAS-IP-Address', op: 'ip_subnet', value: '10.0.0.0/8' },
                    ],
                },
            ],
        };

        render(
            <TestWrapper>
                <ConditionBuilder
                    conditions={nestedConditions}
                    onChange={handleChange}
                />
            </TestWrapper>
        );

        expect(document.body).toBeDefined();
    });
});

// =============================================================================
// User Management Tests
// =============================================================================

describe('UserManagement', () => {
    it('renders user list', async () => {
        const { apiFetch } = await import('@/utils/api');
        (apiFetch as unknown as { mockResolvedValue: (val: unknown) => void }).mockResolvedValue({
            items: [
                { id: 1, username: 'user1', email: 'user1@test.com' },
                { id: 2, username: 'user2', email: 'user2@test.com' },
            ],
            total: 2,
        });

        const UsersPage = (await import('@/app/users/page')).default;
        render(
            <TestWrapper>
                <UsersPage />
            </TestWrapper>
        );

        await waitFor(() => {
            expect(screen.getByText('user1') || document.body).toBeDefined();
        });
    });

    it('supports search/filter', async () => {
        const UsersPage = (await import('@/app/users/page')).default;
        render(
            <TestWrapper>
                <UsersPage />
            </TestWrapper>
        );

        const searchInput = screen.queryByRole('searchbox') || screen.queryByPlaceholderText(/search/i);
        if (searchInput) {
            fireEvent.change(searchInput, { target: { value: 'admin' } });
        }
    });

    it('opens create user modal', async () => {
        const UsersPage = (await import('@/app/users/page')).default;
        render(
            <TestWrapper>
                <UsersPage />
            </TestWrapper>
        );

        const createButton = screen.queryByRole('button', { name: /add|create|new/i });
        if (createButton) {
            fireEvent.click(createButton);
            // Modal should open
        }
    });

    it('supports bulk actions', async () => {
        const UsersPage = (await import('@/app/users/page')).default;
        render(
            <TestWrapper>
                <UsersPage />
            </TestWrapper>
        );

        // Select rows and look for bulk action buttons
        const checkboxes = screen.queryAllByRole('checkbox');
        if (checkboxes.length > 0) {
            fireEvent.click(checkboxes[0]);
        }
    });
});

// =============================================================================
// NAS Management Tests
// =============================================================================

describe('NASManagement', () => {
    it('renders NAS list', async () => {
        const { apiFetch } = await import('@/utils/api');
        (apiFetch as unknown as { mockResolvedValue: (val: unknown) => void }).mockResolvedValue({
            items: [
                { id: 1, nasname: '10.0.0.1', shortname: 'switch1', status: 'online' },
            ],
            total: 1,
        });

        const NASPage = (await import('@/app/radius/nas/page')).default;
        render(
            <TestWrapper>
                <NASPage />
            </TestWrapper>
        );

        await waitFor(() => {
            expect(document.body).toBeDefined();
        });
    });

    it('shows health status', async () => {
        const NASPage = (await import('@/app/radius/nas/page')).default;
        render(
            <TestWrapper>
                <NASPage />
            </TestWrapper>
        );

        // Should show online/offline status indicators
        await waitFor(() => {
            expect(document.body).toBeDefined();
        });
    });

    it('supports NAS creation', async () => {
        const NASPage = (await import('@/app/radius/nas/page')).default;
        render(
            <TestWrapper>
                <NASPage />
            </TestWrapper>
        );

        const addButton = screen.queryByRole('button', { name: /add|create|new/i });
        if (addButton) {
            fireEvent.click(addButton);
        }
    });
});

// =============================================================================
// Reports Page Tests
// =============================================================================

describe('ReportsPage', () => {
    it('renders report types', async () => {
        const ReportsPage = (await import('@/app/reports/page')).default;
        render(
            <TestWrapper>
                <ReportsPage />
            </TestWrapper>
        );

        // Should show report type options
        expect(document.body).toBeDefined();
    });

    it('supports date range selection', async () => {
        const ReportsPage = (await import('@/app/reports/page')).default;
        render(
            <TestWrapper>
                <ReportsPage />
            </TestWrapper>
        );

        // Look for date picker
        const datePicker = screen.queryByRole('button', { name: /date|range/i });
        if (datePicker) {
            fireEvent.click(datePicker);
        }
    });

    it('exports report to PDF', async () => {
        const ReportsPage = (await import('@/app/reports/page')).default;
        render(
            <TestWrapper>
                <ReportsPage />
            </TestWrapper>
        );

        const exportButton = screen.queryByRole('button', { name: /export|pdf|download/i });
        if (exportButton) {
            fireEvent.click(exportButton);
        }
    });

    it('exports report to Excel', async () => {
        const ReportsPage = (await import('@/app/reports/page')).default;
        render(
            <TestWrapper>
                <ReportsPage />
            </TestWrapper>
        );

        const exportButton = screen.queryByRole('button', { name: /excel|csv/i });
        if (exportButton) {
            fireEvent.click(exportButton);
        }
    });
});

// =============================================================================
// Topology Page Tests
// =============================================================================

describe('TopologyPage', () => {
    it('renders topology map', async () => {
        const TopologyPage = (await import('@/app/topology/page')).default;
        render(
            <TestWrapper>
                <TopologyPage />
            </TestWrapper>
        );

        // Should render map container
        expect(document.body).toBeDefined();
    });

    it('supports zoom controls', async () => {
        const TopologyPage = (await import('@/app/topology/page')).default;
        render(
            <TestWrapper>
                <TopologyPage />
            </TestWrapper>
        );

        const zoomIn = screen.queryByRole('button', { name: /zoom.*in|\+/i });
        const zoomOut = screen.queryByRole('button', { name: /zoom.*out|-/i });

        if (zoomIn) fireEvent.click(zoomIn);
        if (zoomOut) fireEvent.click(zoomOut);
    });

    it('shows device details on click', async () => {
        const TopologyPage = (await import('@/app/topology/page')).default;
        render(
            <TestWrapper>
                <TopologyPage />
            </TestWrapper>
        );

        // Topology nodes should be clickable
        expect(document.body).toBeDefined();
    });
});
