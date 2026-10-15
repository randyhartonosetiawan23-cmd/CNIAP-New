import { test, expect } from '@playwright/test';
import { setupTableGeometry } from '../fixtures/table-geometry';

for (const theme of ['midnight', 'dawn']) {
 test.describe(`Screenshot table geometry — ${theme}`, () => {
  test.beforeEach(async ({ page }) => { await setupTableGeometry(page, theme); });

  test('NAS reserves four-action width and exposes every telemetry column through keyboard-operable scroll controls', async ({ page }) => {
   await page.goto('/cniap/radius/nas/');
   const table = page.locator('table').first(), region = page.getByRole('region', { name: 'Scrollable table columns' });
   await expect(page.getByRole('button', { name: 'Probe RADIUS on Campus engineering building' })).toBeVisible();
   const action = table.locator('tbody tr').first().locator('td').last();
   expect((await action.boundingBox())!.width).toBeGreaterThanOrEqual(184);
   const bounds = await action.boundingBox();
   for (const button of await action.locator('button').all()) {
    const box = await button.boundingBox();expect(box!.x).toBeGreaterThanOrEqual(bounds!.x);expect(box!.x + box!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1);
   }
   const right = page.getByRole('button', { name: 'Scroll table right' });await expect(right).toBeEnabled();
   await right.focus();await expect(right).toBeFocused();await page.keyboard.press('Enter');await expect.poll(() => region.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
   await region.evaluate(element => { element.scrollLeft = element.scrollWidth; });
   await expect(right).toBeDisabled();await expect(page.getByRole('button', { name: 'Scroll table left' })).toBeEnabled();
   const sla = table.getByRole('columnheader', { name: 'Outage / SLA' });await sla.scrollIntoViewIfNeeded();await expect(sla).toBeInViewport({ ratio: 1 });
   await expect(table.getByText('CORE', { exact: true }).first()).not.toHaveClass(/text-emerald/);
  });

  test('NAS Users and Guests share contrasting unchecked boxes and visible keyboard-checked/mixed markers', async ({ page }) => {
   const colors: string[] = [];
   for (const path of ['/radius/nas/', '/radius/users/', '/radius/guests/']) {
    await page.goto(`/cniap${path}`);
    const row = page.locator('tbody tr').first(), input = row.getByRole('checkbox');await expect(input).toHaveCount(1);
    const box = input.locator('xpath=following-sibling::div');
    colors.push(await box.evaluate(element => getComputedStyle(element).borderTopColor));
    const contrast = await box.evaluate(element => {
     const canvas = document.createElement('canvas');canvas.width = canvas.height = 1;const ctx = canvas.getContext('2d')!;
     const luminance = (color: string) => { ctx.clearRect(0,0,1,1);ctx.fillStyle = color;ctx.fillRect(0,0,1,1);const [r,g,b] = ctx.getImageData(0,0,1,1).data;const linear = [r,g,b].map(value => { const s = value / 255;return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });return linear[0]*0.2126+linear[1]*0.7152+linear[2]*0.0722; };
     const a = luminance(getComputedStyle(element).borderTopColor), b = luminance(getComputedStyle(element.closest('tr')!).backgroundColor);return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
    });expect(contrast).toBeGreaterThanOrEqual(3);
    await input.focus();await page.keyboard.press('Space');await expect(input).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Select all rows on this page' })).toHaveAttribute('aria-checked', 'mixed');
    expect(await box.locator('svg').evaluate(element => getComputedStyle(element.parentElement!).opacity)).toBe('1');
   }
   expect(new Set(colors).size).toBe(1);
  });

  test('one-line guest identity is vertically centered against its status and sessions', async ({ page }) => {
   await page.goto('/cniap/radius/guests/');await expect(page.getByText('guest_02ABCDEF0001', { exact: true })).toBeVisible();
   const row = page.locator('tbody tr').first(), cells = row.locator('td'), identity = await cells.nth(1).locator('div').first().boundingBox(), status = await cells.nth(3).locator('span').first().boundingBox();
   expect(Math.abs((identity!.y + identity!.height/2)-(status!.y + status!.height/2))).toBeLessThanOrEqual(2);
   expect(await cells.nth(1).getByRole('button').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  });

  test('profile policy badge combinations retain equal rows and proportionate identity columns', async ({ page }, testInfo) => {
   test.skip(testInfo.project.name === 'mobile', 'The same desktop test explicitly measures 1280, 1440 and 1920px; mobile behavior is measured by the overflow test.');
   for (const width of [1280,1440,1920]) {
    await page.setViewportSize({ width, height: 1080 });await page.goto('/cniap/radius/profiles/');await expect(page.getByText('Guest-VIP', { exact: true })).toBeVisible();
    const table = page.locator('table'), rows = table.locator('tbody tr');const heights = await rows.evaluateAll(elements => elements.map(element => element.getBoundingClientRect().height));
    expect(Math.max(...heights)-Math.min(...heights)).toBeLessThanOrEqual(1);expect(Math.max(...heights)).toBeLessThanOrEqual(73);
    const badges = rows.first().locator('[data-profile-policy-badges] > span'), first = await badges.nth(0).boundingBox(), second = await badges.nth(1).boundingBox();expect(Math.abs(first!.y-second!.y)).toBeLessThanOrEqual(1);
    const name = await table.getByRole('columnheader', { name: /Profile/ }).boundingBox(), total = await table.boundingBox();expect(name!.width/total!.width).toBeLessThan(0.3);
    expect(name!.width).toBeGreaterThan((await table.getByRole('columnheader', { name: /QoS template/ }).boundingBox())!.width);
    await page.goto('/cniap/policy/');await expect(page.getByText('System: Dynamic Bandwidth Splitting', { exact: true })).toBeVisible();const policy = page.locator('table');expect((await policy.getByRole('columnheader', { name: /Rule/ }).boundingBox())!.width/(await policy.boundingBox())!.width).toBeLessThan(0.4);
   }
  });

  test('counts use the same English numeric convention even when the browser locale is Indonesian', async ({ browser, baseURL }) => {
   const context = await browser.newContext({ locale: 'id-ID', viewport: { width: 1440, height: 1080 }, baseURL });const page = await context.newPage();await setupTableGeometry(page, theme);
   await page.goto('/cniap/policy/');await expect(page.locator('tbody').getByText('1,127,275', { exact: true })).toBeVisible();
   await page.goto('/cniap/radius/guests/');await expect(page.locator('tbody').getByText('35.08 MB', { exact: true })).toBeVisible();await context.close();
   const rateContext = await browser.newContext({ locale: 'id-ID', viewport: { width: 1440, height: 1080 }, baseURL });const ratePage = await rateContext.newPage();await setupTableGeometry(ratePage, theme);
   await ratePage.goto('/cniap/radius/profiles/');await expect(ratePage.locator('tbody').getByText(/↓ 12\.75 Mbps/).first()).toBeVisible();await rateContext.close();
  });
 });
}
