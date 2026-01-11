import { test, expect } from '@playwright/test';

test.describe('Dashboard Widgets', () => {

    test.beforeEach(async ({ page }) => {
        await page.goto('/dashboard');
        // If auth guard kicks in, we might need to mock auth state or login
        // But assuming dev mode or mock auth for now.
        // Let's do a quick login bypass if needed, or proper login
        await page.route('**/api/v1/auth/login', async route => {
            await route.fulfill({ json: { access_token: 'fake', user: { role: 'admin' } } });
        });

        // Login flow
        if (await page.getByLabel('Email address').isVisible()) {
            await page.getByLabel('Email address').fill('admin@test.com');
            await page.getByLabel('Password').fill('password');
            await page.getByRole('button', { name: 'Sign in' }).click();
        }
    });

    test('Widgets should load without crashing', async ({ page }) => {
        // Wait for grid layout
        await expect(page.locator('.react-grid-layout')).toBeVisible();

        // Check for specific widgets titles usually present
        // (Assuming default widgets)
        // We can check for "Active Sessions", "Network Traffic" etc if they are consistent
        // Or just check that at least one widget is rendered
        await expect(page.locator('.react-grid-item').first()).toBeVisible();
    });

    test('Widget Loading State', async ({ page }) => {
        // We can't easily catch the loading spinner unless we slow down network
        // But we can verify no error boundary is shown
        await expect(page.getByText('Something went wrong')).not.toBeVisible();
    });
});
