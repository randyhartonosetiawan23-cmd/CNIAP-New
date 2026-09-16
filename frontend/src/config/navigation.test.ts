// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add navigation-role regression coverage for billing users.
// REASON  : Billing navigation already declares the finance role, but the role resolver returned viewer and hid the authorized workspace.
// IMPACT  : Frontend navigation visibility only; backend authorization remains authoritative.
// REF     : NAVIGATION-FINANCE-ROLE-2026-09-16

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover discoverability of the active Network Map workspace.
// REASON  : The registered route was not represented in navigation and was reported as orphaned.
// IMPACT  : Frontend navigation regression coverage only.
// REF     : UI-AUDIT-ORPHAN-ROUTES-2026-09-16

import { describe, expect, it } from 'vitest';
import { flattenNavigationCommands, NAVIGATION_CONFIG, resolveNavigationRole } from './navigation';

describe('resolveNavigationRole', () => {
  it('preserves the finance role for billing navigation', () => {
    expect(resolveNavigationRole({ role_slug: 'finance' })).toBe('finance');
  });

  it('accepts a case-insensitive finance role name', () => {
    expect(resolveNavigationRole({ role_name: 'Finance Operations' })).toBe('finance');
  });
});

describe('monitoring navigation', () => {
  it('exposes the registered router bandwidth workspace', () => {
    const paths = flattenNavigationCommands(NAVIGATION_CONFIG).map(({ item }) => item.path);

    expect(paths).toContain('/monitoring/router-bandwidth');
  });

  it('exposes the feature-gated Network Map workspace', () => {
    const commands = flattenNavigationCommands(NAVIGATION_CONFIG);
    const networkMap = commands.find(({ item }) => item.path === '/network-map');

    expect(networkMap?.item.featureFlag).toBe('ui.geo_map');
  });
});
