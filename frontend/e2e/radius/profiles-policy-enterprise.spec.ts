import { test, expect } from '@playwright/test';
import { setupWorkspaces, profileRecord, qosRecord } from '../fixtures/profiles-policy';

for (const theme of ['midnight', 'dawn']) test.describe(`Profiles/Policy enterprise — ${theme}`, () => {
  test('uses NAS hierarchy and searchable, paginated configuration tables', async ({ page }) => {
    await setupWorkspaces(page, theme);
    await page.goto('/cniap/radius/nas/'); await expect(page.getByText('Core-Router', { exact: true })).toBeVisible();
    const referenceSearch = await page.getByRole('searchbox', { name: 'Search NAS devices' }).boundingBox();
    const referenceTable = await page.locator('table').boundingBox();
    for (const [path, title, search] of [['radius/profiles', 'RADIUS Profiles', 'Search service profiles'], ['policy', 'Policy Engine', 'Search policy rules']]) {
      await page.goto(`/cniap/${path}/`);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await expect(page.getByRole('searchbox', { name: search })).toBeVisible();
      await expect(page.locator('tbody tr').first()).toContainText(path === 'policy' ? 'Campus staff authorization' : 'Staff');
      const header = await page.locator('[data-ui-contract="page-header"]').boundingBox(), toolbar = await page.locator('[data-ui-contract="session-table-toolbar"]').boundingBox(), table = await page.locator('table').boundingBox();
      expect(toolbar!.y).toBeGreaterThan(header!.y + header!.height); expect(table!.y).toBeGreaterThan(toolbar!.y + toolbar!.height);
      if (page.viewportSize()!.width >= 1280) {
        const searchBox = await page.getByRole('searchbox', { name: search }).boundingBox();
        expect(Math.abs(searchBox!.x - referenceSearch!.x)).toBeLessThanOrEqual(1);
        expect(searchBox!.width).toBe(referenceSearch!.width); expect(searchBox!.height).toBe(36);
        expect(Math.abs(table!.y - referenceTable!.y)).toBeLessThanOrEqual(1);
      }
      expect(await page.getByRole('heading', { name: title, exact: true }).evaluate(element => getComputedStyle(element).fontSize)).toBe('18px');
      await page.getByRole('button', { name: 'Next page', exact: true }).click();
      await expect(page.locator('tbody')).not.toContainText(path === 'policy' ? 'Campus staff authorization' : profileRecord.description!);
      await page.getByRole('searchbox', { name: search }).fill(path === 'policy' ? 'campus-staff-authorization' : 'trusted-staff');
      await expect(page.locator('tbody')).toContainText(path === 'policy' ? 'Campus staff authorization' : 'Staff');
      await page.getByRole('button', { name: 'Reset', exact: true }).click();
      await expect(page.getByRole('searchbox', { name: search })).toHaveValue('');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual((await page.evaluate(() => innerWidth)) + 1);
    }
  });

  test('edits QoS from its saved values and preserves directional burst windows in PATCH', async ({ page }, info) => {
    const state = await setupWorkspaces(page, theme); await page.goto('/cniap/radius/profiles/');
    await page.getByRole('tab', { name: 'QoS Templates' }).click();
    await page.getByRole('button', { name: 'Edit Staff-Advanced', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('spinbutton', { name: 'Download limit (Mbps)', exact: true })).toHaveValue('12.75');
    await expect(dialog.getByRole('spinbutton', { name: 'Upload burst window (seconds)' })).toHaveValue('7');
    await expect(dialog.getByRole('spinbutton', { name: 'Download burst window (seconds)' })).toHaveValue('19');
    await expect(dialog.getByRole('button', { name: 'Save template' })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath(`qos-editor-${theme}.png`) });
    await dialog.getByRole('button', { name: 'Save template' }).click();
    await expect(dialog).not.toBeVisible();
    const write = state.requests.find(request => request.method === 'PATCH');
    expect(write?.path).toBe('/api/v1/radius/bandwidth-profiles/7');
    expect(write?.payload).toMatchObject({ download_limit: qosRecord.download_limit, upload_limit: qosRecord.upload_limit, upload_burst_time: 7, download_burst_time: 19, upload_min_limit: 0 });
    expect(write?.payload).not.toHaveProperty('mikrotik_rate_limit'); expect(write?.payload).not.toHaveProperty('id');
  });

  test('preserves profile metadata, custom attributes and persistent actions across all editor tabs', async ({ page }, info) => {
    const state = await setupWorkspaces(page, theme); await page.goto('/cniap/radius/profiles/');
    await page.getByRole('button', { name: 'Edit Staff', exact: true }).click();
    const dialog = page.getByRole('dialog');
    for (const name of ['Identity', 'QoS & limits', 'Schedule & vendor', 'RADIUS attributes']) {
      await dialog.getByRole('tab', { name, exact: true }).click(); await expect(dialog.getByRole('button', { name: 'Save profile' })).toBeInViewport({ ratio: 1 });
    }
    await expect(dialog.getByRole('textbox', { name: 'Custom RADIUS attributes (JSON)' })).toHaveValue(JSON.stringify(profileRecord.attributes, null, 2));
    await page.screenshot({ path: info.outputPath(`profile-editor-${theme}.png`) });
    await dialog.getByRole('button', { name: 'Save profile' }).click();
    await expect(dialog).not.toBeVisible();
    const write = state.requests.find(request => request.method === 'PATCH');
    expect(write?.payload).toMatchObject({ schedule_days: profileRecord.schedule_days, schedule_start_time: '07:30', schedule_end_time: '17:45', bandwidth_profile_id: 7, attributes: profileRecord.attributes });
    expect(write?.payload).not.toHaveProperty('version');
  });

  test('retains a failed save, locks pending dismissal and safely confirms discard', async ({ page }) => {
    await setupWorkspaces(page, theme); await page.goto('/cniap/radius/profiles/');
    let release!: () => void;
    await page.route('**/api/v1/radius/profiles/1', async route => { await new Promise<void>(resolve => { release = resolve; }); await route.fulfill({ status: 409, json: { detail: 'Isolated profile conflict' } }); });
    await page.getByRole('button', { name: 'Edit Staff', exact: true }).click();
    const editor = page.getByRole('dialog');
    await editor.getByRole('textbox', { name: 'Description', exact: true }).fill('Retained operator input');
    await editor.getByRole('button', { name: 'Save profile' }).click();
    await expect(editor.getByRole('button', { name: 'Close editor' })).toBeDisabled();
    await page.keyboard.press('Escape'); await expect(editor).toBeVisible();
    await expect.poll(() => typeof release).toBe('function'); release();
    await expect(editor.getByRole('alert')).toContainText('Isolated profile conflict');
    await expect(editor.getByRole('textbox', { name: 'Description', exact: true })).toHaveValue('Retained operator input');
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    const confirmation = page.getByTestId('confirmation-dialog'); await expect(confirmation).toContainText('Discard unsaved changes?');
    if (theme === 'dawn') expect(await confirmation.getByRole('heading').evaluate(element => getComputedStyle(element).color)).toBe(await editor.getByRole('heading', { includeHidden: true }).evaluate(element => getComputedStyle(element).color));
    await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(editor).toBeVisible();
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    await confirmation.getByRole('button', { name: 'Discard', exact: true }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
  });

  test('keeps profile inventory usable when QoS lookup fails and retains stale rows after refresh failure', async ({ page }) => {
    await setupWorkspaces(page, theme); await page.goto('/cniap/radius/profiles/');
    await expect(page.getByRole('button', { name: 'Inspect Staff', exact: true })).toBeVisible();
    await page.route('**/api/v1/radius/bandwidth-profiles?*', route => route.fulfill({ status: 503, json: { detail: 'QoS lookup unavailable' } }));
    await page.route('**/api/v1/radius/profiles?*', route => route.fulfill({ status: 503, json: { detail: 'Registry unavailable' } }));
    await page.getByRole('button', { name: 'Refresh radius profiles' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Service profiles could not' })).toContainText('last successful snapshot');
    await expect(page.getByRole('button', { name: 'Inspect Staff', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry qos templates' })).toBeVisible();
  });

  test('creates both policy templates with POST, supported effect and required slug', async ({ page }) => {
    const state = await setupWorkspaces(page, theme); await page.goto('/cniap/policy/');
    for (const name of ['Auto-disconnect oldest', 'Dynamic bandwidth split']) {
      await page.getByRole('button', { name: `Use ${name} template` }).click();
      const dialog = page.getByRole('dialog'); await expect(dialog.getByRole('heading', { name: 'Create policy rule' })).toBeVisible();
      await expect(dialog.getByRole('textbox', { name: 'Slug', exact: true })).not.toHaveValue('');
      await expect(dialog.getByRole('combobox', { name: 'Effect', exact: true })).toHaveValue('permit');
      await expect(dialog.getByRole('button', { name: 'Create rule', exact: true })).toBeInViewport({ ratio: 1 });
      await dialog.getByRole('button', { name: 'Create rule', exact: true }).click(); await expect(dialog).not.toBeVisible();
    }
    const writes = state.requests.filter(request => request.method !== 'GET' && request.path.startsWith('/api/v1/policy/'));
    expect(writes).toHaveLength(2); for (const request of writes) { expect(request.method).toBe('POST'); expect(request.path).toBe('/api/v1/policy/rules'); expect(request.payload?.slug).toMatch(/^[a-z0-9_-]{3,100}$/); expect(request.payload).not.toHaveProperty('id'); }
  });

  test('creates a fresh policy using defaults, validates slug and retains rejected input', async ({ page }) => {
    const state = await setupWorkspaces(page, theme); await page.goto('/cniap/policy/');
    let rejected = true;
    await page.route('**/api/v1/policy/rules', route => route.request().method() === 'POST' && rejected ? route.fulfill({ status: 409, json: { detail: 'Duplicate rule slug' } }) : route.fallback());
    await page.getByRole('button', { name: 'Create policy rule', exact: true }).click();
    const dialog = page.getByRole('dialog'); await dialog.getByRole('textbox', { name: 'Rule name', exact: true }).fill('Campus visitor rule');
    await expect(dialog.getByRole('textbox', { name: 'Slug', exact: true })).toHaveValue('campus-visitor-rule');
    await dialog.getByRole('textbox', { name: 'Slug', exact: true }).fill('INVALID SLUG');
    await dialog.getByRole('button', { name: 'Create rule', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('Slug'); expect(state.requests.some(request => request.method === 'POST' && request.path.endsWith('/policy/rules'))).toBe(false);
    await dialog.getByRole('textbox', { name: 'Slug', exact: true }).fill('campus-visitor-rule');
    await dialog.getByRole('button', { name: 'Create rule', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('Duplicate rule slug');
    rejected = false; await dialog.getByRole('button', { name: 'Create rule', exact: true }).click(); await expect(dialog).not.toBeVisible();
    expect(state.requests.find(request => request.method === 'POST' && request.path.endsWith('/policy/rules'))?.payload).toMatchObject({ effect: 'permit', scope: 'authorization', priority: 50 });
  });

  test('nested condition buttons do not submit and typed JSON values remain typed', async ({ page }) => {
    const state = await setupWorkspaces(page, theme); await page.goto('/cniap/policy/');
    await page.getByRole('button', { name: 'Edit Campus staff authorization' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Add condition', exact: true }).first().click();
    expect(state.requests.filter(request => request.method === 'PATCH')).toHaveLength(0);
    const typed = dialog.getByRole('checkbox', { name: 'Edit a typed JSON value' }).first(); await typed.check();
    const value = dialog.getByRole('textbox', { name: 'Value (JSON)', exact: true }); await value.fill('["staff","operator"]');
    await dialog.getByRole('button', { name: 'Save rule', exact: true }).click(); await expect(dialog).not.toBeVisible();
    const conditions = state.requests.find(request => request.method === 'PATCH')?.payload?.conditions as { rules: { value: unknown }[] };
    expect(conditions.rules[0].value).toEqual(['staff', 'operator']);
  });

  test('reports partial publishing despite a success envelope and prevents duplicate deploy', async ({ page }) => {
    await setupWorkspaces(page, theme); await page.goto('/cniap/policy/');
    let release!: () => void, calls = 0;
    await page.route('**/api/v1/policy/deploy', async route => { calls++; await new Promise<void>(resolve => { release = resolve; }); await route.fulfill({ json: { status: 'success', deployed_count: 4, rust_engine: { message_id: 'rust-ok' }, go_engine: { message_id: 'error: broker offline' } } }); });
    await page.getByRole('button', { name: 'Synchronize policy engines' }).click();
    const dialog = page.getByRole('dialog'); await dialog.getByRole('button', { name: 'Request synchronization' }).click();
    await expect(dialog.getByRole('button', { name: 'Request synchronization' })).toBeDisabled(); await page.keyboard.press('Escape'); await expect(dialog).toBeVisible();
    await expect.poll(() => typeof release).toBe('function'); release();
    await expect(dialog.getByRole('alert')).toContainText('not confirmed for Go');
    expect(calls).toBe(1); await expect(dialog).not.toContainText('rules enforced');
  });

  test('read-only users can inspect redacted records without create/edit/delete/deploy controls', async ({ page }) => {
    const state = await setupWorkspaces(page, theme, ['radius:read', 'policy:read']);
    await page.goto('/cniap/radius/profiles/');
    await page.getByRole('button', { name: 'Inspect Staff', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('[Redacted]'); await expect(page.getByRole('dialog')).not.toContainText('fixture-private-value');
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Create profile', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Edit Staff', exact: true })).toHaveCount(0);
    await page.goto('/cniap/policy/'); await expect(page.getByRole('button', { name: 'Inspect Campus staff authorization' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Synchronize policy engines' })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Create policy rule' })).toHaveCount(0);
    expect(state.requests.filter(request => request.method !== 'GET' && /\/api\/v1\/(radius|policy)\//.test(request.path))).toEqual([]);
  });

  test('captures NAS/Profiles/QoS/Policy comparisons at six viewport widths', async ({ page }, info) => {
    test.setTimeout(180000);
    test.skip(!!info.project.use.isMobile, 'One controlled viewport matrix is sufficient.');
    await setupWorkspaces(page, theme);
    for (const width of [1920, 1440, 1280, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 1080 });
      for (const view of ['nas', 'profiles', 'qos', 'policy']) {
        await page.goto(view === 'policy' ? '/cniap/policy/' : `/cniap/radius/${view === 'qos' ? 'profiles' : view}/`);
        if (view === 'qos') await page.getByRole('tab', { name: 'QoS Templates' }).click();
        if (view === 'nas') await expect(page.getByText('Core-Router', { exact: true })).toBeVisible();
        else await expect(page.locator('tbody tr').first()).toBeVisible();
        await page.screenshot({ path: info.outputPath(`${view}-${theme}-${width}.png`), fullPage: true });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
        for (const button of await page.locator('[data-ui-contract="page-header"] button:visible').all()) await expect(button).toBeInViewport({ ratio: 1 });
      }
    }
  });
});
