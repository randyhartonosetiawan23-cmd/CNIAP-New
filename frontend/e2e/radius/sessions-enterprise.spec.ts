import { readFile } from 'node:fs/promises';
import { test, expect, getDefaultApiPayload } from '../fixtures/helpers';
import type { Page } from '@playwright/test';

const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJlMmVfdGVzdF91c2VyIiwiZXhwIjo0MTAyNDQ0ODAwfQ.e2e_fixture_no_real_credential';
const permissions = ['radius:read', 'radius:write', 'audit:read', 'device:read', 'device:write'];
const activeRows = [
  { username: 'alice', nas_ip_address: '192.0.2.1', framed_ip_address: '198.51.100.1', acct_session_id: 'shared-id', acct_start_time: '2026-10-04T00:00:00Z', duration_seconds: 60, acct_input_octets: 512, acct_output_octets: 1024 },
  { username: 'alice', nas_ip_address: '192.0.2.2', framed_ip_address: '198.51.100.2', acct_session_id: 'shared-id', acct_start_time: '2026-10-04T00:00:00Z', duration_seconds: 90, acct_input_octets: 1024, acct_output_octets: 2048 },
];
const accountingRows = [{ radacctid: 41, acctuniqueid: 'history-unique-id', username: 'history"operator', nasipaddress: '192.0.2.1', framedipaddress: '198.51.100.1', acctsessionid: 'history-id', acctstarttime: '2026-10-04T00:00:00Z', acctstoptime: null, acctsessiontime: null, acctinputoctets: 7, acctoutputoctets: 42, acctterminatecause: null, callingstationid: 'AA:BB:CC:DD:EE:FF', calledstationid: 'NAS-1' }];
const authRows = [
  { id: 51, username: 'challenge-user', reply_category: 'Challenge', is_success: false, reply: 'Access-Challenge', authdate: '2026-10-04T00:00:00Z' },
  { id: 52, username: 'missing-reply-user', reply_category: 'other', is_success: false, reply: '', authdate: '2026-10-04T00:00:00Z' },
];
const accountingPage = { items: accountingRows, meta: { total: 80, limit: 50, offset: 0, has_next: true, has_prev: false } };
const authenticationPage = { items: authRows, meta: { total: 2, limit: 50, offset: 0, has_next: false, has_prev: false } };
const coaRows = [{ id: 61, username: 'audit-user', nas_ip: '192.0.2.1', request_id: 'request-61', request_type: 'disconnect', attributes: {}, status: 'timeout', latency_ms: null, created_at: '2026-10-04T00:00:00Z', updated_at: null, created_by: 'Duty operator', error_message: 'NAS did not answer' }];
const deviceRows = [{ id: 71, mac_address: 'AA:BB:CC:DD:EE:FF', hostname: 'Scanner-1', vendor: 'Example', identity_username: 'device-user', is_blocked: false, last_seen: '2026-10-04T00:00:00Z', last_nas_ip: '192.0.2.1', device_type: 'future-type', os: { family: 'Network OS' } }];

async function setup(page: Page, theme: string, allowed = permissions) {
  await page.addInitScript(({ value, seeded }) => { localStorage.setItem('campus-nms-theme', value); localStorage.setItem('campus_nms_token', seeded); }, { value: theme, seeded: token });
  await page.route('**/api/public/portal/terms**', (route) => route.fulfill({ json: { data: { content: 'Isolated test terms' } } }));
  await page.route('**/api/v1/**', (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/\/$/, '');
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { user: { id: 1, username: 'test-operator', role: 'user', is_superuser: false, permissions: allowed, require_password_change: false } } });
    if (path.endsWith('/radius/sessions/active')) return route.fulfill({ json: activeRows });
    if (path.endsWith('/radius/sessions/count')) return route.fulfill({ json: { active_sessions: 250, unique_users_today: 120, today_sessions: 300 } });
    if (path.endsWith('/radius/accounting')) return route.fulfill({ json: accountingPage });
    if (path.endsWith('/radius/auth-logs')) return route.fulfill({ json: authenticationPage });
    if (path.endsWith('/radius/sessions/coa-logs')) return route.fulfill({ json: coaRows });
    if (path.endsWith('/hotspot/devices')) return route.fulfill({ json: { items: deviceRows, total: 1 } });
    if (path.endsWith('/radius/nas/page')) return route.fulfill({ json: { items: [], meta: { total: 0, next_cursor: null, has_more: false, page_size: 100, snapshot_at: '2026-10-06T00:00:00Z' } } });
    return route.fulfill({ json: getDefaultApiPayload(url.href) });
  });
  await page.goto('/cniap/radius/sessions/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'RADIUS Session & Audit Center' })).toBeVisible();
}

