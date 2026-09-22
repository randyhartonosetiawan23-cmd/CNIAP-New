// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add Profiles and QoS responsive KPI and action regression coverage.
// REASON  : The live route exposed oversized local KPI widgets, narrow-header overflow risk, and an inert QoS action.
// IMPACT  : Frontend responsive and presentation coverage only; profile/QoS API and mutation behavior remain unchanged.
// REF     : RADIUS-PROFILES-QOS-UI-CONSISTENCY-2026-09-19

import { expect, test } from '../fixtures/helpers';

test('keeps Profiles and QoS controls within the mobile viewport', async ({ adminPage: page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route('**/api/v1/radius/profiles**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
  });
  await page.route('**/api/v1/radius/bandwidth-profiles**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
  });

  await page.goto('/cniap/radius/profiles/', { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', { name: 'Profile & QoS' })).toBeVisible();
  await expect(page.locator('[data-ui-contract="page-header"]')).toBeVisible();
  await expect(page.locator('[data-testid="trend-widget"]')).toHaveCount(5);
  await expect(page.getByRole('button', { name: /real-time analytics/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /export/i })).toHaveCount(0);

  const viewportWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(viewportWidth).toBeLessThanOrEqual(375);

  await page.getByRole('tab', { name: 'QoS Templates' }).click();
  await expect(page.locator('[data-testid="trend-widget"]')).toHaveCount(4);
  await expect(page.getByRole('button', { name: /real-time analytics/i })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
