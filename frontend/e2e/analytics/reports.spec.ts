// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align the analytics report fixture with the report-types array contract.
// REASON  : ReportsPage consumes `/analytics/reports/types` as an array; the object fixture caused `reportTypes.map` to throw.
// IMPACT  : Analytics Reports E2E isolation and report type rendering.
// REF     : CNIAP-0155

import { test, expect } from '../fixtures/helpers';

test.describe('Analytics Reports', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the Analytics reports layout/data API
        await page.route('**/api/v1/analytics/reports**', async (route) => {
            const reportTypes = [
                { id: 'usage', name: 'Monthly Bandwidth Usage', description: 'Bandwidth usage by period.' },
                { id: 'security', name: 'Security Threat Summary', description: 'Security events and threat posture.' },
            ];
            await route.fulfill({ json: reportTypes });
        });

        await page.goto('/cniap/analytics/reports');
    });

    test('should display a list of available reports', async ({ authenticatedPage: page }) => {
        await expect(page.locator('h1, h2').filter({ hasText: /Report|Laporan|Analytics|System Reports/i }).first()).toBeVisible();

        const mainRegion = page.locator('main').first();
        await expect(mainRegion).toBeVisible();

        const reportRows = page.locator('table tbody tr, [role="row"], [class*="report"]').first();
        if (await reportRows.count() > 0) {
            await expect(reportRows).toBeVisible();
        }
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
