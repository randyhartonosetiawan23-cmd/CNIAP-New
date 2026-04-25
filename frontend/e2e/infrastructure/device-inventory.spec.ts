import { test, expect } from '../fixtures/helpers';

test.describe('Device Inventory', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the devices API response
        await page.route('**/api/v1/infrastructure/devices*', async (route) => {
            const json = {
                items: [
                    { id: 101, hostname: 'SW-Core-01', ip_address: '10.0.0.1', vendor: 'Cisco', status: 'online' },
                    { id: 102, hostname: 'AP-Lib-05', ip_address: '10.0.5.21', vendor: 'Ubiquiti', status: 'offline' }
                ],
                total: 2,
                page: 1,
                size: 50,
                pages: 1
            };
            await route.fulfill({ json });
        });

        await page.goto('/cniap/infrastructure');
    });

    test('should render device inventory grid/table', async ({ authenticatedPage: page }) => {
        await expect(page.locator('h1', { hasText: /Infrastructure|Perangkat/i }).first()).toBeVisible();

        // Check for mocked devices
        await expect(page.locator('text=SW-Core-01')).toBeVisible();
        await expect(page.locator('text=10.0.0.1')).toBeVisible();
        await expect(page.locator('text=Cisco')).toBeVisible();

        await expect(page.locator('text=AP-Lib-05')).toBeVisible();
        await expect(page.locator('text=Ubiquiti')).toBeVisible();

        // Check status indicators 
        await expect(page.locator('text=online').first()).toBeVisible();
        await expect(page.locator('text=offline').first()).toBeVisible();
    });

    test('should allow scanning or adding new devices', async ({ authenticatedPage: page }) => {
        const addBtn = page.locator('button:has-text("Add"), button:has-text("Discover"), button:has-text("Tambah")').first();
        await expect(addBtn).toBeVisible();
    });
});
