import { test, expect } from '@playwright/test';

/**
 * CNIAP E2E Tests - Basic Smoke Tests
 * 
 * Quick verification that the app is running
 */

test('frontend responds with 200', async ({ page }) => {
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
});

test('login page loads correctly', async ({ page }) => {
  const response = await page.goto('/login');
  expect(response?.status()).toBe(200);
  await expect(page.locator('body')).toBeVisible();
});
