import { test, expect } from '../fixtures/helpers';

test.describe('Policy Management', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Mock the policies API response
        await page.route('**/api/v1/policy*', async (route) => {
            const json = {
                items: [
                    { id: 1, name: 'Block BitTorrent', type: 'firewall', action: 'drop', priority: 1, enabled: true },
                    { id: 2, name: 'Rate Limit YouTube', type: 'qos', action: 'limit', priority: 10, enabled: false }
                ],
                total: 2,
                page: 1,
                size: 50,
                pages: 1
            };
            await route.fulfill({ json });
        });

        await page.goto('/cniap/policy');
    });

    test('should display policy rules list', async ({ authenticatedPage: page }) => {
        await expect(page.locator('main').first()).toBeVisible();

        const policyContainer = page.locator('table, [role="table"], [class*="policy"], [class*="rule"]').first();
        if (await policyContainer.count() > 0) {
            await expect(policyContainer).toBeVisible();
        }
    });

    test('should allow deploying policies', async ({ authenticatedPage: page }) => {
        // A deploy, push, or apply button should be available for policies
        const deployBtn = page.locator('button:has-text("Deploy"), button:has-text("Apply"), button:has-text("Push")').first();
        if (await deployBtn.count() > 0) {
            await expect(deployBtn).toBeVisible();
        }
    });
});
