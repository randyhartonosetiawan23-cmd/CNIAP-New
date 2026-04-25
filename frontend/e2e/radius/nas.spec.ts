import { test, expect } from '../fixtures/helpers';

test.describe('Network Access Servers (NAS) Management', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the NAS API endpoint
        await page.route('**/api/v1/radius/nas*', async (route) => {
            const json = {
                items: [
                    { id: 1, nasname: '10.200.0.1', shortname: 'Core-Router', type: 'mikrotik', secret: '******' },
                    { id: 2, nasname: '10.201.0.5', shortname: 'WLC-Campus', type: 'cisco', secret: '******' }
                ],
                total: 2,
                page: 1,
                size: 50,
                pages: 1
            };
            await route.fulfill({ json });
        });

        await page.goto('/cniap/nas');
    });

    test('should display the NAS inventory table', async ({ authenticatedPage: page }) => {
        await expect(page.locator('h1', { hasText: /NAS|Network Access Server/i }).first()).toBeVisible();

        // Verify device IPs and names
        await expect(page.locator('text=10.200.0.1')).toBeVisible();
        await expect(page.locator('text=Core-Router')).toBeVisible();
        await expect(page.locator('text=10.201.0.5')).toBeVisible();
        await expect(page.locator('text=WLC-Campus')).toBeVisible();
    });

    test('should display add NAS dialog/button', async ({ authenticatedPage: page }) => {
        const addButton = page.locator('button:has-text("Add"), button:has-text("Create"), button:has-text("Tambah")').first();
        await expect(addButton).toBeVisible();
    });
});
