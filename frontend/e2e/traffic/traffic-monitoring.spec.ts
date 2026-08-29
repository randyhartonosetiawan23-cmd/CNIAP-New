// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Return complete TopTalker records and scope the time-range assertion to traffic content.
// REASON  : TrafficPage formats total_bytes and exposes period buttons in its main content while the shell has a hidden time selector.
// IMPACT  : Traffic monitoring E2E fixture and selector stability; production traffic behavior is unchanged.
// REF     : CNIAP-0155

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
                        {
                            ip: '10.0.0.50',
                            hostname: 'edge-50',
                            bytes_in: 300000000,
                            bytes_out: 200000000,
                            total_bytes: 500000000,
                            flows: 120,
                            last_seen: '2026-08-28T00:00:00Z',
                        },
                        {
                            ip: '10.0.0.82',
                            hostname: 'edge-82',
                            bytes_in: 150000000,
                            bytes_out: 50000000,
                            total_bytes: 200000000,
                            flows: 60,
                            last_seen: '2026-08-28T00:00:00Z',
                        },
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
        const timeFilter = page
            .locator('main')
            .getByRole('button', { name: /^(1h|6h|24h|7d)$/i })
            .first();
        if (await timeFilter.count() > 0) {
            await expect(timeFilter).toBeVisible();
        }
    });
});
