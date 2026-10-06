// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add browser coverage for the explicit zero-session RADIUS stream state.
// REASON  : Source contracts cannot verify that the deployed route removes blank filler rows in the browser.
// IMPACT  : RADIUS session E2E presentation coverage only; API and mutation behavior remain unchanged.
// REF     : RADIUS-SESSIONS-UI-CONSISTENCY-2026-09-18

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add same-viewport browser coverage for Session and NAS typography parity.
// REASON  : Source contracts cannot verify the computed styles of the deployed route.
// IMPACT  : Frontend presentation regression coverage only; RADIUS data and mutation behavior remain unchanged.
// REF     : RADIUS-SESSIONS-NAS-TYPOGRAPHY-2026-09-19

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add mobile geometry and keyboard-tab regression coverage for the Session route.
// REASON  : Runtime audit found a wrapped 118px header and incomplete tab/panel semantics on the narrow viewport.
// IMPACT  : Frontend responsive and accessibility coverage only; RADIUS data and mutation behavior remain unchanged.
// REF     : RADIUS-UI-LAYOUT-AUDIT-2026-09-19

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Assert the post-navigation tab state atomically in the browser.
// REASON  : The Session page rerenders immediately after keyboard navigation, making sequential locator assertions observe different DOM instances.
// IMPACT  : E2E assertion stability only; Session tab behavior remains unchanged.
// REF     : RADIUS-UI-LAYOUT-AUDIT-2026-09-19

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Mock the accounting response used by the keyboard history-tab path.
// REASON  : The shared catch-all fixture does not provide the paginated accounting contract, which replaces the page with its error boundary during the tab transition.
// IMPACT  : This E2E test's API isolation only; production accounting behavior remains unchanged.
// REF     : RADIUS-UI-LAYOUT-AUDIT-2026-09-19

import { test, expect } from '../fixtures/helpers';

test.describe('RADIUS Session Center', () => {
  test.beforeEach(async ({ adminPage: page }) => {
    await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { user: {
      id: 999, username: 'admin_core', role: 'admin', is_superuser: false,
      permissions: ['radius:read', 'radius:write', 'audit:read', 'device:read', 'device:write'],
      require_password_change: false,
    } } }));
  });
  test('renders a compact and explicit empty operational stream', async ({ adminPage: page }) => {
  await page.route('**/api/v1/radius/sessions/active**', async (route) => {
   await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([]),
   });
  });
  await page.route('**/api/v1/radius/sessions/count**', async (route) => {
   await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ active_sessions: 0, unique_users_today: 0 }),
   });
  });

  await page.goto('/cniap/radius/sessions/', { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', { name: 'RADIUS Session & Audit Center' })).toBeVisible();
  await expect(page.getByText('No active sessions', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('RADIUS has not reported an active session yet.', { exact: true })).toBeVisible();
  await expect(page.locator('[data-ui-contract="session-workspace"]')).toHaveClass(/bg-surface-0/);
  const tableRows = page.locator('[data-ui-contract="session-workspace"] tbody tr');
  await expect(tableRows).toHaveCount(1);
   await expect(tableRows.filter({ hasText: 'No active sessions' })).toHaveCount(1);
  });

  test('matches the NAS typography and KPI density at the reference viewport', async ({ adminPage: page }) => {
   await page.setViewportSize({ width: 2000, height: 1081 });
   await page.route('**/api/v1/radius/sessions/active**', async (route) => {
    await route.fulfill({
     status: 200,
     contentType: 'application/json',
     body: JSON.stringify([]),
    });
   });
   await page.route('**/api/v1/radius/sessions/count**', async (route) => {
    await route.fulfill({
     status: 200,
     contentType: 'application/json',
     body: JSON.stringify({ active_sessions: 0, unique_users_today: 0 }),
    });
   });

   const readBaseline = async (path: string) => {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-ui-contract="page-header"] h1')).toBeVisible();

    return page.evaluate(() => {
     const readStyle = (element: Element | null, name: string) => {
      if (!element) throw new Error(`Missing ${name} baseline element`);
      const style = getComputedStyle(element);
      return {
       fontSize: style.fontSize,
       fontWeight: style.fontWeight,
       minHeight: style.minHeight,
      };
     };

     const header = document.querySelector('[data-ui-contract="page-header"]');
     const title = header?.querySelector('h1') ?? null;
     const subtitle = title?.nextElementSibling?.querySelector('p, span') ?? title?.nextElementSibling ?? null;
     const metric = document.querySelector('[data-testid="metric-card"]') ?? document.querySelector('main .grid > div');
     const metricValue = metric?.querySelector('[class*="tabular-nums"]') ?? null;
     const firstHeaderButton = header?.querySelector('button') ?? null;

     return {
      title: readStyle(title, 'title'),
      subtitle: readStyle(subtitle, 'subtitle'),
      action: readStyle(firstHeaderButton, 'header action'),
      metric: readStyle(metricValue, 'metric value'),
      metricCard: readStyle(metric, 'metric card'),
     };
    });
   };

   const session = await readBaseline('/cniap/radius/sessions/');
   const nas = await readBaseline('/cniap/radius/nas/');

   expect(session.title.fontSize).toBe(nas.title.fontSize);
   expect(session.title.fontWeight).toBe(nas.title.fontWeight);
   expect(session.subtitle.fontSize).toBe(nas.subtitle.fontSize);
   expect(session.action.fontSize).toBe(nas.action.fontSize);
   expect(session.metric.fontSize).toBe(nas.metric.fontSize);
   expect(session.metricCard.minHeight).toBe(nas.metricCard.minHeight);
   });

   test('keeps the mobile control row compact and keyboard tabs linked', async ({ adminPage: page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.route('**/api/v1/radius/sessions/active**', async (route) => {
     await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });
     await page.route('**/api/v1/radius/sessions/count**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ active_sessions: 0, unique_users_today: 0 }) });
     });
     await page.route('**/api/v1/radius/accounting**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], total: 0 }) });
     });

    await page.goto('/cniap/radius/sessions/', { waitUntil: 'domcontentloaded' });

    const headerHeight = await page.locator('[data-ui-contract="page-header"]').evaluate((element) => element.getBoundingClientRect().height);
    expect(headerHeight).toBeLessThanOrEqual(80);
     expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

     const activeTab = page.locator('#session-tab-active');
     await expect(activeTab).toBeVisible();
    await expect(activeTab).toHaveAttribute('aria-controls', /session-panel-/);
    await activeTab.focus();
    await page.keyboard.press('ArrowRight');
     await expect.poll(async () => page.evaluate(() => ({
      activeId: document.activeElement?.id,
      historyCount: document.querySelectorAll('#session-tab-history').length,
      historyControls: document.querySelector('#session-tab-history')?.getAttribute('aria-controls'),
      selectedIds: [...document.querySelectorAll('[role="tab"][aria-selected="true"]')].map((element) => element.id),
     }))).toMatchObject({
      activeId: 'session-tab-history',
      historyCount: 1,
      historyControls: 'session-panel-history',
     selectedIds: ['session-tab-history'],
    });
   });
 });
