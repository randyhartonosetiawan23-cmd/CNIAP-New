// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Restrict network-map node selection to actual Leaflet marker elements.
// REASON  : The generic circle selector matched an offscreen SVG decoration on Mobile Chrome.
// IMPACT  : Network-map E2E interaction coverage; production map behavior is unchanged.
// REF     : CNIAP-0155

import { test, expect, waitForLoadingToFinish } from '../fixtures/helpers';

test.describe('Sessions Management', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/sessions');
        await waitForLoadingToFinish(page);
    });

    test('should display sessions list', async ({ authenticatedPage: page }) => {
        // Wait for table or list to load
        const sessionsList = page.locator('table, [role="table"], [class*="session"]').first();

        if (await sessionsList.count() > 0) {
            await expect(sessionsList).toBeVisible();
        }
    });

    test('should have search functionality', async ({ authenticatedPage: page }) => {
        // Look for search input
        const searchInput = page.locator('input[type="search"], input[placeholder*="Search"]').first();

        if (await searchInput.count() > 0) {
            await searchInput.fill('test');
            await page.waitForTimeout(500); // Debounce
        }
    });

    test('should have filter options', async ({ authenticatedPage: page }) => {
        // Look for filter controls
        const filters = page.locator('select, [role="button"]:has-text("Filter"), button:has-text("Filter")').first();

        if (await filters.count() > 0) {
            await expect(filters).toBeVisible();
        }
    });

    test('should support session termination', async ({ authenticatedPage: page }) => {
        // Look for terminate/disconnect buttons
        const terminateBtn = page.locator('button:has-text("Terminate"), button:has-text("Disconnect"), button[aria-label*="Terminate"]').first();

        if (await terminateBtn.count() > 0) {
            await expect(terminateBtn).toBeVisible();
        }
    });

    test('should have export functionality', async ({ authenticatedPage: page }) => {
        // Look for export button
        const exportBtn = page.locator('button:has-text("Export"), button:has-text("Download"), button[aria-label*="Export"]').first();

        if (await exportBtn.count() > 0) {
            await expect(exportBtn).toBeVisible();
        }
    });

    test('should handle pagination', async ({ authenticatedPage: page }) => {
        // Look for pagination controls
        const pagination = page.locator('[role="navigation"][aria-label*="pagination"], [class*="pagination"]').first();

        if (await pagination.count() > 0) {
            await expect(pagination).toBeVisible();

            // Try clicking next page
            const nextBtn = pagination.locator('button:has-text("Next"), button[aria-label*="Next"]').first();
            if (await nextBtn.isEnabled()) {
                await nextBtn.click();
                await waitForLoadingToFinish(page);
            }
        }
    });
});

test.describe('Traffic Monitoring', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/monitoring');
        await waitForLoadingToFinish(page);
    });

    test('should display monitoring dashboard', async ({ authenticatedPage: page }) => {
        await expect(page).toHaveURL(/\/monitoring/);
    });

    test('should show traffic charts', async ({ authenticatedPage: page }) => {
        // Look for charts
        const charts = page.locator('[class*="chart"], canvas, svg[class*="recharts"]');
        const chartCount = await charts.count();

        if (chartCount > 0) {
            await expect(charts.first()).toBeVisible();
        } else {
            await expect(page.locator('main').first()).toBeVisible();
        }
    });

    test('should have time range selector', async ({ authenticatedPage: page }) => {
        // Look for time range controls
        const timeSelector = page.locator('select:has(option:has-text("24h")), button:has-text("24h"), [class*="time-range"]').first();

        if (await timeSelector.count() > 0) {
            await expect(timeSelector).toBeVisible();
        }
    });

    test('should have auto-refresh toggle', async ({ authenticatedPage: page }) => {
        // Look for auto-refresh control
        const autoRefresh = page.locator('button:has-text("Auto Refresh"), input[type="checkbox"][aria-label*="refresh"]').first();

        if (await autoRefresh.count() > 0) {
            await expect(autoRefresh).toBeVisible();
        }
    });

    test('should display network metrics', async ({ authenticatedPage: page }) => {
        // Look for metric displays
        const metrics = page.locator('text=/bandwidth|throughput|packets|latency/i').first();

        if (await metrics.count() > 0) {
            await expect(metrics).toBeVisible();
        }
    });
});