for (const theme of ['midnight', 'dawn']) {
  test.describe(`Session enterprise workspace — ${theme}`, () => {
    test('supports all five workspaces and record details with NAS-sized controls', async ({ page }, testInfo) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await setup(page, theme);
      await expect(page.getByText('2 visible · 2 loaded', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'alice', exact: true }).first().click();
      let dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeInViewport({ ratio: 1 });
      await expect(dialog.getByRole('link', { name: 'NAS registry' })).toHaveAttribute('href', '/cniap/radius/nas?search=192.0.2.1');
      await dialog.getByRole('button', { name: 'Close session record' }).click();
      await page.getByRole('tab', { name: 'Session history', exact: true }).click();
      await page.getByRole('button', { name: 'history"operator', exact: true }).click();
      dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('heading', { name: 'Accounting record #41' })).toBeVisible();
      await expect(dialog.getByText('Open accounting record', { exact: true })).toBeVisible();
      await dialog.getByRole('button', { name: 'Close session record' }).click();
      await page.getByRole('tab', { name: 'Authentication logs', exact: true }).click();
      await expect(page.getByText('Challenge', { exact: true })).toBeVisible();
      await expect(page.getByText('No reply recorded', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'challenge-user', exact: true }).click();
      await expect(page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true })).toBeInViewport({ ratio: 1 });
      await page.getByRole('button', { name: 'Close session record' }).click();
      await page.getByRole('tab', { name: 'CoA actions audit', exact: true }).click();
      await expect(page.getByText('Latency not recorded', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'View request detail' }).click();
      dialog = page.getByRole('dialog');
      await expect(dialog.getByText('Duty operator', { exact: true })).toBeVisible();
      await expect(dialog.getByText('request-61', { exact: true })).toBeVisible();
      await dialog.getByRole('button', { name: 'Close session record' }).click();
      await page.getByRole('tab', { name: 'Hotspot devices', exact: true }).click();
      await page.getByRole('button', { name: 'Scanner-1', exact: true }).click();
      dialog = page.getByRole('dialog');
      await expect(dialog.getByText('Unknown', { exact: true })).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: testInfo.outputPath(`device-detail-${theme}.png`) });
      await dialog.getByRole('button', { name: 'Close session record' }).click();
      expect(errors).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
    });

    test('recovers failed history and refreshes/exports the loaded audit window', async ({ page }) => {
      await setup(page, theme);
      let failed = true;
      await page.route('**/api/v1/radius/accounting?*', (route) => failed ? route.fulfill({ status: 503, json: { detail: 'Isolated failure' } }) : route.fulfill({ json: accountingPage }));
      await page.getByRole('tab', { name: 'Session history', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Retry session history' })).toBeVisible({ timeout: 25000 });
      await expect(page.getByRole('button', { name: 'Export loaded records' })).toBeDisabled();
      failed = false;
      await page.getByRole('button', { name: 'Retry session history' }).click();
      await expect(page.getByRole('button', { name: 'history"operator', exact: true })).toBeVisible();
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Export loaded records' }).click();
      const file = await download;
      expect(await readFile((await file.path())!, 'utf8')).toContain('"history""operator"');
      let auditCalls = 0;
      await page.route('**/api/v1/radius/sessions/coa-logs?*', (route) => { auditCalls++; return route.fulfill({ json: coaRows }); });
      await page.getByRole('tab', { name: 'CoA actions audit', exact: true }).click();
      await expect(page.getByText('audit-user', { exact: true })).toBeVisible();
      const first = auditCalls;
      await page.getByRole('button', { name: 'Refresh session data' }).click();
      await expect.poll(() => auditCalls).toBeGreaterThan(first);
      await expect(page.getByRole('button', { name: 'Export loaded records' })).toBeEnabled();
      const auditDownload = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Export loaded records' }).click();
      expect(await readFile((await (await auditDownload).path())!, 'utf8')).toContain('request-61');
    });

    test('keeps read-only actions hidden and matches NAS title typography', async ({ page }, testInfo) => {
      await setup(page, theme, ['radius:read', 'audit:read', 'device:read']);
      await expect(page.getByRole('button', { name: 'Reconcile stale sessions' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Terminate session for/ })).toHaveCount(0);
      const sessionTitle = await page.getByRole('heading', { name: 'RADIUS Session & Audit Center' }).evaluate((element) => ({ size: getComputedStyle(element).fontSize, weight: getComputedStyle(element).fontWeight }));
      await page.screenshot({ path: testInfo.outputPath(`session-center-${theme}.png`) });
      await page.goto('/cniap/radius/nas/', { waitUntil: 'domcontentloaded' });
      const nasTitle = await page.getByRole('heading', { name: 'NAS Inventory' }).evaluate((element) => ({ size: getComputedStyle(element).fontSize, weight: getComputedStyle(element).fontWeight }));
      expect(sessionTitle).toEqual(nasTitle);
    });
  });
}

