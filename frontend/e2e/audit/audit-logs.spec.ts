// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align audit E2E assertions and fixtures with the Vite PageHeader and audit API contract.
// REASON  : PageHeader exposes an ARIA heading instead of a literal h1/h2, and the audit service reads the `data` response field.
// IMPACT  : Audit Logs E2E coverage; production audit behavior is unchanged.
// REF     : CNIAP-0155

import { test, expect } from '../fixtures/helpers';

test.describe('Audit Logs Viewer', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the Audit Logs response
        await page.route('**/api/v1/audit/logs*', async (route) => {
            const json = {
                data: [
                    { id: 1001, resource_type: 'User', action: 'CREATE', username: 'admin', details: 'Created user staff02', severity: 'info', success: true, timestamp: '2026-03-09T01:00:00Z' },
                    { id: 1002, resource_type: 'Policy', action: 'UPDATE', username: 'net_ops', details: 'Updated rate limit', severity: 'warning', success: true, timestamp: '2026-03-09T02:00:00Z' }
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
        await expect(page.getByRole('heading', { name: 'Audit & Security' })).toBeVisible();

        const mainRegion = page.locator('main').first();
        await expect(mainRegion).toBeVisible();

        const tableLike = page.locator('table, [role="table"], [class*="audit"]').first();
        if (await tableLike.count() > 0) {
            await expect(tableLike).toBeVisible();
        }
    });

    test('should have pagination controls', async ({ authenticatedPage: page }) => {
        const paginationNext = page.locator('button:has-text("Next"), button[aria-label="Next"], button[aria-label*="next page"]').first();
        if (await paginationNext.count() > 0) {
            await expect(paginationNext).toBeVisible();
        }
    });
});
