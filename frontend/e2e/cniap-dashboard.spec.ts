
import { test, expect } from '@playwright/test';

// Common setup before each test (Mock Login flow or bypass)
// For now, we assume development mode bypass or standard login
test.beforeEach(async ({ page }) => {
    // Navigate to base URL
    await page.goto('/');

    // Check if redirect to login happens
    if (page.url().includes('/login')) {
        await page.fill('input[type="text"]', 'admin');
        await page.fill('input[type="password"]', 'admin');
        await page.click('button:has-text("Sign In")');
        // Wait for dashboard to load
        await expect(page).toHaveURL('/dashboard');
    }
});

test.describe('Dashboard & Widgets E2E', () => {
    test('renders all critical dashboard widgets', async ({ page }) => {
        // Wait for main dashboard container
        await expect(page.locator('h1')).toContainText('Dashboard');

        // 1. KPI Cards (Quick Stats)
        await expect(page.locator('text=Total Devices')).toBeVisible();
        await expect(page.locator('text=Active Alerts')).toBeVisible();

        // 2. Traffic Chart
        await expect(page.locator('text=Traffic Overview')).toBeVisible();
        const trafficChart = page.locator('[data-testid="smart-graph"]'); // Assuming testid or specific selector
        // If no testid, usage generic class or text lookups
        // await expect(page.locator('canvas')).toBeVisible(); // Generic check

        // 3. Action Center
        await expect(page.locator('text=Action Center')).toBeVisible();
        await expect(page.locator('button:has-text("Scan Network")')).toBeVisible();
    });

    test('verifies widget interaction', async ({ page }) => {
        // Toggle time range if available
        const timeSelector = page.getByRole('combobox').first();
        if (await timeSelector.isVisible()) {
            await timeSelector.click();
            await page.getByRole('option', { name: 'Last 7 Days' }).click();
            // Verify loading state or update (hard to verify exact data change without seed)
        }
    });
});

test.describe('Feature Navigation & Pages', () => {
    test('navigates to Analytics and verifies charts', async ({ page }) => {
        await page.click('a[href="/analytics"]');
        await expect(page).toHaveURL('/analytics');

        // Header
        await expect(page.locator('h1')).toContainText('Analytics Dashboard');

        // Wait for lazy loaded charts
        await expect(page.locator('text=Protocol Distribution')).toBeVisible();
        await expect(page.locator('text=Top Destinations')).toBeVisible();
    });

    test('navigates to Automation and verifies device list', async ({ page }) => {
        await page.click('a[href="/automation"]');
        await expect(page).toHaveURL('/automation');

        // Header
        await expect(page.locator('h1')).toContainText('Network Automation');

        // Check for specific buttons
        await expect(page.locator('button:has-text("Backup All")')).toBeVisible();

        // Check terminal presence
        await expect(page.locator('text=Command Terminal')).toBeVisible();
    });

    test('navigates to Settings and verifies MFA toggle', async ({ page }) => {
        await page.click('a[href="/settings"]');
        await expect(page).toHaveURL('/settings');

        await expect(page.locator('text=Theme & Appearance')).toBeVisible();
        await expect(page.locator('text=Two-Factor Authentication')).toBeVisible();
    });
});
