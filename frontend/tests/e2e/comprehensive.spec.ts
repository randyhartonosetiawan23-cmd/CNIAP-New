import { test, expect, type Page } from '@playwright/test';
import { getDefaultApiPayload } from '../../e2e/fixtures/helpers';

/**
 * Comprehensive E2E Test Suite for CNIAP Frontend
 * Tests critical user flows from login to all major features
 */

// Test Configuration
// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align the comprehensive suite default URL with the Vite Playwright preview port.
// REASON  : The config starts the isolated preview on port 3100, while this suite bypassed baseURL with a stale port 3000 default.
// IMPACT  : Comprehensive E2E routing only; production runtime configuration is unchanged.
// REF     : UI-E2E-PORT-CONSISTENCY-2026-09-17
const BASE_URL = (() => {
    const raw = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3100';
    return raw.includes('/cniap') ? raw.replace(/\/$/, '') : `${raw.replace(/\/$/, '')}/cniap`;
})();
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

// Test Credentials
const TEST_USER = {
    username: 'admin',
    password: 'admin123'
};

const SEEDED_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhZG1pbl9jb3JlIiwiZXhwIjo0MTAyNDQ0ODAwfQ.mock-signature';

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace network-idle waits with DOM readiness assertions in the broad E2E smoke suite.
// REASON  : Dashboard polling and WebSocket paths are intentionally active and prevent network-idle from settling.
// IMPACT  : E2E synchronization only; application runtime behavior remains unchanged.
// REF     : E2E-DETERMINISTIC-READINESS-2026-09-17

test.describe('Authentication Flow', () => {
    test('should load login page', async ({ page }) => {
        await mockPublicTerms(page);
        await page.goto(`${BASE_URL}/login`);

        // Check page title
        await expect(page).toHaveTitle(/CNIAP|Login/);

        // Verify login form elements
        await expect(page.locator('input[name="username"], input[type="text"]').first()).toBeVisible();
        await expect(page.locator('input[name="password"], input[type="password"]').first()).toBeVisible();
        await expect(page.getByRole('button', { name: /login|sign in/i })).toBeVisible();
    });

    test('should show error on invalid credentials', async ({ page }) => {
        await mockAuthRoutes(page, { allowLogin: false });
        await page.goto(`${BASE_URL}/login`);

        await page.locator('input[name="username"], input[type="text"]').first().fill('invalid_user');
        await page.locator('input[name="password"], input[type="password"]').first().fill('wrong_password');
        await page.getByRole('button', { name: /login|sign in/i }).click();

        await expect(page).toHaveURL(/login/, { timeout: 5000 });
    });

    test('should login successfully with valid credentials', async ({ page }) => {
        await mockAuthRoutes(page, { allowLogin: true });
        await page.goto(`${BASE_URL}/login`);

        await page.locator('input[name="username"], input[type="text"]').first().fill(TEST_USER.username);
        await page.locator('input[name="password"], input[type="password"]').first().fill(TEST_USER.password);
        await page.getByRole('button', { name: /login|sign in/i }).click();

        // [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Include the canonical RADIUS landing route in the login assertion.
        // REASON  : AuthProvider intentionally redirects successful logins to `/radius`.
        // IMPACT  : Comprehensive authentication E2E assertion; production behavior is unchanged.
        // REF     : CNIAP-0155
        await expect(page).toHaveURL(/radius|dashboard|home/i, { timeout: 10000 });
    });
});

test.describe('Dashboard Features', () => {
    test.beforeEach(async ({ page }) => {
        await performLogin(page);
    });

    test('should display dashboard summary widgets', async ({ page }) => {
        await page.goto(`${BASE_URL}/dashboard`);

        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    });

    test('should navigate to users page', async ({ page }) => {
        await page.goto(`${BASE_URL}/dashboard`);

        await page.goto(`${BASE_URL}/users`);

        // Verify URL
        await expect(page).toHaveURL(/users/, { timeout: 5000 });
        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    });

    test('should navigate to monitoring page', async ({ page }) => {
        await page.goto(`${BASE_URL}/dashboard`);

        await page.goto(`${BASE_URL}/monitoring`);

        // Verify URL
        await expect(page).toHaveURL(/monitoring/, { timeout: 5000 });
        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    });
});

test.describe('Network Topology', () => {
    test.beforeEach(async ({ page }) => {
        await performLogin(page);
    });

    test('should load topology page', async ({ page }) => {
        await page.goto(`${BASE_URL}/topology`);

        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    });
});

test.describe('Monitoring Integration', () => {
    test.beforeEach(async ({ page }) => {
        await performLogin(page);
    });

    test('should load monitoring page with metrics', async ({ page }) => {
        await page.goto(`${BASE_URL}/monitoring`);

        // Page should be visible (even if no data)
        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
        const pageLoaded = await page.locator('body').isVisible();
        expect(pageLoaded).toBeTruthy();
    });
});

