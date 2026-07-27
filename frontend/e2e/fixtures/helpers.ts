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
        const password = process.env.TEST_USER_PASSWORD ?? '';
        const seededToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJlMmVfdGVzdF91c2VyIiwiZXhwIjo0MTAyNDQ0ODAwfQ.e2e_fixture_no_real_credential';

        await page.route('**/api/v1/auth/login', async (route) => {
            const body = (route.request().postDataJSON?.() as { username?: string; password?: string } | undefined) ?? {};
            const loginUser = body.username ?? username;
            const loginPassword = body.password ?? password;

            if (!loginUser || !loginPassword || loginUser.includes('invalid') || loginPassword.includes('wrong')) {
                await route.fulfill({
                    status: 401,
                    contentType: 'application/json',
                    body: JSON.stringify({ detail: 'Invalid credentials' }),
                });
                return;
            }

            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    access_token: seededToken,
                    user: {
                        id: 1,
                        username: loginUser,
                        role: 'admin',
                        require_password_change: false,
                    },
                }),
            });
        });

        await page.route('**/api/v1/auth/me', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    user: {
                        id: 1,
                        username,
                        role: 'admin',
                        require_password_change: false,
                    },
                }),
            });
        });

        await page.route('**/api/v1/auth/logout', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ success: true }),
            });
        });

        // Seed auth token directly for non-auth flow tests.
        await page.addInitScript((token: string) => {
            window.localStorage.setItem('campus_nms_token', token);
        }, seededToken);

        // [2026-05-17] Antigravity
        // CHANGE  : Added global catch-all mock for non-auth /api/v1/ calls
        // REASON  : Prevent unmocked endpoints from hitting real backend and causing 401 redirects
        // IMPACT  : E2E test isolation and stability
        // REF     : none
        await page.route('**/api/v1/**', async (route) => {
            const url = route.request().url();
            if (url.includes('/api/v1/auth/')) return route.fallback();
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({}),
            });
        });

        console.info(`[E2E] Seeding session for ${username}...`);

        // Avoid booting the entire dashboard shell for every test — it can be slow and flaky in dev mode.
        // Navigate to a lightweight authenticated route instead.
        await page.goto('/cniap/radius/users', { waitUntil: 'domcontentloaded', timeout: 60000 });

        await testFixture(page);
    },

    /**
     * Fixture: adminPage
     * Provides a page with admin user authentication
     */
    adminPage: async ({ page }, testFixture) => {
        const username = process.env.TEST_ADMIN_USERNAME || 'admin_core';
        const seededToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJlMmVfdGVzdF91c2VyIiwiZXhwIjo0MTAyNDQ0ODAwfQ.e2e_fixture_no_real_credential';

        await page.route('**/api/v1/auth/login', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    access_token: seededToken,
                    user: {
                        id: 999,
                        username,
                        role: 'admin',
                        require_password_change: false,
                    },
                }),
            });
        });

        await page.route('**/api/v1/auth/me', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    user: {
                        id: 999,
                        username,
                        role: 'admin',
                        require_password_change: false,
                    },
                }),
            });
        });

        await page.route('**/api/v1/auth/logout', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ success: true }),
            });
        });

        await page.addInitScript((token: string) => {
            window.localStorage.setItem('campus_nms_token', token);
        }, seededToken);

        // [2026-05-17] Antigravity
        // CHANGE  : Added global catch-all mock for non-auth /api/v1/ calls
        // REASON  : Prevent unmocked endpoints from hitting real backend and causing 401 redirects
        // IMPACT  : E2E test isolation and stability
        // REF     : none
        await page.route('**/api/v1/**', async (route) => {
            const url = route.request().url();
            if (url.includes('/api/v1/auth/')) return route.fallback();
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({}),
            });
        });

        console.info(`[E2E] Seeding admin session for ${username}...`);

        await page.goto('/cniap/radius/users', { waitUntil: 'domcontentloaded', timeout: 60000 });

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
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(async () => {
        // Some pages keep live polling sockets open; fallback to a less strict readiness state.
        await page.waitForLoadState('domcontentloaded');
    });
    const loader = page.locator('[aria-label="Loading"], [role="progressbar"], .loading, [class*="loading"], [class*="spinner"]').first();
    await loader.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {
        // Ignore if loader doesn't exist
    });
}
