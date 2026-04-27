import { test, expect } from '../fixtures/helpers';

test.describe('RADIUS/Hotspot route redirects', () => {
  test('legacy routes redirect to canonical nested routes', async ({ request }) => {
    const checks: Array<[string, RegExp]> = [
      ['/cniap/radius-dashboard', /\/cniap\/radius/],
      ['/cniap/radius-users', /\/cniap\/radius\/users/],
      ['/cniap/nas', /\/cniap\/radius\/nas/],
      ['/cniap/radius-profiles', /\/cniap\/radius\/profiles/],
      ['/cniap/sessions', /\/cniap\/radius\/sessions/],
      ['/cniap/dashboard/sessions', /\/cniap\/radius\/sessions\?view=explorer/],
      ['/cniap/vouchers', /\/cniap\/hotspot\/vouchers/],
      ['/cniap/profiles', /\/cniap\/hotspot\/profiles/],
      ['/cniap/plans', /\/cniap\/hotspot\/plans\/internet/],
      ['/cniap/zabbix', /\/cniap\/infrastructure\/zabbix/],
    ];

    for (const [legacyPath, expected] of checks) {
      // With `trailingSlash: true`, Next.js may first redirect `/foo` -> `/foo/` before our
      // permanentRedirect() runs. We assert the second hop resolves to the canonical nested route.
      const first = await request.get(legacyPath, { maxRedirects: 0, timeout: 30000 });
      expect(first.status(), `${legacyPath} should be redirect`).toBeGreaterThanOrEqual(300);
      expect(first.status(), `${legacyPath} should be redirect`).toBeLessThan(400);
      const loc1 = first.headers()['location'] || '';
      expect(loc1, `${legacyPath} first redirect location should exist`).not.toEqual('');

      // Some legacy routes redirect directly to canonical routes (no extra trailing-slash hop),
      // while others may require an intermediate hop. Accept either.
      if (expected.test(loc1)) continue;

      const secondPath = loc1.startsWith('/') ? loc1 : legacyPath;
      const second = await request.get(secondPath, { maxRedirects: 0, timeout: 30000 });
      if (second.status() >= 300 && second.status() < 400) {
        const loc2 = second.headers()['location'] || '';
        expect(loc2, `${legacyPath} canonical redirect location`).toMatch(expected);
        continue;
      }

      // If the second hop is already canonical content, it should be a 200.
      expect(second.status(), `${legacyPath} second hop should be success`).toBe(200);
    }
  });
});
