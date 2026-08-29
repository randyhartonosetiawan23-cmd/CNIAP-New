// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Validate legacy route compatibility through the Vite SPA router.
// REASON  : The Vite preview serves the SPA shell with HTTP 200, so the previous HTTP redirect assertion could not observe React Router navigation.
// IMPACT  : Legacy RADIUS/Hotspot route E2E coverage; canonical application routes remain unchanged.
// REF     : CNIAP-0155

import { test, expect } from '../fixtures/helpers';

test.describe('RADIUS/Hotspot route redirects', () => {
  test('legacy routes redirect to canonical nested routes', async ({ authenticatedPage: page }) => {
    const checks: Array<[string, RegExp]> = [
      ['/cniap/radius-dashboard', /\/cniap\/radius\/?$/],
      ['/cniap/radius-users', /\/cniap\/radius\/users\/?$/],
      ['/cniap/nas', /\/cniap\/radius\/nas\/?$/],
      ['/cniap/radius-profiles', /\/cniap\/radius\/profiles\/?$/],
      ['/cniap/sessions', /\/cniap\/radius\/sessions\/?$/],
       ['/cniap/dashboard/sessions', /\/cniap\/radius\/sessions\/?\?view=explorer$/],
       ['/cniap/vouchers', /\/cniap\/billing\/vouchers\/?$/],
       ['/cniap/hotspot/vouchers', /\/cniap\/billing\/vouchers\/?$/],
       ['/cniap/profiles', /\/cniap\/radius\/profiles\/?$/],
      ['/cniap/plans', /\/cniap\/billing\/plans\/internet\/?$/],
      ['/cniap/zabbix', /\/cniap\/infrastructure\/zabbix\/?$/],
    ];

    for (const [legacyPath, expected] of checks) {
      // Vite serves the SPA shell with HTTP 200; React Router performs the compatibility redirect.
      await page.goto(legacyPath, { waitUntil: 'domcontentloaded' });
      await expect(page, `${legacyPath} should resolve to its canonical route`).toHaveURL(expected);
    }
  });
});
