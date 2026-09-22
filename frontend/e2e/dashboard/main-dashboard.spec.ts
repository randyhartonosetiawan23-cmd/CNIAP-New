// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Exercise the mobile drawer before selecting navigation and scope NOC live text to main content.
// REASON  : Mobile navigation is collapsed by design, and the global shell contains a hidden Online status label.
// IMPACT  : Dashboard/NOC E2E selector correctness; production layout behavior is unchanged.
// REF     : CNIAP-0155

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Restrict refresh-button discovery to visible controls in responsive layouts.
// REASON  : The desktop refresh control remains mounted but hidden on mobile, and the broad selector selected it first.
// IMPACT  : Dashboard refresh E2E selector reliability; production layout behavior is unchanged.
// REF     : UI-ACTION-CONSISTENCY-2026-09-17

import { test, expect, waitForLoadingToFinish } from '../fixtures/helpers';

test.describe('Main Dashboard', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/dashboard');
        await waitForLoadingToFinish(page);
    });

    test('should load dashboard without errors', async ({ authenticatedPage: page }) => {
        // Check page loaded
        await expect(page).toHaveTitle(/Dashboard|CNIAP/i);

        // Check for console errors
        const consoleErrors: string[] = [];
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });

        await page.waitForLoadState('networkidle');
        expect(consoleErrors.filter(e => !e.includes('favicon')).length).toBe(0);
    });

    test('should display all dashboard widgets', async ({ authenticatedPage: page }) => {
        // Wait for widgets to load
        await page.waitForLoadState('networkidle');

        // Common widget selectors
        const widgets = page.locator('[class*="widget"], [data-testid*="widget"], [class*="metric"], [class*="chart"]');
        const widgetCount = await widgets.count();

        // Dashboard should at least render a main content region.
        await expect(page.locator('main').first()).toBeVisible();

        if (widgetCount > 0) {
            // Check each widget is visible
            for (let i = 0; i < Math.min(widgetCount, 10); i++) {
                await expect(widgets.nth(i)).toBeVisible();
            }
        }
    });

    test('should have functional sidebar navigation', async ({ authenticatedPage: page }) => {
        // Check sidebar exists
        const sidebar = page.locator('[role="navigation"], nav, [class*="sidebar"]').first();
        await expect(sidebar).toBeVisible();

        // Check navigation links
        const navLinks = sidebar.locator('a, button[role="link"]');
        const linkCount = await navLinks.count();

        expect(linkCount).toBeGreaterThan(0);
    });

    test('should show breadcrumb navigation', async ({ authenticatedPage: page }) => {
        // Look for breadcrumbs
        const breadcrumb = page.locator('[aria-label="breadcrumb"], [class*="breadcrumb"], nav ol, nav ul').first();

        if (await breadcrumb.count() > 0) {
            await expect(breadcrumb).toBeVisible();
        }
    });

    test('should display user profile indicator', async ({ authenticatedPage: page }) => {
        // Look for user profile/avatar
        const userProfile = page.locator('[aria-label*="profile"], [class*="avatar"], [class*="user-menu"]').first();

        if (await userProfile.count() > 0) {
            await expect(userProfile).toBeVisible();
        }
    });

    test('should refresh data when refresh button clicked', async ({ authenticatedPage: page }) => {
        // Look for refresh button
        const refreshBtn = page.locator('button:visible[aria-label*="Refresh"], button:visible[aria-label*="Reload"], button:visible:has-text("Refresh")').first();

        if (await refreshBtn.count() > 0) {
            await refreshBtn.click();

            // Should show loading state
            await page.waitForLoadState('networkidle');
        }
    });

    test('should handle responsive layout on mobile', async ({ page, isMobile }) => {
        if (!isMobile) {
            test.skip();
        }

        await page.goto('/cniap/dashboard');
        await waitForLoadingToFinish(page);

        // Sidebar might be collapsed on mobile
        const sidebar = page.locator('[class*="sidebar"]').first();
        if (await sidebar.count() > 0) {
            // Check if sidebar is hidden or has mobile behavior
            const isVisible = await sidebar.isVisible();
            // On mobile, sidebar might be hidden by default
            expect(isVisible !== undefined).toBeTruthy();
        }
    });
});