test('permits the audit-only reader and avoids unauthorized session reads', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await setup(page, 'dawn', ['audit:read']);
  await expect(page.getByRole('tab', { name: 'CoA actions audit' })).toBeVisible();
  await expect(page.getByText('audit-user', { exact: true })).toBeVisible();
  expect(requests.some((url) => url.includes('/sessions/active'))).toBe(false);
  expect(requests.some((url) => url.includes('/sessions/count'))).toBe(false);
});

test('searches loaded context, keeps one workspace heading, and follows the NAS search link', async ({ page }, testInfo) => {
  await setup(page, 'dawn');
  await expect(page.getByRole('heading', { name: 'Active sessions', exact: true })).toHaveCount(1);
  await expect(page.getByText('250', { exact: true })).toHaveCount(1);
  await expect(page.locator('thead tr')).toHaveCount(1);
  if (testInfo.project.name === 'mobile') {
    expect((await page.locator('tbody tr').first().boundingBox())!.y).toBeLessThan(720);
    await expect(page.getByRole('tab', { name: 'Active sessions', exact: true })).toBeInViewport();
  }
  const search = page.getByRole('searchbox', { name: 'Search loaded sessions' });
  if (testInfo.project.name === 'mobile') expect((await search.boundingBox())!.width).toBeGreaterThan(320);
  for (const term of ['192.0.2.1', '198.51.100.1']) {
    await search.fill(term);
    await expect(page.getByRole('button', { name: 'alice', exact: true })).toHaveCount(1);
  }
  await search.fill('shared-id');
  await expect(page.getByRole('button', { name: 'alice', exact: true })).toHaveCount(2);
  await search.fill('missing');
  await expect(page.getByText('No sessions match these filters')).toBeVisible();
  await search.fill('192.0.2.1');
  await page.getByRole('button', { name: 'alice', exact: true }).click();
  await page.getByRole('link', { name: 'NAS registry' }).click();
  await expect(page).toHaveURL(/\/radius\/nas\?search=192\.0\.2\.1$/);
  await expect.poll(() => page.locator('input').evaluateAll((inputs) => inputs.some((input) => (input as HTMLInputElement).value === '192.0.2.1'))).toBe(true);
});

test('completes reconciliation using the backend envelope and query threshold', async ({ page }) => {
  await setup(page, 'midnight');
  let calls = 0;
  await page.route('**/api/v1/radius/quotas/reconcile-stale**', (route) => {
    calls++;
    expect(route.request().method()).toBe('POST');
    expect(new URL(route.request().url()).searchParams.get('threshold_minutes')).toBe('60');
    return route.fulfill({ json: { status: 'success', message: 'Cleaned up 3 stale sessions', data: { count: 3 } } });
  });
  await page.getByRole('button', { name: 'Reconcile stale sessions' }).click();
  await page.getByRole('button', { name: 'Reconcile', exact: true }).click();
  await expect(page.getByText('3 stale records closed.', { exact: true })).toBeVisible();
  await expect(page.getByText('Reconciliation failed', { exact: true })).toHaveCount(0);
  expect(calls).toBe(1);
});

