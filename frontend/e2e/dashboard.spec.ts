import { test, expect } from '@playwright/test';

/**
 * CNIAP E2E Tests - Dashboard Flow
 * 
 * Note: These tests require authentication.
 * Run auth.setup.ts first to create auth state, or test unauthenticated redirect.
 */

test.describe('Dashboard', () => {
    test('should redirect to login when not authenticated', async ({ page }) => {
        await page.goto('/dashboard');

        // Should redirect to login page
        await expect(page).toHaveURL(/login/, { timeout: 10000 });
    });

    test('should have accessible routing', async ({ page }) => {
        // Test that pages are accessible (returns 200, not 500)
        const response = await page.goto('/dashboard');
        expect(response?.status()).toBeLessThan(500);
    });

    test('should have working login page navigation', async ({ page }) => {
        await page.goto('/login');

        // Verify login page loaded
        await expect(page.locator('form')).toBeVisible({ timeout: 10000 });
    });
});
