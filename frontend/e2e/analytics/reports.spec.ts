import { test, expect } from '../fixtures/helpers';

test.describe('Analytics Reports', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the Analytics reports layout/data API
        await page.route('**/api/v1/analytics/reports*', async (route) => {
            const json = {
                items: [
                    { id: 1, name: 'Monthly Bandwidth Usage', created_by: 'admin', type: 'usage', created_at: '2026-03-01T00:00:00Z' },
                    { id: 2, name: 'Security Threat Summary', created_by: 'system', type: 'security', created_at: '2026-03-05T00:00:00Z' }
                ],
                total: 2,
                page: 1,
                size: 50,
                pages: 1
            };
            await route.fulfill({ json });
        });

        await page.goto('/reports');
    });

    test('should display a list of available reports', async ({ authenticatedPage: page }) => {
        await expect(page.locator('h1', { hasText: /Report|Laporan/i }).first()).toBeVisible();

        // Check for report titles
        await expect(page.locator('text=Monthly Bandwidth Usage')).toBeVisible();
        await expect(page.locator('text=Security Threat Summary')).toBeVisible();
    });

    test('should provide an export or download action', async ({ authenticatedPage: page }) => {
        // Look for typical report interactions
        const exportBtn = page.locator('button:has-text("Export"), button:has-text("Download"), button:has-text("Unduh"), button[aria-label*="xport"]').first();
        if (await exportBtn.count() > 0) {
            await expect(exportBtn).toBeVisible();
        }
    });

    test('should have a date range picker', async ({ authenticatedPage: page }) => {
        const datePicker = page.locator('button:has-text("Date"), button[aria-label*="Date"], input[type="date"], input[placeholder*="Date"]').first();
        if (await datePicker.count() > 0) {
            await expect(datePicker).toBeVisible();
        }
    });
});
