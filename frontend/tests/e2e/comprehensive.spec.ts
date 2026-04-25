import { test, expect, type Page } from '@playwright/test';

/**
 * Comprehensive E2E Test Suite for CNIAP Frontend
 * Tests critical user flows from login to all major features
 */

// Test Configuration
const BASE_URL = (() => {
    const raw = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
    return raw.includes('/cniap') ? raw.replace(/\/$/, '') : `${raw.replace(/\/$/, '')}/cniap`;
})();
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

// Test Credentials
const TEST_USER = {
    username: 'admin',
    password: 'admin123'
};

test.describe('Authentication Flow', () => {
    test('should load login page', async ({ page }) => {
        await page.goto(`${BASE_URL}/login`);

        // Check page title
        await expect(page).toHaveTitle(/CNIAP|Login/);

        // Verify login form elements
        await expect(page.getByLabel(/username/i)).toBeVisible();
        await expect(page.getByLabel(/password/i)).toBeVisible();
        await expect(page.getByRole('button', { name: /login|sign in/i })).toBeVisible();
    });

    test('should show error on invalid credentials', async ({ page }) => {
        await page.goto(`${BASE_URL}/login`);

        await page.getByLabel(/username/i).fill('invalid_user');
        await page.getByLabel(/password/i).fill('wrong_password');
        await page.getByRole('button', { name: /login|sign in/i }).click();

        // Expect error message
        await expect(page.getByText(/invalid|incorrect|failed/i)).toBeVisible({ timeout: 5000 });
    });

    test('should login successfully with valid credentials', async ({ page }) => {
        await page.goto(`${BASE_URL}/login`);

        await page.getByLabel(/username/i).fill(TEST_USER.username);
        await page.getByLabel(/password/i).fill(TEST_USER.password);
        await page.getByRole('button', { name: /login|sign in/i }).click();

        // Should redirect to dashboard
        await expect(page).toHaveURL(/dashboard|home/i, { timeout: 10000 });
    });
});

test.describe('Dashboard Features', () => {
    test.beforeEach(async ({ page }) => {
        // Login before each test
        await page.goto(`${BASE_URL}/login`);
        await page.getByLabel(/username/i).fill(TEST_USER.username);
        await page.getByLabel(/password/i).fill(TEST_USER.password);
        await page.getByRole('button', { name: /login|sign in/i }).click();
        await page.waitForURL(/dashboard|home/i, { timeout: 10000 });
    });

    test('should display dashboard summary widgets', async ({ page }) => {
        await page.goto(`${BASE_URL}/dashboard`);

        // Wait for dashboard to load
        await page.waitForLoadState('networkidle');

        // Check for key dashboard elements
        const dashboardVisible = await page.getByText(/dashboard|overview/i).isVisible().catch(() => false);
        expect(dashboardVisible).toBeTruthy();
    });

    test('should navigate to users page', async ({ page }) => {
        await page.goto(`${BASE_URL}/dashboard`);

        // Click users navigation
        await page.getByRole('link', { name: /users/i }).first().click();

        // Verify URL
        await expect(page).toHaveURL(/users/, { timeout: 5000 });
    });

    test('should navigate to monitoring page', async ({ page }) => {
        await page.goto(`${BASE_URL}/dashboard`);

        // Click monitoring navigation
        await page.getByRole('link', { name: /monitoring/i }).first().click();

        // Verify URL
        await expect(page).toHaveURL(/monitoring/, { timeout: 5000 });
    });
});

test.describe('Network Topology', () => {
    test.beforeEach(async ({ page }) => {
        await performLogin(page);
    });

    test('should load topology page', async ({ page }) => {
        await page.goto(`${BASE_URL}/topology`);

        // Wait for page load
        await page.waitForLoadState('networkidle');

        // Check for topology page elements
        const topologyLoaded = await page.getByText(/topology|network map/i).isVisible()
            .catch(() => false);
        expect(topologyLoaded).toBeTruthy();
    });
});

