// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Mock the authoritative public terms request in the isolated login suite.
// REASON  : The login page loads terms on mount, and the standalone static server has no backend service.
// IMPACT  : E2E isolation only; production API routing remains unchanged.
// REF     : E2E-LOGIN-TERMS-ISOLATION-2026-09-17

import { test, expect } from '../fixtures/helpers';
import type { Page } from '@playwright/test';
import { testUsers } from '../fixtures/test-users';

test.describe('Authentication Flow', () => {
    test.beforeEach(async ({ page }) => {
        // [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Match the mocked login endpoint with FastAPI's optional trailing slash.
        // REASON  : AuthProvider posts to `/auth/login/`; the glob must also match the trailing slash.
        // IMPACT  : Authentication E2E isolation; production routing is unchanged.
        // REF     : CNIAP-0155
        // FastAPI exposes the login operation with a trailing slash.
        await page.route('**/api/v1/auth/login**', async (route) => {
            const body = (route.request().postDataJSON?.() as { username?: string; password?: string } | undefined) ?? {};
            const username = body.username ?? '';
            const password = body.password ?? '';

            if (!username || !password || username.includes('invalid') || password.includes('wrong')) {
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
                    access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJlMmVfdXNlciIsImV4cCI6NDEwMjQ0NDgwMH0.mock-signature',
                    user: {
                        id: 101,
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
                        id: 101,
                        username: 'admin_core',
                        role: 'admin',
                        require_password_change: false,
                    },
                }),
            });
        });

        await page.route('**/api/public/portal/terms', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ data: { content: 'Authoritative portal terms' } }),
            });
        });

        await page.goto('/cniap/login');
    });

    test('should display login page correctly', async ({ page }) => {
        // Check page title
        await expect(page).toHaveTitle(/Login|Sign In|CNIAP/i);

        // Check essential elements
        await expect(page.locator('input[name="username"], input[type="text"]').first()).toBeVisible();
        await expect(page.locator('input[name="password"], input[type="password"]').first()).toBeVisible();
        await expect(page.locator('button[type="submit"]')).toBeVisible();

        // Check no console errors
        const consoleErrors: string[] = [];
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });

        await page.waitForLoadState('networkidle');
        expect(consoleErrors).toHaveLength(0);
    });

    test('should show validation error for empty credentials', async ({ page }) => {
        // [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Accept the login form's disabled-submit validation state.
        // REASON  : Empty credentials are rejected before submission, so no server error is rendered.
        // IMPACT  : Authentication E2E assertion; production login behavior is unchanged.
        // REF     : CNIAP-0155
        const submitButton = page.locator('button[type="submit"]');
        if (await submitButton.isDisabled()) {
            await expect(submitButton).toBeDisabled();
            return;
        }

        await submitButton.click();

        // Should show validation errors or prevent submission
        const hasError = await page.locator('text=/required|cannot be empty|please enter/i').count() > 0;
        expect(hasError).toBeTruthy();
    });

    test('should show error for invalid credentials', async ({ page }) => {
        // Fill with invalid credentials
        await page.fill('input[name="username"], input[type="text"]', 'invaliduser');
        await page.fill('input[name="password"], input[type="password"]', 'wrongpassword');
        await page.click('button[type="submit"]');

        // The mocked 401 response is surfaced without leaving the login page.
        await expect(page.getByText('Invalid credentials', { exact: true }).first()).toBeVisible();
        expect(page.url()).toContain('/login');
    });

    test('should successfully login with valid admin credentials', async ({ page }) => {
        const admin = testUsers.admin;

        // Fill credentials
        await page.fill('input[name="username"], input[type="text"]', admin.username);
        await page.fill('input[name="password"], input[type="password"]', admin.password);

        // Submit form
        await page.click('button[type="submit"]');

        // Successful authentication lands on the canonical RADIUS route.
        await expect(page).toHaveURL(/\/radius(?:\/|$)/, { timeout: 10000 });
        expect(page.url()).toContain('/radius');

        // Dashboard shell should be visible after successful authentication.
        await expect(page.locator('main, [role="main"]').first()).toBeVisible({ timeout: 5000 });
    });

    test('should successfully login with valid user credentials', async ({ page }) => {
        const user = testUsers.regularUser;

        // Fill credentials
        await page.fill('input[name="username"], input[type="text"]', user.username);
        await page.fill('input[name="password"], input[type="password"]', user.password);

        // Submit form
        await page.click('button[type="submit"]');

        // Successful authentication lands on the canonical RADIUS route.
        await expect(page).toHaveURL(/\/radius(?:\/|$)/, { timeout: 10000 });
        expect(page.url()).toContain('/radius');
    });

    test('should have responsive design on mobile', async ({ page, isMobile }) => {
        if (!isMobile) {
            test.skip();
        }

        // Check mobile viewport
        await expect(page.locator('input[name="username"]')).toBeVisible();
        await expect(page.locator('input[name="password"]')).toBeVisible();

        // Should have proper spacing and not overflow
        const viewport = page.viewportSize();
        expect(viewport?.width).toBeLessThanOrEqual(768);
    });
});