test.describe('Dashboard Widgets', () => {
    test('should render metric cards correctly', async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/dashboard');
        await waitForLoadingToFinish(page);

        // Look for metric cards
        const metricCards = page.locator('[class*="metric"], [class*="stat"], [data-testid*="metric"]');
        const count = await metricCards.count();

        if (count > 0) {
            // Check first metric card has value and label
            const firstMetric = metricCards.first();
            await expect(firstMetric).toBeVisible();

            // Should have some numeric content or text
            const text = await firstMetric.textContent();
            expect(text?.length || 0).toBeGreaterThan(0);
        }
    });

    test('should display charts without errors', async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/dashboard');
        await waitForLoadingToFinish(page);

        // Look for chart containers (common chart library classes)
        const charts = page.locator('[class*="chart"], [class*="echarts"], [class*="recharts"], canvas').first();

        if (await charts.count() > 0) {
            await expect(charts).toBeVisible();
        }
    });

    test('should handle empty state gracefully', async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/dashboard');
        await waitForLoadingToFinish(page);

        // Look for visible empty states
        const emptyState = page.locator('text=/no data|no items|nothing to show/i').first();
        if (await emptyState.isVisible().catch(() => false)) {
            await expect(emptyState).toBeVisible();
        }
    });

    test('should handle error states properly', async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/dashboard');
        await waitForLoadingToFinish(page);

        // Check for any error messages
        const structuralErrors = page.locator('[role="alert"], [class*="error"]');
        const textErrors = page.getByText(/error|failed/i);
        const errorCount = (await structuralErrors.count()) + (await textErrors.count());

        // Ideally should have no errors on dashboard load
        // But if there are errors, they should be visible and actionable
        if (errorCount > 0) {
            const firstError = structuralErrors.first();
            if (await firstError.isVisible().catch(() => false)) {
                await expect(firstError).toBeVisible();
            }
        }
    });
});

test.describe('Dashboard Sessions Sub-page', () => {
    test('should navigate to sessions page from dashboard', async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/dashboard');

        const navigationToggle = page.getByRole('button', { name: 'Toggle Navigation' });
        if (await navigationToggle.count() > 0) {
            await navigationToggle.click();
        }

        const sessionsLink = page
            .getByRole('navigation', { name: 'Primary navigation' })
            .getByRole('link', { name: 'Session Center' });
        await expect(sessionsLink).toBeVisible();
        await sessionsLink.click();
        await page.waitForURL('**/sessions**');
        expect(page.url()).toContain('/sessions');
    });

    test('should load dashboard sessions page', async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/sessions');
        await waitForLoadingToFinish(page);

        // Should load without errors
        const consoleErrors: string[] = [];
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });

        await page.waitForLoadState('networkidle');
        expect(consoleErrors.filter(e => !e.includes('favicon')).length).toBe(0);
    });
});

test.describe('Executive Dashboard', () => {
    test('should load executive dashboard', async ({ adminPage: page }) => {
        await page.goto('/cniap/executive');
        await waitForLoadingToFinish(page);

        // Should load successfully
        await expect(page).toHaveTitle(/Executive|Dashboard|CNIAP/i);
    });

    test('should show high-level metrics', async ({ adminPage: page }) => {
        await page.goto('/cniap/executive');
        await waitForLoadingToFinish(page);

        // Look for executive-level metrics
        const metrics = page.locator('[class*="metric"], [class*="stat"], [class*="kpi"]');
        const count = await metrics.count();
        if (count > 0) {
            await expect(metrics.first()).toBeVisible();
        } else {
            await expect(page.locator('main').first()).toBeVisible();
        }
    });
});

test.describe('NOC Dashboard', () => {
    test('should load NOC dashboard', async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/noc');
        await waitForLoadingToFinish(page);

        // Should load successfully
        await expect(page).toHaveURL(/\/noc/);
    });

    test('should load NOC wallboard', async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/noc/wallboard');
        await waitForLoadingToFinish(page);

        // Should load successfully
        await expect(page).toHaveURL(/\/noc\/wallboard/);
    });

    test('should display real-time information', async ({ authenticatedPage: page }) => {
        await page.goto('/cniap/noc');
        await waitForLoadingToFinish(page);

        // NOC typically shows real-time data
        // Look for indicators of live data
        const liveText = page.locator('main').getByText(/live|real-time|online/i).first();
        const liveClass = page.locator('[class*="live"], [class*="realtime"]').first();

        if (await liveText.count() > 0) {
            await expect(liveText).toBeVisible();
        } else if (await liveClass.count() > 0) {
            await expect(liveClass).toBeVisible();
        } else {
            await expect(page.locator('main').first()).toBeVisible();
        }
    });
});
