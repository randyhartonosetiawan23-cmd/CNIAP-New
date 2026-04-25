import { test, expect } from '../fixtures/helpers';

test.describe('Hotspot Vouchers', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the Vouchers API response
        await page.route('**/api/v1/hotspot/vouchers*', async (route) => {
            const json = {
                items: [
                    { id: 'v1', code: 'WIFI-XYZ123', plan_id: 1, status: 'active', quota_mb: 1024, duration_minutes: 1440 },
                    { id: 'v2', code: 'WIFI-ABC987', plan_id: 1, status: 'used', quota_mb: 512, duration_minutes: 60 }
                ],
                total: 2,
                page: 1,
                size: 50,
                pages: 1
            };
            await route.fulfill({ json });
        });

        await page.goto('/cniap/vouchers');
    });

    test('should render the vouchers list page', async ({ authenticatedPage: page }) => {
        await expect(page.locator('h1', { hasText: /Voucher/i }).first()).toBeVisible();

        // Assert mocked data
        await expect(page.locator('text=WIFI-XYZ123')).toBeVisible();
        await expect(page.locator('text=WIFI-ABC987')).toBeVisible();

        // Assert status badges
        await expect(page.locator('text=active').first()).toBeVisible();
        await expect(page.locator('text=used').first()).toBeVisible();
    });

    test('should contain batch generate action', async ({ authenticatedPage: page }) => {
        // Vouchers page usually has a bulk generation feature
        const generateButton = page.locator('button:has-text("Generate"), button:has-text("Batch"), button:has-text("Create")').first();
        await expect(generateButton).toBeVisible();
    });
});
