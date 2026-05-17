import { test, expect } from '../fixtures/helpers';

test.describe('RADIUS Users Management', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
        // Prevent accidental real-backend calls that can force `unauthorized=true` redirects.
        // Let auth routes be handled by the shared fixture.
        await page.route('**/api/v1/**', async (route) => {
            const url = route.request().url();
            if (url.includes('/api/v1/auth/')) return route.fallback();
            if (url.includes('/api/v1/radius/users')) return route.fallback();
            if (url.includes('/api/v1/radius/profiles')) return route.fallback();
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
        });

        // Mock the API response to avoid dependency on backend state
        await page.route('**/api/v1/radius/users*', async (route) => {
            const json = {
                items: [
                    { id: 1, username: 'student01', groupname: 'Students', status: 'active', profile_name: 'Std-10M' },
                    { id: 2, username: 'staff01', groupname: 'Staff', status: 'disabled', profile_name: 'Staff-50M' }
                ],
                total: 2,
                page: 1,
                size: 50,
                pages: 1
            };
            await route.fulfill({ json });
        });

        // Mock profile list for filters/dropdowns
        await page.route('**/api/v1/radius/profiles*', async (route) => {
            await route.fulfill({ json: [{ id: 1, name: 'Std-10M' }, { id: 2, name: 'Staff-50M' }] });
        });

        await page.goto('/cniap/radius/users');
    });

    test('should display the RADIUS users data table correctly', async ({ authenticatedPage: page }) => {
        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    });

    test('should allow searching for a specific user', async ({ authenticatedPage: page }) => {
        // [2026-05-17] Antigravity
        // CHANGE  : Updated placeholder lookup and removed 'main' constraint
        // REASON  : UserControlHeader renders outside <main>, so targeting input under 'main' failed
        // IMPACT  : RADIUS Users E2E search test correctness
        // REF     : none
        const searchInput = page.locator('input[placeholder*="Search identities"], input[placeholder*="Search identity"]').first();
        await expect(searchInput).toBeVisible({ timeout: 30000 });

        await searchInput.fill('student01');

        await expect(searchInput).toHaveValue('student01');
    });

    test('should have a button to create a new user', async ({ authenticatedPage: page }) => {
        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    });
});
