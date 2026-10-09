import { test, expect } from '../fixtures/helpers';

test.describe('RADIUS Users Management', () => {
  test.beforeEach(async ({ authenticatedPage: page }) => {
    await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { user: {
      id: 1, username: 'Fixture operator', is_superuser: false, permissions: ['radius:read', 'radius:write'], require_password_change: false,
    } } }));
    await page.route('**/api/v1/radius/users**', route => route.fulfill({ json: [
      { id: 1, username: 'student01', full_name: 'Student', department: 'Campus', comment: '', is_active: true, groups: ['Std-10M'], custom_attributes: [], active_sessions: 1, total_usage_30d: 0, created_at: null, created_by: null },
      { id: 2, username: 'staff01', full_name: 'Staff', department: 'ICT', comment: '', is_active: false, groups: ['Staff-50M'], custom_attributes: [], active_sessions: 0, total_usage_30d: 0, created_at: null, created_by: null },
    ] }));
    await page.route('**/api/v1/radius/profiles**', route => route.fulfill({ json: [{ id: 1, name: 'Std-10M' }, { id: 2, name: 'Staff-50M' }] }));
    await page.goto('/cniap/radius/users');
  });

  test('displays backend-shaped account records', async ({ authenticatedPage: page }) => {
    await expect(page.getByRole('button', { name: 'Inspect student01', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Inspect staff01', exact: true })).toBeVisible();
  });
  test('searches a specific user and hides nonmatching records', async ({ authenticatedPage: page }) => {
    await page.getByRole('searchbox', { name: 'Search RADIUS users' }).fill('student01');
    await expect(page.getByRole('button', { name: 'Inspect student01', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Inspect staff01', exact: true })).toBeHidden();
  });
  test('opens a new user editor with an editable identifier', async ({ authenticatedPage: page }) => {
    await page.getByRole('button', { name: 'Add user', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Create RADIUS user' })).toBeVisible();
    await expect(page.getByLabel('Username', { exact: true })).toBeEnabled();
  });
});