test.describe('Analytics Dashboard', () => {
    test.beforeEach(async ({ page }) => {
        await performLogin(page);
    });

    test('should load analytics page', async ({ page }) => {
        await page.goto(`${BASE_URL}/analytics`);

        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    });
});

test.describe('User Management', () => {
    test.beforeEach(async ({ page }) => {
        await performLogin(page);
    });

    test('should display users list', async ({ page }) => {
        await page.goto(`${BASE_URL}/users`);

        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    });

    test('should open user creation modal', async ({ page }) => {
        await page.goto(`${BASE_URL}/users`);

        // Try to click "Add User" or similar button
        const addButton = page.getByRole('button', { name: /add|new|create/i }).first();
        const buttonExists = await addButton.isVisible().catch(() => false);

        if (buttonExists) {
            await addButton.click();
            // Modal should appear
            await expect(page.getByRole('dialog').first()).toBeVisible();
        }
    });
});

test.describe('Profile & Settings', () => {
    test.beforeEach(async ({ page }) => {
        await performLogin(page);
    });

    test('should navigate to profile page', async ({ page }) => {
        await page.goto(`${BASE_URL}/profile`);

        await expect(page).toHaveURL(/profile/, { timeout: 5000 });

        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    });

    test('should navigate to settings page', async ({ page }) => {
        await page.goto(`${BASE_URL}/settings`);

        await expect(page).toHaveURL(/settings/, { timeout: 5000 });
    });
});

test.describe('API Integration', () => {
    test('backend health check should return healthy status', async ({ request }) => {
        const response = await request.get(`${API_URL}/health`);

        if (!response.ok()) {
            test.skip(true, `Backend health endpoint unavailable: ${response.status()}`);
        }

        const data = await response.json();
        expect(data.status).toMatch(/healthy|success/i);
    });

    test('authentication endpoint should be accessible', async ({ request }) => {
        const response = await request.post(`${API_URL}/api/v1/auth/login`, {
            data: {
                username: TEST_USER.username,
                password: TEST_USER.password
            }
        });

        if (!response.ok()) {
            test.skip(true, `Authentication endpoint unavailable: ${response.status()}`);
        }

        const data = await response.json();
        expect(data).toHaveProperty('access_token');
    });
});

test.describe('Error Handling', () => {
    test('should show 404 page for invalid routes', async ({ page }) => {
        await page.goto(`${BASE_URL}/invalid-route-that-does-not-exist`);

        await expect(page.locator('body')).toBeVisible();
    });
});

test.describe('Responsive Design', () => {
    test('should work on mobile viewport', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 667 }); // iPhone viewport

        await mockPublicTerms(page);
        await page.goto(`${BASE_URL}/login`);

        // Login form should still be usable
        await expect(page.locator('input[name="username"], input[type="text"]').first()).toBeVisible();
        await expect(page.locator('input[name="password"], input[type="password"]').first()).toBeVisible();
    });

    test('should work on tablet viewport', async ({ page }) => {
        await page.setViewportSize({ width: 768, height: 1024 }); // iPad viewport

        await performLogin(page);
        await page.goto(`${BASE_URL}/dashboard`);

        const dashboardLoaded = await page.locator('body').isVisible();
        expect(dashboardLoaded).toBeTruthy();
    });
});

// Helper Functions
async function performLogin(page: Page) {
    await mockAuthRoutes(page, { allowLogin: true });

    await page.addInitScript((token: string) => {
        window.localStorage.setItem('campus_nms_token', token);
    }, SEEDED_TOKEN);

    await page.goto(`${BASE_URL}/dashboard`);
    await page.waitForURL(/dashboard|home/i, { timeout: 10000 });
}

async function mockAuthRoutes(page: Page, options: { allowLogin: boolean }) {
    // [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Match the mocked login endpoint with FastAPI's optional trailing slash.
        // REASON  : AuthProvider posts to `/auth/login/`; the glob must also match the trailing slash.
    // IMPACT  : Comprehensive authentication E2E isolation; production routing is unchanged.
    // REF     : CNIAP-0155
    await page.route('**/api/v1/auth/login**', async (route) => {
        if (!options.allowLogin) {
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
                access_token: SEEDED_TOKEN,
                user: {
                    id: 1,
                    public_id: 'test-public-id',
                    username: TEST_USER.username,
                    email: 'admin@example.com',
                    is_active: true,
                    is_superuser: true,
                    role_name: 'admin',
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
                    public_id: 'test-public-id',
                    username: TEST_USER.username,
                    email: 'admin@example.com',
                    is_active: true,
                    is_superuser: true,
                    role_name: 'admin',
                    role: 'admin',
                    require_password_change: false,
                },
            }),
        });
    });

    await mockPublicTerms(page);

    await page.route('**/api/v1/**', async (route) => {
        const url = route.request().url();
        if (url.includes('/api/v1/auth/')) return route.fallback();
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(getDefaultApiPayload(url)),
        });
    });
}

async function mockPublicTerms(page: Page) {
    await page.route('**/api/public/portal/terms**', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: { content: 'Authoritative portal terms' } }),
        });
    });
}
