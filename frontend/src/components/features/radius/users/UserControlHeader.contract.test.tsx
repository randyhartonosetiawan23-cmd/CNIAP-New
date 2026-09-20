// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add a Users header accessibility contract.
// REASON  : Legacy identity actions had no direct regression coverage for compact labels and focus affordances.
// IMPACT  : Frontend source contract coverage only; Users behavior and API calls are unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-20

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const headerSource = readFileSync('src/components/features/radius/users/UserControlHeader.tsx', 'utf8');

describe('Users control header accessibility contract', () => {
  it('keeps compact actions named and keyboard-visible', () => {
    expect(headerSource).toContain('aria-label="Refresh identity registry"');
    expect(headerSource).toContain('aria-label="Export identities"');
    expect(headerSource).toContain('aria-label="Batch import identities"');
    expect(headerSource).toContain('focus-visible:ring-2');
    expect(headerSource).toContain('type="button"');
  });
});
