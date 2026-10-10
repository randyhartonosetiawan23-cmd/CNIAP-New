import { test, expect } from '@playwright/test';
import { setupWorkspaces } from '../fixtures/profiles-policy';

test('keeps Profiles and QoS controls within the mobile viewport', async ({ page }) => {
  await setupWorkspaces(page); await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/cniap/radius/profiles/');
  await expect(page.getByRole('heading', { name: 'RADIUS Profiles' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Inspect Staff', exact: true })).toBeVisible();
  await expect(page.locator('[data-testid="trend-widget"]')).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole('tab', { name: 'QoS Templates' }).click();
  await expect(page.getByRole('button', { name: 'Inspect Staff-Advanced', exact: true })).toBeVisible();
  await expect(page.locator('[data-testid="trend-widget"]')).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
