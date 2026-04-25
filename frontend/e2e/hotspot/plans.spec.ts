import { test, expect } from '../fixtures/helpers';

test.describe('Hotspot Plans', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the plans API endpoint
        await page.route('**/api/v1/hotspot/plans*', async (route) => {
            const json = [
                { id: 1, name: 'Daily Express', price: 5000, duration_hours: 24, bandwidth_desc: 'Up to 20Mbps' },
                { id: 2, name: 'Weekly Student', price: 20000, duration_hours: 168, bandwidth_desc: 'Up to 10Mbps' },
                { id: 3, name: 'Monthly VIP', price: 100000, duration_hours: 720, bandwidth_desc: 'Up to 100Mbps' }
            ];
            await route.fulfill({ json });
        });

        await page.goto('/cniap/plans');
    });

    test('should display the available internet plans/packages', async ({ authenticatedPage: page }) => {
        await expect(page.locator('h1', { hasText: /Plan|Package|Paket/i }).first()).toBeVisible();

        // Verify the rendered plans
        await expect(page.locator('text=Daily Express')).toBeVisible();
        await expect(page.locator('text=Weekly Student')).toBeVisible();
        await expect(page.locator('text=Monthly VIP')).toBeVisible();

        // Check if price or bandwidth is rendered
        await expect(page.locator('text=100Mbps')).toBeVisible();
    });

    test('should allow creating or importing new plans', async ({ authenticatedPage: page }) => {
        const createFormTrigger = page.locator('button:has-text("Add"), button:has-text("New"), button:has-text("Create"), button:has-text("Tambah")').first();
        await expect(createFormTrigger).toBeVisible();
    });
});
