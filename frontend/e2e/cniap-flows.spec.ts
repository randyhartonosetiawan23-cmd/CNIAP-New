
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.goto('/');
    if (page.url().includes('/login')) {
        await page.fill('input[type="text"]', 'admin');
        await page.fill('input[type="password"]', 'admin');
        await page.click('button:has-text("Sign In")');
        await expect(page).toHaveURL('/dashboard');
    }
});

test.describe('Critical Business Flows', () => {

    test('Policy Lifecycle: Create -> Deploy -> Delete', async ({ page }) => {
        // 1. Navigate to Policy Page
        await page.click('a[href="/policy"]');
        await expect(page).toHaveURL('/policy');

        // 2. Create New Policy
        await page.click('button:has-text("Create Policy")');

        // Modal interaction
        await page.fill('input[name="name"]', 'E2E-Test-Policy');
        await page.fill('textarea[name="description"]', 'Created by Playwright E2E');
        // Select Action (assuming dropdown or radio)
        // await page.selectOption('select[name="action"]', 'block'); 

        await page.click('button:has-text("Save Policy")');

        // 3. Verify in List
        await expect(page.locator('text=E2E-Test-Policy')).toBeVisible();

        // 4. Deploy Policy
        // Click menu or direct deploy button depending on UI
        const row = page.locator('tr', { hasText: 'E2E-Test-Policy' });
        await row.getByRole('button', { name: /deploy/i }).click();

        // Confirm
        await page.click('button:has-text("Confirm")');
        await expect(page.locator('text=Policy Deployed Successfully')).toBeVisible();

        // 5. Cleanup (Delete)
        await row.getByRole('button', { name: /delete/i }).click();
        await page.click('button:has-text("Confirm")');
        await expect(page.locator('text=E2E-Test-Policy')).not.toBeVisible();
    });

    test('Hotspot Voucher: Generate -> Verify', async ({ page }) => {
        // 1. Navigate to Hotspot
        await page.click('a[href="/hotspot"]');

        // 2. Click Generate Vouchers
        // Assuming there is a tab or button
        // await page.click('text=Vouchers'); 
        await page.click('button:has-text("Generate Voucher")');

        // 3. Fill Form
        await page.fill('input[name="count"]', '1');
        await page.selectOption('select[name="plan_id"]', { index: 0 }); // Select first plan
        await page.click('button:has-text("Generate")');

        // 4. Verify Result
        await expect(page.locator('text=Voucher Generated')).toBeVisible();
        // Check list for new item (regex for code format if possible, or just count increase)
    });

});
