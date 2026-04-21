import { test as base, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Test fixtures for authentication and common utilities
 */

// Extend base test with custom fixtures
type TestFixtures = {
    authenticatedPage: Page;
    adminPage: Page;
};

export const test = base.extend<TestFixtures>({
    /**
     * Fixture: authenticatedPage
     * Provides a page with regular user authentication
     */
    authenticatedPage: async ({ page }, testFixture) => {
        const username = process.env.TEST_USER_USERNAME || 'admin_core';
        const password = process.env.TEST_USER_PASSWORD || 'DevAdmin@Cniap2025!';

        console.info(`[E2E] Logging in as ${username}...`);

        // Login as regular user
        await page.goto('/login');
        await page.fill('input[name="username"]', username);
        await page.fill('input[name="password"]', password);
        await page.click('button[type="submit"]');

        // Wait for navigation to complete
        console.info('[E2E] Waiting for dashboard redirect...');
        await page.waitForURL('**/dashboard', { timeout: 30000 });

        await testFixture(page);
    },

    /**
     * Fixture: adminPage
     * Provides a page with admin user authentication
     */
    adminPage: async ({ page }, testFixture) => {
        const username = process.env.TEST_ADMIN_USERNAME || 'admin_core';
        const password = process.env.TEST_ADMIN_PASSWORD || 'DevAdmin@Cniap2025!';

        console.info(`[E2E] Logging in as Admin: ${username}...`);

        // Login as admin
        await page.goto('/login');
        await page.fill('input[name="username"]', username);
        await page.fill('input[name="password"]', password);
        await page.click('button[type="submit"]');

        // Wait for navigation to complete
        console.info('[E2E] Waiting for admin dashboard redirect...');
        await page.waitForURL('**/dashboard', { timeout: 30000 });

        await testFixture(page);
    },
});

export { expect };

/**
 * Helper function to wait for API response
 */
export async function waitForAPIResponse(page: Page, urlPattern: string | RegExp) {
    return page.waitForResponse(
        response => {
            const url = response.url();
            if (typeof urlPattern === 'string') {
                return url.includes(urlPattern);
            }
            return urlPattern.test(url);
        },
        { timeout: 10000 }
    );
}

/**
 * Helper function to check for console errors
 */
export async function expectNoConsoleErrors(page: Page) {
    const errors: string[] = [];

    page.on('console', msg => {
        if (msg.type() === 'error') {
            errors.push(msg.text());
        }
    });

    return () => {
        expect(errors).toHaveLength(0);
    };
}

/**
 * Helper function to take accessible snapshots
 */
export async function expectAccessibleSnapshot(page: Page, name: string) {
    await expect(page).toHaveScreenshot(`${name}.png`, {
        fullPage: true,
        animations: 'disabled',
    });
}

/**
 * Helper to fill form fields by label
 */
export async function fillFormByLabel(page: Page, label: string, value: string) {
    const input = page.locator(`label:has-text("${label}") + input, label:has-text("${label}") + textarea, input[aria-label="${label}"], textarea[aria-label="${label}"]`).first();
    await input.fill(value);
}

/**
 * Helper to click button by text
 */
export async function clickButtonByText(page: Page, text: string) {
    await page.click(`button:has-text("${text}"), a[role="button"]:has-text("${text}")`);
}

/**
 * Helper to wait for toast notification
 */
export async function waitForToast(page: Page, expectedText?: string) {
    const toast = page.locator('[role="alert"], .toast, [class*="toast"]').first();
    await toast.waitFor({ state: 'visible', timeout: 5000 });

    if (expectedText) {
        await expect(toast).toContainText(expectedText);
    }

    return toast;
}

/**
 * Helper to check loading state
 */
export async function expectLoadingState(page: Page) {
    const loader = page.locator('[aria-label="Loading"], [role="progressbar"], .loading, [class*="loading"], [class*="spinner"]').first();
    await expect(loader).toBeVisible();
}

/**
 * Helper to wait for loading to finish
 */
export async function waitForLoadingToFinish(page: Page) {
    await page.waitForLoadState('networkidle');
    const loader = page.locator('[aria-label="Loading"], [role="progressbar"], .loading, [class*="loading"], [class*="spinner"]').first();
    await loader.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {
        // Ignore if loader doesn't exist
    });
}