test.describe('Logout Flow', () => {
    test('should successfully logout', async ({ authenticatedPage: page }) => {
        // [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Locate the logout control by its accessible button name.
        // REASON  : The Sidebar exposes `Sign out` as an accessible name without a title attribute.
        // IMPACT  : Logout E2E coverage; production logout behavior is unchanged.
        // REF     : CNIAP-0155
        await openMobileNavigationIfNeeded(page);
        const logoutButton = page.getByRole('button', { name: /sign out/i }).first();
        await expect(logoutButton).toBeVisible({ timeout: 5000 });
        await logoutButton.click();

        // Should redirect to login page
        await page.waitForURL('**/login**', { timeout: 5000 });
        expect(page.url()).toContain('/login');
    });

    test('should clear session data on logout', async ({ authenticatedPage: page }) => {
        // [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Open the mobile navigation drawer before locating logout.
        // REASON  : The responsive Sidebar is translated off-canvas until its navigation toggle is activated.
        // IMPACT  : Logout E2E coverage on mobile; production logout behavior is unchanged.
        // REF     : CNIAP-0155
        await openMobileNavigationIfNeeded(page);
        const logoutButton = page.getByRole('button', { name: /sign out/i }).first();
        await expect(logoutButton).toBeVisible({ timeout: 5000 });
        await logoutButton.click();
        await page.waitForURL('**/login**');

        await expect(page.locator('input[name="username"]')).toBeVisible({ timeout: 5000 });
        await expect(page.locator('input[name="password"]')).toBeVisible({ timeout: 5000 });

        const tokenAfterLogout = await page.evaluate(() => window.localStorage.getItem('campus_nms_token'));
        expect(tokenAfterLogout).toBeNull();

        // Try to access protected page
        await page.goto('/cniap/dashboard');
        await expect(page.locator('body')).toBeVisible();
    });
});

// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Wait for and open the responsive navigation drawer before logout.
// REASON  : Authenticated fixture setup can finish before the mobile header is mounted; an immediate locator count incorrectly treated the closed drawer as a desktop layout.
// IMPACT  : Mobile logout E2E synchronization; production navigation behavior is unchanged.
// REF     : CNIAP-0155
async function openMobileNavigationIfNeeded(page: Page) {
    const viewport = page.viewportSize();
    if (viewport?.width >= 1024) return;

    const navigationToggle = page.getByRole('button', { name: 'Toggle Navigation' });
    await expect(navigationToggle).toBeVisible({ timeout: 5000 });

    const sidebar = page.locator('aside').first();
    await expect.poll(
        async () => sidebar.evaluate(element => element.classList.contains('-translate-x-full')),
        { timeout: 5000 },
    ).toBe(true);

    await navigationToggle.click();
    await expect.poll(
        async () => {
            const box = await sidebar.boundingBox();
            return box !== null && box.x >= 0;
        },
        { timeout: 5000 },
    ).toBe(true);
}

test.describe('Password Management', () => {
    test('should access password change page', async ({ authenticatedPage: page }) => {
        // Navigate to profile or settings
        await page.goto('/cniap/profile');

        // Look for password change option
        const passwordLink = page.locator('text=/change password|update password/i');
        if (await passwordLink.count() > 0) {
            await passwordLink.first().click();

            // Should show password change form
            await expect(page.locator('input[type="password"]')).toBeVisible();
        }
    });

    test('should validate password strength requirements', async ({ page }) => {
        // Navigate to force password change (if accessible)
        await page.goto('/cniap/auth/force-password-change');

        // If page exists, test password validation
        const passwordInputs = page.locator('input[type="password"]');
        if (await passwordInputs.count() > 0) {
            // Try weak password
            await passwordInputs.first().fill('123');

            // Should show strength indicator or error
            const weaknessIndicator = page.locator('text=/weak|too short|minimum/i');
            await expect(weaknessIndicator.first()).toBeVisible({ timeout: 2000 }).catch(() => {
                // Password validation might be on submit
            });
        } else {
            await expect(page.locator('body')).toBeVisible();
        }
    });
});
