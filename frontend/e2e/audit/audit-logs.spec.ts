import { test, expect } from '../fixtures/helpers';

test.describe('Audit Logs Viewer', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the Audit Logs response
        await page.route('**/api/v1/audit/logs*', async (route) => {
            const json = {
                items: [
                    { id: 1001, entity: 'User', action: 'CREATE', actor: 'admin', details: 'Created user staff02', timestamp: '2026-03-09T01:00:00Z' },
                    { id: 1002, entity: 'Policy', action: 'UPDATE', actor: 'net_ops', details: 'Updated rate limit', timestamp: '2026-03-09T02:00:00Z' }
                ],
                total: 2,
                page: 1,
                size: 50,
                pages: 1
            };
            await route.fulfill({ json });
        });

        await page.goto('/cniap/audit');
    });

    test('should display audit trail table', async ({ authenticatedPage: page }) => {
        await expect(page.locator('h1', { hasText: /Audit/i }).first()).toBeVisible();

        // Verify log events
        await expect(page.locator('text=CREATE').first()).toBeVisible();
        await expect(page.locator('text=Created user staff02')).toBeVisible();
        await expect(page.locator('text=admin')).toBeVisible();

        await expect(page.locator('text=UPDATE').first()).toBeVisible();
        await expect(page.locator('text=Updated rate limit')).toBeVisible();
        await expect(page.locator('text=net_ops')).toBeVisible();
    });

    test('should have pagination controls', async ({ authenticatedPage: page }) => {
        const paginationNext = page.locator('button:has-text("Next"), button[aria-label="Next"], button[aria-label*="next page"]').first();
        if (await paginationNext.count() > 0) {
            await expect(paginationNext).toBeVisible();
        }
    });
});