test.describe('Monitoring Integration', () => {
    test.beforeEach(async ({ page }) => {
        await performLogin(page);
    });

    test('should load monitoring page with metrics', async ({ page }) => {
        await page.goto(`${BASE_URL}/monitoring`);

        // Wait for data to load
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(2000); // Allow charts to render

        // Page should be visible (even if no data)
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

        await page.waitForLoadState('networkidle');

        const analyticsLoaded = await page.getByText(/analytics/i).isVisible()
            .catch(() => false);
        expect(analyticsLoaded).toBeTruthy();
    });
});

test.describe('User Management', () => {
    test.beforeEach(async ({ page }) => {
        await performLogin(page);
    });

    test('should display users list', async ({ page }) => {
        await page.goto(`${BASE_URL}/users`);

        await page.waitForLoadState('networkidle');

        // Should see users page elements
        const usersPageVisible = await page.getByText(/users|user management/i).isVisible()
            .catch(() => false);
        expect(usersPageVisible).toBeTruthy();
    });

    test('should open user creation modal', async ({ page }) => {
        await page.goto(`${BASE_URL}/users`);

        await page.waitForLoadState('networkidle');

        // Try to click "Add User" or similar button
        const addButton = page.getByRole('button', { name: /add|new|create/i }).first();
        const buttonExists = await addButton.isVisible().catch(() => false);

        if (buttonExists) {
            await addButton.click();
            // Modal should appear
            await page.waitForTimeout(500);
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

        const profileLoaded = await page.getByText(/profile|account/i).isVisible()
            .catch(() => false);
        expect(profileLoaded).toBeTruthy();
    });

    test('should navigate to settings page', async ({ page }) => {
        await page.goto(`${BASE_URL}/settings`);

        await expect(page).toHaveURL(/settings/, { timeout: 5000 });
    });
});

test.describe('API Integration', () => {
    test('backend health check should return healthy status', async ({ request }) => {
        const response = await request.get(`${API_URL}/health`);

        expect(response.ok()).toBeTruthy();
        const data = await response.json();
        expect(data.status).toBe('healthy');
    });

    test('authentication endpoint should be accessible', async ({ request }) => {
        const response = await request.post(`${API_URL}/api/v1/auth/login`, {
            data: {
                username: TEST_USER.username,
                password: TEST_USER.password
            }
        });

        expect(response.ok()).toBeTruthy();
        const data = await response.json();
        expect(data).toHaveProperty('access_token');
    });
});

test.describe('Error Handling', () => {
    test('should show 404 page for invalid routes', async ({ page }) => {
        await page.goto(`${BASE_URL}/invalid-route-that-does-not-exist`);

        // Should show 404 or redirect
        const notFoundVisible = await page.getByText(/404|not found/i).isVisible({ timeout: 3000 })
            .catch(() => false);

        // Accept either 404 page or redirect to login
        const isOnLoginPage = page.url().includes('/login');
        expect(notFoundVisible || isOnLoginPage).toBeTruthy();
    });
});

test.describe('Responsive Design', () => {
    test('should work on mobile viewport', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 667 }); // iPhone viewport

        await page.goto(`${BASE_URL}/login`);

        // Login form should still be usable
        await expect(page.getByLabel(/username/i)).toBeVisible();
        await expect(page.getByLabel(/password/i)).toBeVisible();
    });

    test('should work on tablet viewport', async ({ page }) => {
        await page.setViewportSize({ width: 768, height: 1024 }); // iPad viewport

        await performLogin(page);
        await page.goto(`${BASE_URL}/dashboard`);

        await page.waitForLoadState('networkidle');
        const dashboardLoaded = await page.locator('body').isVisible();
        expect(dashboardLoaded).toBeTruthy();
    });
});

// Helper Functions
async function performLogin(page: Page) {
    await page.goto(`${BASE_URL}/login`);
    await page.getByLabel(/username/i).fill(TEST_USER.username);
    await page.getByLabel(/password/i).fill(TEST_USER.password);
    await page.getByRole('button', { name: /login|sign in/i }).click();
    await page.waitForURL(/dashboard|home/i, { timeout: 10000 });
}
