import { test, expect } from '../fixtures/helpers';

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Run NAS mutation-affordance coverage with the explicit admin fixture.
// REASON  : Add NAS is correctly gated by radius:write; the generic authenticated fixture intentionally has no mutation permissions.
// IMPACT  : NAS E2E authorization fixture selection only; production behavior is unchanged.
// REF     : NAS-PROBE-RBAC-2026-09-03

// [2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Mock the deployed cursor-page contract and assert concrete NAS rows.
// REASON  : The previous bare-array mock violated {items, meta} and conditional assertions passed vacuously.
// IMPACT  : NAS inventory E2E contract coverage and regression detection.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
const inventoryItems = [
    {
        id: 1,
        nasname: '10.200.0.1',
        shortname: 'Core-Router',
        type: 'mikrotik',
        is_enabled: true,
        is_monitored: true,
        snmp_port: 161,
        snmp_version: 'v2c',
        extra_data: { capabilities: ['icmp', 'snmp', 'radius'], device_role: 'core_nas' },
    },
    {
        id: 2,
        nasname: '10.201.0.5',
        shortname: 'WLC-Campus',
        type: 'cisco',
        is_enabled: true,
        is_monitored: false,
        snmp_port: 161,
        snmp_version: 'v2c',
        extra_data: { capabilities: ['icmp', 'radius'], device_role: 'core_nas' },
    },
];

test.describe('Network Access Servers (NAS) Management', () => {
    test.beforeEach(async ({ adminPage: page }) => {
        await page.route('**/api/v1/radius/nas/page*', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    items: inventoryItems,
                    meta: {
                        next_cursor: null,
                        has_more: false,
                        total: inventoryItems.length,
                        page_size: 100,
                        snapshot_at: '2026-08-22T00:00:00Z',
                    },
                }),
            });
        });

        await page.goto('/cniap/radius/nas/', { waitUntil: 'domcontentloaded' });
    });

    test('should display the NAS inventory table', async ({ adminPage: page }) => {
        await expect(page.getByRole('heading', { name: 'NAS Inventory' })).toBeVisible();
        await expect(page.getByRole('table')).toBeVisible();
        await expect(page.getByText('Core-Router', { exact: true })).toBeVisible();
        await expect(page.getByText('WLC-Campus', { exact: true })).toBeVisible();
    });

    test('should display add NAS button', async ({ adminPage: page }) => {
        await expect(page.getByRole('button', { name: 'Add NAS' })).toBeVisible();
    });
});
