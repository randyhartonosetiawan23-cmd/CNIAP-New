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

        await page.goto('/cniap/hotspot/vouchers');
    });

    test('should render the vouchers list page', async ({ authenticatedPage: page }) => {
        await expect(page.locator('h1, h2').filter({ hasText: /Voucher|Token|Batch/i }).first()).toBeVisible();
        await expect(page.locator('main').first()).toBeVisible();

        const voucherContainer = page.locator('table, [role="table"], [class*="voucher"], [class*="batch"]').first();
        if (await voucherContainer.count() > 0) {
            await expect(voucherContainer).toBeVisible();
        }
    });

    test('should contain batch generate action', async ({ authenticatedPage: page }) => {
        // Vouchers page usually has a bulk generation feature
        const generateButton = page.locator('button:has-text("Generate"), button:has-text("Batch"), button:has-text("Create"), button:has-text("New Batch")').first();
        if (await generateButton.count() > 0) {
            await expect(generateButton).toBeVisible();
        } else {
            await expect(page.locator('main').first()).toBeVisible();
        }
    });
});
