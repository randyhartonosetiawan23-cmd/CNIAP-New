import { test, expect } from '@playwright/test';
import { setupWorkspaces } from '../fixtures/profiles-policy';

test('displays the supported policy registry and real publishing history', async ({ page }) => {
  await setupWorkspaces(page); await page.goto('/cniap/policy/');
  await expect(page.getByRole('heading', { name: 'Policy Engine' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Inspect Campus staff authorization' })).toBeVisible();
  await page.getByRole('button', { name: 'Deployment history' }).click();
  await expect(page.getByRole('dialog').getByText('Version 8')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('do not acknowledge application');
});
