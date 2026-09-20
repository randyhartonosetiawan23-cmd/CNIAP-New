// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for labelled settings switches.
// REASON  : Settings toggles had visible labels that were not exposed through the custom switch control.
// IMPACT  : Frontend source contract coverage only; setting behavior and API calls are unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-20

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const systemSettingsSource = readFileSync('src/app/settings/system/page.tsx', 'utf8');
const vouchersSource = readFileSync('src/app/billing/vouchers/page.tsx', 'utf8');

describe('Settings switch accessibility contract', () => {
  it('names dynamic and voucher-auth switches', () => {
    expect(systemSettingsSource).toContain('aria-label={setting.description || setting.key}');
    expect(vouchersSource).toContain('aria-label="Enable voucher portal authentication"');
  });
});
