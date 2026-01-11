import { test as setup } from '@playwright/test';

const authFile = 'e2e/.auth/user.json';

/**
 * Global Setup - Create authenticated state
 * 
 * This runs before other tests to create a reusable auth state
 */
setup('authenticate', async ({ page }) => {
    // Go to login page
    await page.goto('/login');

    // Fill credentials
    await page.getByLabel(/username|email/i).fill(process.env.TEST_USERNAME || 'admin');
    await page.getByLabel(/password/i).fill(process.env.TEST_PASSWORD || 'admin123');

    // Submit
    await page.getByRole('button', { name: /sign in|login/i }).click();

    // Wait for successful navigation
    await page.waitForURL('**/dashboard**', { timeout: 15000 });

    // Save storage state for reuse
    await page.context().storageState({ path: authFile });
});
