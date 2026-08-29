// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for ECharts-compatible chart colors.
// REASON  : CSS custom properties cannot be concatenated with alpha suffixes for canvas gradients.
// IMPACT  : Shared frontend chart color normalization.
// REF     : CNIAP-0155

import { describe, expect, it } from 'vitest';
import { appendChartAlpha, resolveChartColor } from './EnhancedChartsClient';

describe('ECharts color normalization', () => {
  it('resolves the primary CSS token to a canvas-compatible color', () => {
    expect(resolveChartColor('var(--color-primary)', '#fallback')).toBe('#06b6d4');
  });

  it('adds alpha to the resolved six-digit hex color', () => {
    expect(appendChartAlpha('var(--color-primary)', '#fallback')).toBe('#06b6d433');
  });

  it('uses the fallback for an unknown CSS token', () => {
    expect(resolveChartColor('var(--color-unknown)', '#123456')).toBe('#123456');
  });
});
