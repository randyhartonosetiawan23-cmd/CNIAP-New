// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Return an API-contract-valid internet-plan fixture for the page-level E2E test.
// REASON  : The page formats prices with Intl.NumberFormat, which requires a currency code.
// IMPACT  : Hotspot/billing plans E2E fixture stability; production billing behavior is unchanged.
// REF     : CNIAP-0155

import { test, expect } from '../fixtures/helpers';

test.describe('Hotspot Plans', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the plans API endpoint
        await page.route('**/api/v1/billing/internet-plans*', async (route) => {
            const json = [
                {
                    id: 1,
                    name: 'Daily Express',
                    slug: 'daily-express',
                    type: 'prepaid_quota',
                    price: 5000,
                    currency: 'IDR',
                    validity_days: 1,
                    simultaneous_use: 1,
                    is_active: true,
                    bandwidth_profile_id: null,
                    max_total_octets: null,
                    max_daily_octets: null,
                    max_session_seconds: null,
                },
                {
                    id: 2,
                    name: 'Weekly Student',
                    slug: 'weekly-student',
                    type: 'prepaid_quota',
                    price: 20000,
                    currency: 'IDR',
                    validity_days: 7,
                    simultaneous_use: 1,
                    is_active: true,
                    bandwidth_profile_id: null,
                    max_total_octets: null,
                    max_daily_octets: null,
                    max_session_seconds: null,
                },
                {
                    id: 3,
                    name: 'Monthly VIP',
                    slug: 'monthly-vip',
                    type: 'prepaid_quota',
                    price: 100000,
                    currency: 'IDR',
                    validity_days: 30,
                    simultaneous_use: 1,
                    is_active: true,
                    bandwidth_profile_id: null,
                    max_total_octets: null,
                    max_daily_octets: null,
                    max_session_seconds: null,
                },
            ];
            await route.fulfill({ json });
        });

        await page.goto('/cniap/plans');
    });

    test('should display the available internet plans/packages', async ({ authenticatedPage: page }) => {
        await expect(page.locator('h1, h2').filter({ hasText: /Plan|Package|Paket|Billing/i }).first()).toBeVisible();
        await expect(page.locator('main').first()).toBeVisible();

        const planContainer = page.locator('table, [role="table"], [class*="plan"], [class*="card"]').first();
        if (await planContainer.count() > 0) {
            await expect(planContainer).toBeVisible();
        }
    });

    test('should allow creating or importing new plans', async ({ authenticatedPage: page }) => {
        const createFormTrigger = page.locator('button:has-text("Add"), button:has-text("New"), button:has-text("Create"), button:has-text("Tambah")').first();
        await expect(createFormTrigger).toBeVisible();
    });
});
