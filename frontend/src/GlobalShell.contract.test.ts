// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add contracts for the active global shell interaction surfaces.
// REASON  : Rendered providers and shell controls still contained blur, heavy elevation, or scale transitions after the NAS baseline pass.
// IMPACT  : Presentation contract coverage only; navigation, provider APIs, and interaction behavior remain unchanged.
// REF     : UI-GLOBAL-SHELL-CONSISTENCY-2026-09-18

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readSource = (path: string) => readFileSync(path, 'utf8');
const header = readSource('src/components/layout/Header.tsx');
const rootLayout = readSource('src/app/ClientRootLayout.tsx');
const notificationCenter = readSource('src/components/layout/NotificationCenter.tsx');
const commandMenu = readSource('src/components/layout/CommandMenu.tsx');
const tooltip = readSource('src/components/ui/Tooltip.tsx');
const timeRange = readSource('src/context/TimeRangeContext.tsx');
const confirmation = readSource('src/context/ConfirmationContext.tsx');

describe('active global shell contract', () => {
  it('keeps the header and theater exit control flat and token-based', () => {
    expect(header).toContain('bg-surface-0');
    expect(header).not.toContain('backdrop-blur');
    expect(rootLayout).toContain('bg-surface-0');
    expect(rootLayout).not.toContain('bg-[#0a0b0e]');
    expect(rootLayout).not.toContain('shadow-lg');
  });

  it('avoids scale-based transitions in active global overlays', () => {
    expect(notificationCenter).not.toContain('scale: 0.98');
    expect(notificationCenter).not.toContain('scale: 1');
    expect(commandMenu).not.toContain('zoom-in-95');
    expect(timeRange).not.toContain('scale: 0.98');
    expect(timeRange).not.toContain('scale: 1');
    expect(confirmation).not.toContain('zoom-in-95');
    expect(confirmation).not.toContain('zoom-out-95');
  });

  it('keeps tooltip surfaces opaque and elevated only by the shared panel token', () => {
    expect(tooltip).toContain('bg-surface-1');
    expect(tooltip).toContain('shadow-panel-soft');
    expect(tooltip).not.toContain('backdrop-blur-md');
    expect(tooltip).not.toContain('shadow-2xl');
    expect(tooltip).not.toContain('zoom-in-95');
    expect(tooltip).not.toContain('zoom-out-95');
  });
});
