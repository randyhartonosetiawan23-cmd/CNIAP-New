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
      await expect(page.getByText('2 loaded', { exact: true })).toBeVisible();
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
    expect((await page.locator('tbody tr').first().boundingBox())!.y).toBeLessThan(640);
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
  await expect(page.getByText('No sessions match this search')).toBeVisible();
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
