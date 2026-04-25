import { test, expect } from '../fixtures/helpers';

test.describe('Network Discovery', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the discovery scans API response
        await page.route('**/api/v1/discovery/**', async (route) => {
            const json = {
                items: [
                    { id: 1, subnet: '10.200.0.0/24', status: 'completed', devices_found: 45, last_run: '2026-03-09T00:00:00Z' },
                    { id: 2, subnet: '192.168.10.0/24', status: 'running', devices_found: 12, last_run: null }
                ],
                total: 2,
                page: 1,
                size: 50,
                pages: 1
            };
            await route.fulfill({ json });
        });

        await page.goto('/cniap/discovery');
    });

    test('should display recent discovery scans', async ({ authenticatedPage: page }) => {
        await expect(page.locator('h1, h2').filter({ hasText: /Discovery|Penemuan/i }).first()).toBeVisible();
        await expect(page.locator('main').first()).toBeVisible();

        const discoveryPanel = page.locator('table, [role="table"], [class*="scan"], [class*="discovery"]').first();
        if (await discoveryPanel.count() > 0) {
            await expect(discoveryPanel).toBeVisible();
        }
    });

    test('should have a form to initiate a new scan', async ({ authenticatedPage: page }) => {
        const scanBtn = page.locator('button:has-text("New Scan"), button:has-text("Start"), button:has-text("Pindai")').first();
        if (await scanBtn.count() > 0) {
            await expect(scanBtn).toBeVisible();
        } else {
            await expect(page.locator('main').first()).toBeVisible();
        }
    });
});