test('uses one device authorization action and blocks duplicate pending writes', async ({ page }) => {
  await setup(page, 'dawn');
  let device = { ...deviceRows[0] };
  const updates: boolean[] = [];
  let release!: () => void;
  let hold = true;
  await page.route('**/api/v1/hotspot/devices?*', (route) => route.fulfill({ json: { items: [device], total: 1 } }));
  await page.route('**/api/v1/hotspot/devices/71', async (route) => {
    expect(route.request().method()).toBe('PATCH');
    const body = route.request().postDataJSON() as { is_blocked: boolean };
    updates.push(body.is_blocked);
    if (hold) await new Promise<void>((resolve) => { release = resolve; });
    device = { ...device, is_blocked: body.is_blocked };
    await route.fulfill({ json: { data: device } });
  });
  await page.getByRole('tab', { name: 'Hotspot devices', exact: true }).click();
  await expect(page.getByRole('button', { name: /Remove device/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Block MAC', exact: true }).click();
  await expect.poll(() => updates.length).toBe(1);
  const pending = page.getByRole('button', { name: 'Saving...', exact: true });
  await expect(pending).toBeDisabled();
  await pending.dispatchEvent('click');
  expect(updates).toEqual([true]);
  hold = false;
  release();
  await page.getByRole('button', { name: 'Allow access', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Block MAC', exact: true })).toBeEnabled();
  expect(updates).toEqual([true, false]);
});

test('cancels and submits a session-scoped disconnect without duplicate requests', async ({ page }) => {
  await setup(page, 'midnight');
  const requests: unknown[] = [];
  let release!: () => void;
  await page.route('**/api/v1/radius/sessions/disconnect', async (route) => {
    requests.push(route.request().postDataJSON());
    await new Promise<void>((resolve) => { release = resolve; });
    await route.fulfill({ json: { status: 'queued', message: 'Request submitted' } });
  });
  const action = page.getByRole('button', { name: 'Terminate session for alice', exact: true }).first();
  await action.click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(action).toBeEnabled();
  expect(requests).toEqual([]);
  await action.click();
  await page.getByRole('button', { name: 'Terminate', exact: true }).click();
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0]).toEqual({ username: 'alice', nas_ip: '192.0.2.1', session_id: 'shared-id' });
  await expect(page.locator('button[aria-label="Terminate session for alice"]').first()).toBeDisabled();
  release();
  await expect(page.getByText('Disconnect requested', { exact: true })).toBeVisible();
  await expect(action).toBeEnabled();
});

test('retains only failed bulk targets for review', async ({ page }) => {
  await setup(page, 'dawn');
  const requests: string[] = [];
  await page.route('**/api/v1/radius/sessions/disconnect', (route) => {
    const body = route.request().postDataJSON() as { nas_ip: string };
    requests.push(body.nas_ip);
    return body.nas_ip === '192.0.2.2' ? route.fulfill({ status: 503, json: { detail: 'Isolated request failure' } }) : route.fulfill({ json: { status: 'queued', message: 'Request submitted' } });
  });
  const selectAll = page.getByRole('checkbox', { name: 'Select all rows on this page' });
  await selectAll.locator('xpath=ancestor::label').click();
  await expect(selectAll).toBeChecked();
  await page.getByRole('button', { name: 'Terminate', exact: true }).click();
  await page.getByRole('button', { name: 'Terminate sessions', exact: true }).click();
  await expect(page.getByText('1 selected', { exact: true })).toBeVisible();
  await expect(page.locator('tbody input[type="checkbox"]').first()).not.toBeChecked();
  await expect(page.locator('tbody input[type="checkbox"]').nth(1)).toBeChecked();
  expect(requests.sort()).toEqual(['192.0.2.1', '192.0.2.2']);
});

test('exports active sessions through the configured API path', async ({ page }) => {
  await setup(page, 'dawn');
  await page.route('**/api/v1/export/sessions?*', (route) => {
    const url = new URL(route.request().url());
    expect(url.pathname).toBe('/cniap/api/v1/export/sessions');
    expect(url.searchParams.get('active_only')).toBe('true');
    return route.fulfill({ contentType: 'text/csv', body: 'username,nas\nalice,192.0.2.1\n' });
  });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export active sessions', exact: true }).click();
  expect(await readFile((await (await download).path())!, 'utf8')).toContain('alice,192.0.2.1');
});

test('submits the bandwidth preset once and keeps its NAS outcome unconfirmed', async ({ page }) => {
  await setup(page, 'midnight');
  const requests: unknown[] = [];
  let release!: () => void;
  await page.route('**/api/v1/radius/sessions/bandwidth', async (route) => {
    requests.push(route.request().postDataJSON());
    await new Promise<void>((resolve) => { release = resolve; });
    await route.fulfill({ json: { status: 'queued', message: 'Request submitted' } });
  });
  const action = page.getByRole('button', { name: 'Request bandwidth preset for alice', exact: true }).first();
  await action.click();
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0]).toEqual({ username: 'alice', nas_ip: '192.0.2.1', max_down_kbps: 51200, max_up_kbps: 51200 });
  await expect(action).toBeDisabled();
  await action.dispatchEvent('click');
  expect(requests).toHaveLength(1);
  release();
  await expect(page.getByText('Bandwidth change requested', { exact: true })).toBeVisible();
  await expect(action).toBeEnabled();
});

test('uses NAS toolbar geometry and identical active/history table cells', async ({ page }) => {
  await setup(page, 'midnight');
  const style = (locator: ReturnType<Page['locator']>) => locator.evaluate((element) => {
    const value = getComputedStyle(element);
    return { height: element.getBoundingClientRect().height, fontSize: value.fontSize, border: value.borderColor, background: value.backgroundColor };
  });
  const activeSearch = await style(page.getByRole('searchbox', { name: 'Search loaded sessions' }));
  const activeIdentity = await page.getByRole('button', { name: 'alice', exact: true }).first().evaluate((element) => ({ size: getComputedStyle(element).fontSize, weight: getComputedStyle(element).fontWeight }));
  await page.getByRole('tab', { name: 'Session history', exact: true }).click();
  await expect(page.getByRole('button', { name: 'history"operator' })).toBeVisible();
  expect(await style(page.getByRole('searchbox', { name: 'Search session logs by username' }))).toEqual(activeSearch);
  expect(await page.getByRole('button', { name: 'history"operator' }).evaluate((element) => ({ size: getComputedStyle(element).fontSize, weight: getComputedStyle(element).fontWeight }))).toEqual(activeIdentity);
  await expect(page.locator('[data-ui-contract="session-table-toolbar"]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '50 rows per page' })).toHaveAttribute('aria-pressed', 'true');
  const footer = page.locator('[data-ui-contract="session-table-footer"]');
  expect(await footer.evaluate((element) => element.closest('table') === null)).toBe(true);
  expect((await footer.boundingBox())!.width).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
  await page.goto('/cniap/radius/nas/', { waitUntil: 'domcontentloaded' });
  expect(await style(page.getByRole('searchbox', { name: 'Search NAS devices' }))).toEqual(activeSearch);
});

test('filters the loaded active snapshot and restores focus after the NAS-style drawer', async ({ page }) => {
  await setup(page, 'dawn');
  const filter = page.getByRole('button', { name: 'Filter', exact: true });
  await filter.click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('heading', { name: 'Filter active sessions' })).toBeVisible();
  const rectangle = (await drawer.boundingBox())!;
  expect(rectangle.width).toBeLessThanOrEqual(320);
  expect(rectangle.x + rectangle.width).toBeCloseTo(await page.evaluate(() => innerWidth), 0);
  expect(rectangle.y).toBeCloseTo((await page.evaluate(() => innerWidth)) >= 640 ? 80 : 0, 0);
  await expect(drawer.getByRole('button', { name: 'Done', exact: true })).toBeInViewport({ ratio: 1 });
  await drawer.getByRole('combobox', { name: 'NAS gateway', exact: true }).click();
  await page.getByRole('option', { name: '192.0.2.1', exact: true }).click();
  await drawer.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('button', { name: 'alice', exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Filter, 1 active' })).toBeVisible();
  await page.getByRole('button', { name: 'Filter, 1 active' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Filter, 1 active' })).toBeFocused();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByRole('button', { name: 'alice', exact: true })).toHaveCount(2);
});

test('sends history filters and page size through the server contract', async ({ page }) => {
  await setup(page, 'midnight');
  const queries: URL[] = [];
  await page.route('**/api/v1/radius/accounting?*', (route) => { queries.push(new URL(route.request().url())); return route.fulfill({ json: accountingPage }); });
  await page.getByRole('tab', { name: 'Session history', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search session logs by username' }).fill('alice');
  await expect.poll(() => queries.at(-1)?.searchParams.get('username')).toBe('alice');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('textbox', { name: 'NAS IP address', exact: true }).fill('192.0.2.1');
  await expect.poll(() => queries.at(-1)?.searchParams.get('nas_ip')).toBe('192.0.2.1');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: '25 rows per page' }).click();
  await expect.poll(() => queries.at(-1)?.searchParams.get('limit')).toBe('25');
  await expect.poll(() => page.getByRole('button', { name: 'Next page' }).isEnabled()).toBe(true);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect.poll(() => queries.at(-1)?.searchParams.get('offset')).toBe('25');
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByRole('searchbox', { name: 'Search session logs by username' })).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Filter', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '50 rows per page' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Refresh session data' }).click();
  await expect.poll(() => queries.at(-1)?.searchParams.has('nas_ip')).toBe(false);
  await expect.poll(() => queries.at(-1)?.searchParams.has('username')).toBe(false);
});

test('uses the same audit table and drawer, without request cards', async ({ page }) => {
  await setup(page, 'dawn');
  await page.getByRole('tab', { name: 'CoA actions audit', exact: true }).click();
  await expect(page.getByRole('table')).toHaveCount(1);
  await expect(page.locator('article')).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'NAS gateway' })).toBeVisible();
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('combobox', { name: 'Status in loaded window' }).click();
  await page.getByRole('option', { name: 'success', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText('No audit records in the loaded window')).toBeVisible();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByRole('button', { name: 'audit-user', exact: true })).toBeVisible();
});

