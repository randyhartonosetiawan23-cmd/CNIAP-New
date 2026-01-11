import { test, expect } from '@playwright/test';

test.describe('Authentication Flow', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/auth/login');
    });

    test('should display login form', async ({ page }) => {
        await expect(page.getByRole('heading', { name: 'Sign in to CNIAP' })).toBeVisible();
        await expect(page.getByLabel('Email address')).toBeVisible();
        await expect(page.getByLabel('Password')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    });

    test('should show error on invalid credentials', async ({ page }) => {
        await page.getByLabel('Email address').fill('invalid@example.com');
        await page.getByLabel('Password').fill('WrongPass123!');
        await page.getByRole('button', { name: 'Sign in' }).click();

        // Expect error toast or message
        await expect(page.getByText('Invalid credentials')).toBeVisible();
    });

    test('should redirect to dashboard on successful login', async ({ page }) => {
        // Note: Mocking API response for specialized E2E if backend not running
        await page.route('**/api/v1/auth/login', async route => {
            const json = {
                access_token: 'fake_token',
                token_type: 'bearer',
                user: { name: 'Admin User', role: 'admin' }
            };
            await route.fulfill({ json });
        });

        await page.getByLabel('Email address').fill('admin@campus.nms');
        await page.getByLabel('Password').fill('CorrectPass123!');
        await page.getByRole('button', { name: 'Sign in' }).click();

        await expect(page).toHaveURL('/dashboard');
    });
});
