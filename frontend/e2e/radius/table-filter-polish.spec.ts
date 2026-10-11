import { test, expect } from '@playwright/test';
import { setupMainWorkspaces } from '../fixtures/main-workspaces';

for (const theme of ['midnight', 'dawn']) {
  test.describe(`Shared table/filter polish — ${theme}`, () => {
    test.beforeEach(async ({ page }) => { await setupMainWorkspaces(page, theme); });

    for (const path of ['/radius/nas/', '/radius/', '/radius/users/', '/radius/guests/', '/radius/profiles/', '/radius/profiles?view=qos', '/policy/']) {
    test(`${path} has a contained drawer, persistent footer and keyboard focus restoration`, async ({ page }) => {
        await page.goto(`/cniap${path}`);
        const footer = page.locator('[data-ui-contract="session-table-footer"]').first();
        await expect(footer).toBeVisible();
        if (path === '/radius/nas/') {
          await expect(footer).toContainText('devices synchronized');
          await expect(footer.getByRole('button', { name: '20 rows per page' })).toHaveCount(0);
          await expect(page.getByText('All 1 loaded device are displayed', { exact: true })).toBeVisible();
        } else {
          expect((await footer.getByRole('button', { name: '20 rows per page' }).boundingBox())!.height).toBe(32);
          expect((await footer.getByRole('button', { name: 'Next page' }).boundingBox())!.height).toBe(32);
        }
        const trigger = page.getByRole('button', { name: 'Filter', exact: true });
        await trigger.click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toHaveAttribute('data-ui-contract', 'operational-filter-drawer');
        await expect(dialog.getByRole('button', { name: 'Done', exact: true })).toBeInViewport({ ratio: 1 });
        await expect(dialog.getByRole('button', { name: 'Reset filters', exact: true })).toBeInViewport({ ratio: 1 });
        const box = await dialog.boundingBox();
        expect(box!.width).toBeLessThanOrEqual(320);expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
        for (let index = 0; index < 4; index++) {
          await page.keyboard.press('Tab');
          expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
        }
        await dialog.getByRole('button', { name: 'Done', exact: true }).click();
        await expect(dialog).not.toBeVisible();await expect(trigger).toBeFocused();
        await trigger.click();await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();await expect(trigger).toBeFocused();
    });
    }

    test('NAS registry select stays above the drawer and reset preserves its search', async ({ page }) => {
      await page.route('**/api/v1/topology/sites', route => route.fulfill({ json: [{ id: 1, name: 'Campus fixture site' }] }));
      await page.goto('/cniap/radius/nas/');
      const search = page.getByRole('searchbox', { name: 'Search NAS devices' });await search.fill('Core');
      await page.getByRole('button', { name: 'Filter', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('combobox', { name: 'Server site' }).click();
      const option = page.getByRole('option', { name: 'Campus fixture site', exact: true });await expect(option).toBeVisible();await option.click();
      await expect(dialog).toBeVisible();await expect(dialog.getByRole('combobox', { name: 'Server site' })).toHaveText('Campus fixture site');
      await expect(dialog.getByRole('button', { name: 'Reset filters' })).toBeEnabled();await dialog.getByRole('button', { name: 'Reset filters' }).click();
      await expect(dialog.getByRole('combobox', { name: 'Server site' })).toHaveText('Any site');
      await expect(dialog.getByRole('button', { name: 'Reset filters' })).toBeDisabled();await dialog.getByRole('button', { name: 'Done' }).click();await expect(search).toHaveValue('Core');
    });

    test('detail counts remain integers and shared pagination reaches all loaded domain rows', async ({ page }) => {
      await page.route('**/api/v1/radius/diagnostic/domains/campus.operator*', route => route.fulfill({ json: Array.from({ length: 31 }, (_, index) => ({ domain: `host-${index + 1}.fixture.example`, hits: 12 })) }));
      await page.goto('/cniap/radius/users/campus.operator/');await page.getByRole('tab', { name: 'Domain activity', exact: true }).click();
      const footer = page.locator('[data-ui-contract="session-table-footer"]');await expect(footer).toContainText('31 loaded records · Page 1 of 4');
      await expect(page.locator('tbody tr').first().locator('td').last()).toHaveText('12');
      await footer.getByRole('button', { name: 'Next page' }).click();await expect(page.getByText('host-11.fixture.example', { exact: true })).toBeVisible();
      await footer.getByRole('spinbutton', { name: 'Go to page' }).fill('4');await footer.getByRole('spinbutton', { name: 'Go to page' }).press('Enter');await expect(page.getByText('host-31.fixture.example', { exact: true })).toBeVisible();
      await footer.getByRole('button', { name: '50 rows per page' }).click();await expect(footer).toContainText('Page 1 of 1');await expect(page.locator('tbody tr')).toHaveCount(31);
      await expect(page.getByRole('combobox', { name: 'Domain time window' })).toBeVisible();
    });
  });
}
