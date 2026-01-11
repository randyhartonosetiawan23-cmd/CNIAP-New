import { test, expect } from '@playwright/test';

test.describe('Topology Page', () => {

    test.beforeEach(async ({ page }) => {
        await page.route('**/api/v1/auth/login', async route => {
            await route.fulfill({ json: { access_token: 'fake', user: { role: 'admin' } } });
        });

        // Login and nav
        await page.goto('/auth/login');
        await page.getByLabel('Email address').fill('admin@test.com');
        await page.getByLabel('Password').fill('password');
        await page.getByRole('button', { name: 'Sign in' }).click();
    });

    test('Should render Topology Map when enabled', async ({ page }) => {
        await page.goto('/topology');

        // Mock Zabbix Hosts API to empty to avoid error toast
        await page.route('**/zabbix/hosts', async route => route.fulfill({ json: [] }));

        // Check for map container or title
        await expect(page.getByRole('heading', { name: 'Network Topology' })).toBeVisible();

        // Check if ReactFlow canvas appears (it has specific class or just look for canvas/svg)
        // or the Controls
        await expect(page.locator('.react-flow__renderer')).toBeVisible({ timeout: 10000 });
    });

    test('Should show disabled message when feature is off', async ({ page }) => {
        // Disable feature
        await page.addInitScript(() => {
            localStorage.setItem('feature_flags', JSON.stringify({
                'ui.3d_topology': false
            }));
        });

        await page.goto('/topology');

        // Navigate to "Map" tab if not default
        await page.getByRole('tab', { name: 'Map' }).click();

        await expect(page.getByText('Topology Visualization Disabled')).toBeVisible();
        await expect(page.locator('.react-flow__renderer')).not.toBeVisible();
    });
});
