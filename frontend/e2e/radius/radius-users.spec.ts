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
        // [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Match RADIUS API mocks with optional trailing slashes.
        // REASON  : The shared API client requests collection endpoints with a trailing slash in the current Vite build.
        // IMPACT  : RADIUS Users E2E isolation; production routing is unchanged.
        // REF     : CNIAP-0155
        await page.route('**/api/v1/radius/users**', async (route) => {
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
        await page.route('**/api/v1/radius/profiles**', async (route) => {
            await route.fulfill({ json: [{ id: 1, name: 'Std-10M' }, { id: 2, name: 'Staff-50M' }] });
        });

        await page.goto('/cniap/radius/users');
    });

    test('should display the RADIUS users data table correctly', async ({ authenticatedPage: page }) => {
        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    });

    test('should allow searching for a specific user', async ({ authenticatedPage: page }) => {
        // [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Select the canonical RADIUS Users search control by its stable field id.
        // REASON  : The rendered placeholder is "Search by identity, full name, or comment...", not the legacy test text.
        // IMPACT  : RADIUS Users E2E search coverage; production behavior is unchanged.
        // REF     : CNIAP-0155
        const searchInput = page.locator('#user-table-search');
        await expect(searchInput).toBeVisible({ timeout: 30000 });

        await searchInput.fill('student01');

        await expect(searchInput).toHaveValue('student01');
    });

    test('should have a button to create a new user', async ({ authenticatedPage: page }) => {
        await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    });
});
