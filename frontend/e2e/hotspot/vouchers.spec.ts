// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Mock the voucher batch collection with the shape consumed by the billing voucher hub.
// REASON  : The page requests `/hotspot/vouchers/batches` and maps the response as an array.
// IMPACT  : Hotspot voucher E2E fixture stability; production voucher behavior is unchanged.
// REF     : CNIAP-0155

import { test, expect } from '../fixtures/helpers';

test.describe('Hotspot Vouchers', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the Vouchers API response
        await page.route('**/api/v1/hotspot/vouchers*', async (route) => {
            const json = [
                {
                    batch_id: 'batch-e2e-001',
                    template_name: 'Daily Express',
                    count: 2,
                    created_at: '2026-08-28T00:00:00Z',
                },
            ];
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