test('explains the real device-collection 404 without retry spam or fabricated counts', async ({ page }) => {
  await setup(page, 'midnight');
  let calls = 0;
  await page.route('**/api/v1/hotspot/devices?*', (route) => { calls++; return route.fulfill({ status: 404, json: { detail: 'Not Found' } }); });
  await page.getByRole('tab', { name: 'Hotspot devices', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Device registry unavailable on this backend' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filter', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Retry hotspot devices' })).toHaveCount(0);
  await expect(page.locator('[data-ui-contract="session-observability-grid"]')).toHaveCount(0);
  expect(calls).toBe(1);
});

test('recovers a server page when its matching records shrink', async ({ page }) => {
  await setup(page, 'dawn');
  let shrunk = false;
  const offsets: number[] = [];
  await page.route('**/api/v1/radius/accounting?*', (route) => {
    const offset = Number(new URL(route.request().url()).searchParams.get('offset') || 0);
    offsets.push(offset);
    return route.fulfill({ json: { items: offset ? [] : accountingRows, meta: { total: shrunk ? 1 : 80, limit: 50, offset, has_next: !shrunk && !offset, has_prev: offset > 0 } } });
  });
  await page.getByRole('tab', { name: 'Session history', exact: true }).click();
  await expect(page.getByRole('button', { name: 'history"operator' })).toBeVisible();
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect.poll(() => offsets.at(-1)).toBe(50);
  shrunk = true;
  await page.getByRole('button', { name: 'Refresh session data' }).click();
  await expect(page.getByRole('button', { name: 'history"operator' })).toBeVisible();
  await expect(page.getByText(/Page 1 of 1/)).toBeVisible();
  expect(offsets.at(-1)).toBe(0);
});

test('recovers an empty filtered view with the NAS-style clear action', async ({ page }) => {
  await setup(page, 'dawn');
  await page.route('**/api/v1/radius/auth-logs?*', (route) => {
    const filtered = !!new URL(route.request().url()).searchParams.get('username');
    return route.fulfill({ json: filtered ? { items: [], meta: { total: 0, limit: 50, offset: 0 } } : authenticationPage });
  });
  await page.getByRole('tab', { name: 'Authentication logs', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search session logs by username' }).fill('missing-user');
  await expect(page.getByText('No authentication events match these filters')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(page.getByRole('searchbox', { name: 'Search session logs by username' })).toHaveValue('');
  await expect(page.getByRole('button', { name: 'challenge-user' })).toBeVisible();
});

test('shows grouped record evidence and visible truthful clipboard feedback', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('Isolated clipboard denial'); } } }));
  await setup(page, 'midnight');
  await page.getByRole('button', { name: 'alice', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Identity & network' })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Accounting evidence' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Copy Session ID' }).click();
  await expect(dialog.getByText('Could not copy Session ID', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Session ID copied', { exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeInViewport({ ratio: 1 });
});

test('clears the single search field by button and Escape without losing focus', async ({ page }) => {
  await setup(page, 'dawn');
  const search = page.getByRole('searchbox', { name: 'Search loaded sessions' });
  await search.fill('192.0.2.1');
  await expect(page.getByRole('button', { name: 'alice', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear search loaded sessions' }).click();
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await expect(page.getByRole('button', { name: 'alice', exact: true })).toHaveCount(2);
  await search.fill('missing');
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
});

test('keeps grouped record evidence and its footer visible and copies the exact session ID', async ({ page }, testInfo) => {
  await setup(page, 'midnight');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin });
  await page.getByRole('button', { name: 'alice', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Identity & network' })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Accounting evidence' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Copy Session ID' }).click();
  await expect(dialog.getByText('Session ID copied', { exact: true })).toBeAttached();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('shared-id');
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath('grouped-session-detail.png') });
  await dialog.getByRole('button', { name: 'Close session record' }).click();
  await page.getByRole('tab', { name: 'Session history', exact: true }).click();
  await page.getByRole('button', { name: 'history"operator' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Accounting evidence' })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true })).toBeInViewport({ ratio: 1 });
});

test('places search before view controls at the same offset from KPIs as NAS', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await setup(page, 'midnight');
  const coordinates = (label: string) => page.getByRole('searchbox', { name: label, exact: true }).evaluate((search) => {
    const toolbar = search.closest('[data-ui-contract="session-table-toolbar"]') || search.parentElement!.parentElement!;
    const region = toolbar.closest('[role="region"]')!;
    const origin = region.getBoundingClientRect();
    const metrics = region.querySelector('section')?.getBoundingClientRect();
    const input = search.getBoundingClientRect();
    const table = region.querySelector('table')!.getBoundingClientRect();
    return { x: input.x - origin.x, width: input.width, afterMetrics: toolbar.getBoundingClientRect().top - (metrics?.bottom || origin.top), tableAfterToolbar: table.y - toolbar.getBoundingClientRect().bottom };
  });
  await page.goto('/cniap/radius/nas/', { waitUntil: 'domcontentloaded' });
  const reference = await coordinates('Search NAS devices');
  await page.goto('/cniap/radius/sessions/', { waitUntil: 'domcontentloaded' });
  for (const [name, label] of [['Active sessions', 'Search loaded sessions'], ['Session history', 'Search session logs by username'], ['Authentication logs', 'Search session logs by username'], ['CoA actions audit', 'Filter CoA audit by exact username']]) {
    await page.getByRole('tab', { name, exact: true }).click();
    const actual = await coordinates(label);
    expect(actual.x).toBeCloseTo(reference.x, 0);
    expect(actual.width).toBeCloseTo(reference.width, 0);
    expect(actual.afterMetrics).toBeCloseTo(reference.afterMetrics, 0);
    expect(actual.tableAfterToolbar).toBeCloseTo(reference.tableAfterToolbar, 0);
    const search = (await page.getByRole('searchbox', { name: label, exact: true }).boundingBox())!;
    const tab = (await page.getByRole('tab', { name, exact: true }).boundingBox())!;
    expect(tab.y).toBeGreaterThan(search.y + search.height);
  }
});

test('keeps unavailable-device search in the NAS title/search/action columns', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 1000 });
  await setup(page, 'midnight');
  const position = (label: string) => page.getByRole('searchbox', { name: label, exact: true }).evaluate((search) => {
    const region = search.closest('[role="region"]')!.getBoundingClientRect();
    const value = search.getBoundingClientRect();
    return { x: value.x - region.x, width: value.width };
  });
  await page.goto('/cniap/radius/nas/', { waitUntil: 'domcontentloaded' });
  const reference = await position('Search NAS devices');
  await page.route('**/api/v1/hotspot/devices?*', (route) => route.fulfill({ status: 404, json: { detail: 'Not Found' } }));
  await page.goto('/cniap/radius/sessions/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Hotspot devices', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Device registry unavailable on this backend' })).toBeVisible();
  const actual = await position('Search hotspot devices');
  expect(actual.x).toBeCloseTo(reference.x, 0);
  expect(actual.width).toBeCloseTo(reference.width, 0);
});
