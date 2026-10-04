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
      await expect(page.getByText('2 loaded / 250 active')).toBeVisible();
      await page.getByRole('button', { name: 'alice', exact: true }).first().click();
      let dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeInViewport({ ratio: 1 });
      await expect(dialog.getByRole('link', { name: 'NAS registry' })).toHaveAttribute('href', '/cniap/radius/nas?q=192.0.2.1');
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
