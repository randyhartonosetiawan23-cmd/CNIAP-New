// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for notification navigation and keyboard semantics.
// REASON  : API-provided notification links previously reached window.location without same-origin validation, and the backdrop was a clickable non-control element.
// IMPACT  : Frontend notification security and accessibility contract coverage only; polling and read mutations remain unchanged.
// REF     : UI-NOTIFICATION-REDIRECT-2026-09-17

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/components/layout/NotificationCenter.tsx', 'utf8');

describe('notification center contract', () => {
  it('validates API-provided links before navigation', () => {
    expect(source).toContain('isSafeInternalPath(notification.link)');
    expect(source).not.toContain('window.location.href = notification.link');
  });

  it('uses semantic controls for dismissible notification surfaces', () => {
    expect(source).toContain('aria-label="Close notification panel"');
    expect(source).not.toContain('className="fixed inset-0 z-[1000]"');
    expect(source).toContain('aria-label="Close notifications"');
  });
});
