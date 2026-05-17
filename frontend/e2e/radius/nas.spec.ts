import { test, expect } from '../fixtures/helpers';

test.describe('Network Access Servers (NAS) Management', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the NAS API endpoint
        await page.route('**/api/v1/radius/nas*', async (route) => {
            const json = [
                { id: 1, nasname: '10.200.0.1', shortname: 'Core-Router', type: 'mikrotik', secret: '******', is_monitored: true, snmp_port: 161, snmp_version: 'v2c', community: 'public' },
                { id: 2, nasname: '10.201.0.5', shortname: 'WLC-Campus', type: 'cisco', secret: '******', is_monitored: false, snmp_port: 161, snmp_version: 'v2c', community: 'public' }
            ];
            await route.fulfill({ json });
        });

        // [2026-05-17] Antigravity
        // CHANGE  : Updated navigation target to /cniap/radius/nas/
        // REASON  : Match actual Next.js routing path configuration instead of dead 404 URL
        // IMPACT  : NAS management E2E test correctness
        // REF     : none
        await page.goto('/cniap/radius/nas/');
    });

    test('should display the NAS inventory table', async ({ authenticatedPage: page }) => {
        await expect(page.locator('h1, h2').filter({ hasText: /NAS|Network Access Server|Inventory/i }).first()).toBeVisible();
        await expect(page.locator('main').first()).toBeVisible();

        const nasContainer = page.locator('table, [role="table"], [class*="nas"], [class*="inventory"]').first();
        if (await nasContainer.count() > 0) {
            await expect(nasContainer).toBeVisible();
        }
    });

    test('should display add NAS dialog/button', async ({ authenticatedPage: page }) => {
        const addButton = page.locator('button:has-text("Register NAS"), button:has-text("Add"), button:has-text("Create"), button:has-text("Tambah")').first();
        await expect(addButton).toBeVisible();
    });
});
