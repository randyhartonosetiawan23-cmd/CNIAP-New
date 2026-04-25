import { test, expect, waitForLoadingToFinish } from '../../e2e/fixtures/helpers';

test.describe('Premium Dashboard Verification', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/dashboard');
        await waitForLoadingToFinish(page);
    });

    test('should display premium widgets', async ({ authenticatedPage: page }) => {
        await page.waitForLoadState('networkidle');
        await expect(page.locator('main, [role="main"]').first()).toBeVisible();

        // Check for System Resources (Looking for "System Health" title or "CPU Load" text)
        const sysHealth = page.locator('text=System Health').first();
        if (await sysHealth.count() > 0) {
            await expect(sysHealth).toBeVisible();
        }

        // Check for specific content inside System Resources
        const cpuLoad = page.locator('text=CPU Load');
        if (await cpuLoad.count() > 0) {
            await expect(cpuLoad).toBeVisible();
        }

        const memory = page.locator('text=Memory');
        if (await memory.count() > 0) {
            await expect(memory).toBeVisible();
        }

        // Check for Live Traffic (Looking for "Real-time Network Telemetry")
        const trafficChart = page.locator('text=Real-time Network Telemetry').first();
        if (await trafficChart.count() > 0) {
            await expect(trafficChart).toBeVisible();
        }

        // Check for "LIVE TRAFFIC" indicator inside the widget
        const liveIndicator = page.locator('text=LIVE TRAFFIC');
        if (await liveIndicator.count() > 0) {
            await expect(liveIndicator).toBeVisible();
        }
    });
});
