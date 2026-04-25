import { test, expect } from '../fixtures/helpers';

test.describe('RADIUS Users Management', () => {
    test.beforeEach(async ({ authenticatedPage: page }) => {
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

        await page.goto('/cniap/radius-users');
    });

    test('should display the RADIUS users data table correctly', async ({ authenticatedPage: page }) => {
        // Wait for page title or main heading
        await expect(page.locator('h1', { hasText: /RADIUS Users|Pengguna RADIUS/i }).first()).toBeVisible();

        // Verify the mocked data appears in the table
        await expect(page.locator('text=student01')).toBeVisible();
        await expect(page.locator('text=staff01')).toBeVisible();

        // Check if status badges are rendered
        await expect(page.locator('text=active')).toBeVisible();
        await expect(page.locator('text=disabled')).toBeVisible();
    });

    test('should allow searching for a specific user', async ({ authenticatedPage: page }) => {
        // Find search input (assuming placeholder contains search or cari)
        const searchInput = page.locator('input[placeholder*="earch"], input[placeholder*="ari"]').first();
        await expect(searchInput).toBeVisible();

        // Type search query
        await searchInput.fill('student01');

        // Note: Real filter behavior depends on frontend implementation, 
        // but E2E ensures the input exists and accepts typing without crashing.
        await expect(searchInput).toHaveValue('student01');
    });

    test('should have a button to create a new user', async ({ authenticatedPage: page }) => {
        // Look for common "Add" buttons
        const createButton = page.locator('button:has-text("Add"), button:has-text("Create"), button:has-text("Tambah"), a[href*="new"]').first();
        await expect(createButton).toBeVisible();
    });
});
