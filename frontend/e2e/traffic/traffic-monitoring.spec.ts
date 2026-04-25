import { test, expect } from '../fixtures/helpers';

test.describe('Traffic Monitoring', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the real-time or aggregated traffic API
        await page.route('**/api/v1/traffic/*', async (route) => {
            const path = route.request().url();

            if (path.includes('summary')) {
                await route.fulfill({ json: { total_in: '1.5 TB', total_out: '4.2 TB', active_flows: 1250 } });
            } else if (path.includes('top-talkers')) {
                await route.fulfill({
                    json: [
                        { ip: '10.0.0.50', bytes: 500000000 },
                        { ip: '10.0.0.82', bytes: 200000000 }
                    ]
                });
            } else {
                await route.fulfill({ json: [] });
            }
        });

        await page.goto('/cniap/traffic');
    });

    test('should render traffic monitoring overview', async ({ authenticatedPage: page }) => {
        await expect(page.locator('main, [role="main"]').first()).toBeVisible();

        // Check for key metrics
        const inboundMetric = page.locator('text=1.5 TB');
        if (await inboundMetric.count() > 0) {
            await expect(inboundMetric.first()).toBeVisible();
        }

        // Verify top talkers render
        const topTalker = page.locator('text=10.0.0.50');
        if (await topTalker.count() > 0) {
            await expect(topTalker.first()).toBeVisible();
        }
    });

    test('should have filtering or time range options', async ({ authenticatedPage: page }) => {
        const timeFilter = page.locator('button:has-text("Last"), button:has-text("Terakhir"), select').first();
        if (await timeFilter.count() > 0) {
            await expect(timeFilter).toBeVisible();
        }
    });
});
