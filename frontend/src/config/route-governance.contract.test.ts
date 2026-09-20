// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Keep public route governance aligned with registered React Router routes.
// REASON  : Stale public entries bypassed AuthGuard even though AppRoutes had no page for them.
// IMPACT  : Frontend route governance and authentication guard coverage only.
// REF     : UI-ROUTE-GOVERNANCE-2026-09-20

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

interface RouteGovernance {
  publicRoutes: string[];
}

const governance = JSON.parse(
  readFileSync(resolve(process.cwd(), 'src/config/route-governance.json'), 'utf8'),
) as RouteGovernance;
const appRoutes = readFileSync(resolve(process.cwd(), 'src/routes/AppRoutes.tsx'), 'utf8');

describe('route governance', () => {
  it('declares only public routes registered by AppRoutes', () => {
    for (const route of governance.publicRoutes) {
      const registered = route === '/'
        ? appRoutes.includes('<Route index')
        : appRoutes.includes(`path="${route.slice(1)}"`) || appRoutes.includes(`path='${route.slice(1)}'`);

      expect(registered, `Public route ${route} is not registered by AppRoutes`).toBe(true);
    }
  });
});
