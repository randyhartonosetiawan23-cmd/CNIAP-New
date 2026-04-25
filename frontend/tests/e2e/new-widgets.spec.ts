import { test, expect, waitForLoadingToFinish } from '../../e2e/fixtures/helpers';

test.describe('Premium Dashboard Verification', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/dashboard');
        await waitForLoadingToFinish(page);
    });

    test('should display premium widgets', async ({ authenticatedPage: page }) => {
        // Wait for grid to load
        await page.waitForLoadState('networkidle');

        // Check for System Resources (Looking for "System Health" title or "CPU Load" text)
        const sysHealth = page.locator('text=System Health').first();
        await expect(sysHealth).toBeVisible();

        // Check for specific content inside System Resources
        await expect(page.locator('text=CPU Load')).toBeVisible();
        await expect(page.locator('text=Memory')).toBeVisible();

        // Check for Live Traffic (Looking for "Real-time Network Telemetry")
        const trafficChart = page.locator('text=Real-time Network Telemetry').first();
        await expect(trafficChart).toBeVisible();

        // Check for "LIVE TRAFFIC" indicator inside the widget
        const liveIndicator = page.locator('text=LIVE TRAFFIC');
        if (await liveIndicator.count() > 0) {
            await expect(liveIndicator).toBeVisible();
        }
    });
});
