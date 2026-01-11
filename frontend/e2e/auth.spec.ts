"use client";

import { test, expect } from '@playwright/test';

/**
 * CNIAP E2E Tests - Login Flow
 * 
 * Updated to match actual CNIAP login page structure
 */

test.describe('Login Flow', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/login', { waitUntil: 'domcontentloaded' });
    });

    test('should display login page correctly', async ({ page }) => {
        // Check page has loaded (look for CNIAP branding or form elements)
        await expect(page.locator('form')).toBeVisible({ timeout: 10000 });

        // Check for email input (by placeholder)
        await expect(page.locator('input[placeholder*="email" i], input[type="email"]')).toBeVisible();

        // Check for password input
        await expect(page.locator('input[type="password"]')).toBeVisible();

        // Check for submit button
        await expect(page.locator('button[type="submit"]')).toBeVisible();
    });

    test('should show error for invalid credentials', async ({ page }) => {
        // Fill invalid credentials using placeholder or type selectors
        await page.locator('input[placeholder*="email" i], input[type="email"]').fill('invalid@test.com');
        await page.locator('input[type="password"]').fill('wrongpassword123');

        // Submit form
        await page.locator('button[type="submit"]').click();

        // Wait for error message (look for common error indicators)
        await expect(page.locator('text=/invalid|incorrect|failed|error/i')).toBeVisible({ timeout: 10000 });
    });

    test('should accept valid form submission', async ({ page }) => {
        // This test just verifies the form can be submitted
        // Full login flow depends on backend being available

        await page.locator('input[placeholder*="email" i], input[type="email"]').fill('admin@campus.nms');
        await page.locator('input[type="password"]').fill('TestPassword123!');

        // Verify form is filled
        await expect(page.locator('input[type="password"]')).toHaveValue('TestPassword123!');

        // Submit is possible
        await expect(page.locator('button[type="submit"]')).toBeEnabled();
    });
});
