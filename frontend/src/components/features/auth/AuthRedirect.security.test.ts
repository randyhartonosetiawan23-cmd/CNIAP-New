// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add regression coverage for authenticated redirect validation.
// REASON      : Auth redirect parameters must not reach browser navigation without same-origin validation.
// RISK        : Missing coverage could reintroduce open redirects in guard or login completion flows.
// MITIGATION  : Require all auth redirect consumers to call isSafeInternalPath before navigation.
// TESTING     : Vitest source contract; focused auth security test.
// APPROVAL    : Pending repository review.
// REF         : AUTH-REDIRECT-SECURITY-2026-09-18
// ============================================================

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const authGuardSource = readFileSync('src/components/features/auth/AuthGuard.tsx', 'utf8');
const authContextSource = readFileSync('src/context/AuthContext.tsx', 'utf8');

describe('authenticated redirect security contract', () => {
  it('validates AuthGuard redirects before browser navigation', () => {
    expect(authGuardSource).toContain('isSafeInternalPath(redirectParam)');
    expect(authGuardSource).not.toContain('window.location.href = redirectParam');
  });

  it('validates login and MFA redirects before browser navigation', () => {
    expect(authContextSource).toContain('isSafeInternalPath(redirectPath)');
    expect(authContextSource).not.toContain('window.location.href = redirectPath');
  });
});
