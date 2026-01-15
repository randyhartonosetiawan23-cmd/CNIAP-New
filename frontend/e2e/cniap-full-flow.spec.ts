import { test, expect } from '@playwright/test';

/**
 * CNIAP Critical Path E2E Test
 * Flow: Login -> Dashboard -> Topology -> Device Access
 */
test.describe('CNIAP Full Flow', () => {

    test('User should be able to login and navigate to critical features', async ({ page }) => {
        // 1. Login
        await page.goto('/login');
        await page.fill('input[name="username"]', 'admin');
        await page.fill('input[name="password"]', 'admin'); // Default dev credentials
        await page.click('button[type="submit"]');

        // 2. Verify Dashboard
        await expect(page).toHaveURL('/dashboard');
        await expect(page.locator('h1')).toContainText(/Dashboard/i);

        // Check for key widgets (ensure not empty)
        await expect(page.locator('text=Active Users')).toBeVisible();
        await expect(page.locator('text=Infrastructure')).toBeVisible();

        // 3. Navigate to Topology (Network Map)
        // Assuming sidebar navigation or direct link
        await page.click('a[href="/topology/map"]');
        await expect(page).toHaveURL('/topology/map');

        // Verify Map is loading/loaded
        // Logic: Wait for map container or specific "No Sites" / "Sites Mapped" text
        // As per my recent test fix, "No Sites Mapped" is expected if empty db
        await expect(page.locator('text=Network Map')).toBeVisible();

        // 4. Navigate to Device Access (Credentials)
        await page.click('a[href="/infrastructure/device-access"]');
        await expect(page).toHaveURL('/infrastructure/device-access');

        // Verify Page Header
        await expect(page.locator('h2')).toContainText(/Device Access/i);

        // Verify Credential List or Empty State
        // It should NOT show "Loading..." indefinitely
        // It should show table headers or "No credentials found"
        await expect(page.locator('table')).toBeVisible();

        // 5. Navigate to Hotspot Plans
        await page.goto('/hotspot/plans');
        await expect(page.locator('text=Voucher Plans')).toBeVisible();
    });
});