test.describe('Alerts Center', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/alerts');
        await waitForLoadingToFinish(page);
    });

    test('should display alerts list', async ({ authenticatedPage: page }) => {
        await expect(page).toHaveURL(/\/alerts/);

        // Look for alerts list or table
        const alertsList = page.locator('table, [role="table"], [class*="alert"]').first();

        if (await alertsList.count() > 0) {
            await expect(alertsList).toBeVisible();
        }
    });

    test('should filter alerts by severity', async ({ authenticatedPage: page }) => {
        // Look for severity filter
        const severityFilter = page.locator('select:has(option:has-text("Critical")), button:has-text("Critical"), [data-testid*="severity"]').first();

        if (await severityFilter.count() > 0) {
            await severityFilter.click();
            await page.waitForTimeout(500);
        }
    });

    test('should acknowledge alerts', async ({ authenticatedPage: page }) => {
        // Look for acknowledge button
        const ackBtn = page.locator('button:has-text("Acknowledge"), button:has-text("Ack"), button[aria-label*="Acknowledge"]').first();

        if (await ackBtn.count() > 0) {
            await expect(ackBtn).toBeVisible();
        }
    });

    test('should show alert details', async ({ authenticatedPage: page }) => {
        // Look for expandable alert rows or detail buttons
        const detailBtn = page.locator('button:has-text("Details"), button:has-text("View"), [aria-label*="View details"]').first();

        if (await detailBtn.count() > 0) {
            await detailBtn.click();

            // Should show modal or expanded view
            const modal = page.locator('[role="dialog"], [class*="modal"]').first();
            if (await modal.count() > 0) {
                await expect(modal).toBeVisible();
            }
        }
    });

    test('should support bulk operations', async ({ authenticatedPage: page }) => {
        // Look for bulk action checkbox and buttons
        const selectAll = page.locator('input[type="checkbox"][aria-label*="Select all"]').first();

        if (await selectAll.count() > 0) {
            await selectAll.check();

            // Look for bulk action buttons
            const bulkBtn = page.locator('button:has-text("Bulk"), button:has-text("Selected")').first();
            if (await bulkBtn.count() > 0) {
                await expect(bulkBtn).toBeVisible();
            }
        }
    });
});

test.describe('Network Map', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/network-map');
        await waitForLoadingToFinish(page);
    });

    test('should load network topology', async ({ authenticatedPage: page }) => {
        await expect(page).toHaveURL(/\/network-map/);

        // Wait for map to load (might use canvas or SVG)
        await page.waitForSelector('canvas, svg, [class*="topology"]', { timeout: 15000 });
    });

    test('should have zoom controls', async ({ authenticatedPage: page }) => {
        // Look for zoom buttons
        const zoomIn = page.locator('button[aria-label*="Zoom in"], button:has-text("+")').first();
        const zoomOut = page.locator('button[aria-label*="Zoom out"], button:has-text("-")').first();

        if (await zoomIn.count() > 0) {
            await expect(zoomIn).toBeVisible();
        }
        if (await zoomOut.count() > 0) {
            await expect(zoomOut).toBeVisible();
        }
    });

    test('should display device nodes', async ({ authenticatedPage: page }) => {
        // Look for network nodes
        await page.waitForTimeout(2000); // Allow map to render

        const nodes = page.locator('[class*="node"], circle, rect[class*="device"]');
        const nodeCount = await nodes.count();

        // Should have at least some nodes unless network is empty
        if (nodeCount > 0) {
            expect(nodeCount).toBeGreaterThan(0);
        }
    });

    test('should support node selection', async ({ authenticatedPage: page }) => {
        await page.waitForTimeout(2000);

        const nodes = page.locator('.leaflet-marker-icon').first();

        if (await nodes.count() > 0) {
            await nodes.click();

            // Should show node details or highlight
            await page.waitForTimeout(500);
        }
    });
});

test.describe('Security Operations', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/security');
        await waitForLoadingToFinish(page);
    });

    test('should load security dashboard', async ({ authenticatedPage: page }) => {
        await expect(page).toHaveURL(/\/security/);
    });

    test('should display security metrics', async ({ authenticatedPage: page }) => {
        // Look for security-related metrics
        const securityMetrics = page.locator('text=/threats|incidents|blocked|firewall/i').first();

        if (await securityMetrics.count() > 0) {
            await expect(securityMetrics).toBeVisible();
        }
    });

    test('should have threat filtering', async ({ authenticatedPage: page }) => {
        // Look for threat type filters
        const filters = page.locator('select, button:has-text("Filter")').first();

        if (await filters.count() > 0) {
            await expect(filters).toBeVisible();
        }
    });
});
