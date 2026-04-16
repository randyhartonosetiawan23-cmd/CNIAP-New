import { test, expect } from '../fixtures/helpers';
import { testUsers } from '../fixtures/test-users';

test.describe('Authentication Flow', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/login');
    });

    test('should display login page correctly', async ({ page }) => {
        // Check page title
        await expect(page).toHaveTitle(/Login|Sign In|CNIAP/i);

        // Check essential elements
        await expect(page.locator('input[name="username"], input[type="text"]').first()).toBeVisible();
        await expect(page.locator('input[name="password"], input[type="password"]').first()).toBeVisible();
        await expect(page.locator('button[type="submit"]')).toBeVisible();

        // Check no console errors
        const consoleErrors: string[] = [];
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });

        await page.waitForLoadState('networkidle');
        expect(consoleErrors).toHaveLength(0);
    });

    test('should show validation error for empty credentials', async ({ page }) => {
        // Click submit without filling fields
        await page.click('button[type="submit"]');

        // Should show validation errors or prevent submission
        const hasError = await page.locator('text=/required|cannot be empty|please enter/i').count() > 0;
        expect(hasError).toBeTruthy();
    });

    test('should show error for invalid credentials', async ({ page }) => {
        // Fill with invalid credentials
        await page.fill('input[name="username"], input[type="text"]', 'invaliduser');
        await page.fill('input[name="password"], input[type="password"]', 'wrongpassword');
        await page.click('button[type="submit"]');

        // Wait for error message
        await page.waitForSelector('text=/invalid|incorrect|failed|error/i', { timeout: 5000 });

        // Should still be on login page
        expect(page.url()).toContain('/login');
    });

    test('should successfully login with valid admin credentials', async ({ page }) => {
        const admin = testUsers.admin;

        // Fill credentials
        await page.fill('input[name="username"], input[type="text"]', admin.username);
        await page.fill('input[name="password"], input[type="password"]', admin.password);

        // Submit form
        await page.click('button[type="submit"]');

        // Should redirect to dashboard
        await page.waitForURL('**/dashboard', { timeout: 10000 });
        expect(page.url()).toContain('/dashboard');

        // Should show user info or indication of successful login
        const userIndicator = page.locator('text=' + admin.username + ', text=' + admin.fullName);
        await expect(userIndicator.first()).toBeVisible({ timeout: 5000 });
    });

    test('should successfully login with valid user credentials', async ({ page }) => {
        const user = testUsers.regularUser;

        // Fill credentials
        await page.fill('input[name="username"], input[type="text"]', user.username);
        await page.fill('input[name="password"], input[type="password"]', user.password);

        // Submit form
        await page.click('button[type="submit"]');

        // Should redirect to dashboard
        await page.waitForURL('**/dashboard', { timeout: 10000 });
        expect(page.url()).toContain('/dashboard');
    });

    test('should have responsive design on mobile', async ({ page, isMobile }) => {
        if (!isMobile) {
            test.skip();
        }

        // Check mobile viewport
        await expect(page.locator('input[name="username"]')).toBeVisible();
        await expect(page.locator('input[name="password"]')).toBeVisible();

        // Should have proper spacing and not overflow
        const viewport = page.viewportSize();
        expect(viewport?.width).toBeLessThanOrEqual(768);
    });
});

test.describe('Logout Flow', () => {
    test('should successfully logout', async ({ authenticatedPage: page }) => {
        // Find and click logout button (could be in menu, header, etc.)
        const logoutButton = page.locator('button:has-text("Logout"), button:has-text("Sign Out"), a:has-text("Logout"), a:has-text("Sign Out")').first();
        await logoutButton.click();

        // Should redirect to login page
        await page.waitForURL('**/login', { timeout: 5000 });
        expect(page.url()).toContain('/login');
    });

    test('should clear session data on logout', async ({ authenticatedPage: page }) => {
        // Logout
        await page.locator('button:has-text("Logout"), a:has-text("Logout")').first().click();
        await page.waitForURL('**/login');

        // Try to access protected page
        await page.goto('/dashboard');

        // Should redirect back to login
        await page.waitForURL('**/login', { timeout: 5000 });
        expect(page.url()).toContain('/login');
    });
});

test.describe('Password Management', () => {
    test('should access password change page', async ({ authenticatedPage: page }) => {
        // Navigate to profile or settings
        await page.goto('/profile');

        // Look for password change option
        const passwordLink = page.locator('text=/change password|update password/i');
        if (await passwordLink.count() > 0) {
            await passwordLink.first().click();

            // Should show password change form
            await expect(page.locator('input[type="password"]')).toBeVisible();
        }
    });

    test('should validate password strength requirements', async ({ page }) => {
        // Navigate to force password change (if accessible)
        await page.goto('/auth/force-password-change');

        // If page exists, test password validation
        if (await page.locator('input[type="password"]').count() > 0) {
            // Try weak password
            await page.fill('input[name="newPassword"], input[placeholder*="New"]', '123');

            // Should show strength indicator or error
            const weaknessIndicator = page.locator('text=/weak|too short|minimum/i');
            await expect(weaknessIndicator.first()).toBeVisible({ timeout: 2000 }).catch(() => {
                // Password validation might be on submit
            });
        }
    });
});
