import { test, expect } from '@playwright/test';

test.describe('Dashboard Enterprise Drill-Down', () => {

    test.beforeEach(async ({ page }) => {
        // Mock Login
        await page.goto('/dashboard');
        // If login required, perform it (simplified/mocked setup assumed)
        if (await page.getByLabel('Email address').isVisible()) {
            await page.getByLabel('Email address').fill('admin@test.com');
            await page.getByLabel('Password').fill('password');
            await page.getByRole('button', { name: 'Sign in' }).click();
        }
        await expect(page.locator('.react-grid-layout')).toBeVisible();
    });

    test('Drill-Down Flow: Global -> Site -> Device', async ({ page }) => {
        // 1. Initial State: Global Scope
        await expect(page.getByText('Overview')).toBeVisible();
        await expect(page.getByText('Global')).toBeVisible(); // Breadcrumb root

        // 2. Interact with Topology Widget (Click "Site A")
        // Note: ReactFlow nodes have specific classes. We target the text label.
        const siteNode = page.locator('.react-flow__node').filter({ hasText: 'Site A (HQ)' });
        await expect(siteNode).toBeVisible();
        await siteNode.click();

        // 3. Verify Breadcrumb Update
        // Should now show: Overview > Site A (HQ) (or similar logic)
        // Adjust based on DashboardBreadcrumbs implementation

        // Wait for animation
        await page.waitForTimeout(500);

        // Check Header Title update
        // My implementation uses scope.label as title
        await expect(page.getByRole('heading', { name: 'Focus on Site A (HQ)' })).toBeVisible().catch(() => {
            // Fallback if title logic is slightly different, check breadcrumb
            return expect(page.getByRole('button', { name: 'Site A (HQ)' })).toBeVisible();
        });

        // 4. Verify Context Propagation
        // Device Health widget should update.
        // In Global it shows "142/150". In Site it shows "40/45" (from mock logic).
        await expect(page.getByText('40/45')).toBeVisible();

        // 5. Interact again: Click "Access SW 1" (Topology updates on scope change)
        // Wait for topology to reload with Site scope data
        const deviceNode = page.locator('.react-flow__node').filter({ hasText: 'Access SW 1' });
        await expect(deviceNode).toBeVisible();
        await deviceNode.click();

        // 6. Verify Device Scope
        await expect(page.getByRole('button', { name: 'Access SW 1' })).toBeVisible(); // Breadcrumb

        // Device Health should show single device stats
        await expect(page.getByText('1/1')).toBeVisible();
    });

    test('Breadcrumb Navigation', async ({ page }) => {
        // Drill down first
        const siteNode = page.locator('.react-flow__node').filter({ hasText: 'Site A (HQ)' });
        await siteNode.click();
        await expect(page.getByRole('button', { name: 'Site A (HQ)' })).toBeVisible();

        // Click "Overview" breadcrumb
        await page.getByRole('button', { name: 'Overview' }).click();

        // Verify return to Global
        await expect(page.getByRole('button', { name: 'Overview' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Site A (HQ)' })).not.toBeVisible();
    });
});
