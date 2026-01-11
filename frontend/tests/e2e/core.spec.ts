import { test, expect } from '@playwright/test';

/**
 * Core E2E Tests for Campus NMS
 * Tests critical user flows for production readiness
 */

test.describe('Authentication Flow', () => {
    test('should show login page', async ({ page }) => {
        await page.goto('/login');
        await expect(page).toHaveTitle(/Campus NMS|Login/i);
        await expect(page.locator('input[type="email"], input[name="email"], input[name="username"]')).toBeVisible();
        await expect(page.locator('input[type="password"]')).toBeVisible();
    });

    test('should redirect unauthenticated users to login', async ({ page }) => {
        await page.goto('/dashboard');
        // Should redirect to login
        await expect(page).toHaveURL(/login/);
    });

    test('should show error on invalid credentials', async ({ page }) => {
        await page.goto('/login');
        await page.fill('input[type="email"], input[name="email"], input[name="username"]', 'invalid@test.com');
        await page.fill('input[type="password"]', 'wrongpassword');
        await page.click('button[type="submit"]');

        // Should show error message
        await expect(page.locator('text=/invalid|error|incorrect/i')).toBeVisible({ timeout: 5000 });
    });
});

test.describe('Dashboard', () => {
    test.beforeEach(async ({ page }) => {
        // Login before each test
        await page.goto('/login');
        await page.fill('input[type="email"], input[name="email"], input[name="username"]', 'admin_core');
        await page.fill('input[type="password"]', 'DevAdmin@Cniap2025!');
        await page.click('button[type="submit"]');
        await page.waitForURL(/dashboard/, { timeout: 10000 });
    });

    test('should display dashboard after login', async ({ page }) => {
        await expect(page).toHaveURL(/dashboard/);
        // Dashboard should have widgets
        await expect(page.locator('[data-testid="widget"], .widget, .dashboard-widget')).toBeVisible({ timeout: 10000 });
    });

    test('should have working sidebar navigation', async ({ page }) => {
        const sidebar = page.locator('nav, aside, [role="navigation"]');
        await expect(sidebar).toBeVisible();

        // Check for navigation items
        await expect(page.locator('text=/dashboard|monitoring|users|sessions/i').first()).toBeVisible();
    });

    test('should open command palette with Cmd+K', async ({ page }) => {
        await page.keyboard.press('Meta+k');
        // Check for command palette
        await expect(page.locator('[role="dialog"], [data-cmdk-dialog], .command-menu')).toBeVisible({ timeout: 3000 });
    });
});

test.describe('RADIUS Users Page', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/login');
        await page.fill('input[type="email"], input[name="email"], input[name="username"]', 'admin_core');
        await page.fill('input[type="password"]', 'DevAdmin@Cniap2025!');
        await page.click('button[type="submit"]');
        await page.waitForURL(/dashboard/, { timeout: 10000 });
    });

    test('should navigate to RADIUS users', async ({ page }) => {
        await page.goto('/radius-users');
        await expect(page).toHaveURL(/radius-users/);

        // Should have a table or list
        await expect(page.locator('table, [role="table"], .data-table')).toBeVisible({ timeout: 10000 });
    });
});

test.describe('Sessions Page', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/login');
        await page.fill('input[type="email"], input[name="email"], input[name="username"]', 'admin_core');
        await page.fill('input[type="password"]', 'DevAdmin@Cniap2025!');
        await page.click('button[type="submit"]');
        await page.waitForURL(/dashboard/, { timeout: 10000 });
    });

    test('should display active sessions', async ({ page }) => {
        await page.goto('/sessions');
        await expect(page).toHaveURL(/sessions/);

        // Should have session list or empty state
        await expect(page.locator('table, [role="table"], .empty-state, text=/no sessions/i')).toBeVisible({ timeout: 10000 });
    });
});

test.describe('API Health', () => {
    test('backend health endpoint should respond', async ({ request }) => {
        const response = await request.get('http://localhost:8000/health');
        expect(response.ok()).toBeTruthy();
        const body = await response.json();
        expect(body.status).toBe('healthy');
    });

    test('API docs should be accessible', async ({ request }) => {
        const response = await request.get('http://localhost:8000/docs');
        expect(response.ok()).toBeTruthy();
    });
});

test.describe('Accessibility', () => {
    test('login page should have proper labels', async ({ page }) => {
        await page.goto('/login');

        // Check for proper form labels
        const emailInput = page.locator('input[type="email"], input[name="email"], input[name="username"]');
        await expect(emailInput).toHaveAttribute('id');

        const passwordInput = page.locator('input[type="password"]');
        await expect(passwordInput).toHaveAttribute('id');
    });
});
