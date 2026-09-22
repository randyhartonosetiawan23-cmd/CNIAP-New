// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Define the shared KPI surface contract across MetricCard variants.
// REASON  : Compact, default, industrial, and loading cards rendered incompatible visual layers and resized on click.
// IMPACT  : Frontend visual-regression coverage for shared dashboard metrics.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MetricCard } from './MetricCard';

describe('MetricCard visual contract', () => {
 it.each(['default', 'compact', 'industrial'] as const)(
  '%s uses the canonical enterprise KPI surface without physical interaction scaling',
  (variant) => {
   render(<MetricCard title={`${variant} metric`} value="42" variant={variant} onClick={() => undefined} />);

   const card = screen.getByTestId('metric-card');
   expect(card).toHaveClass('bg-surface-1', 'border-border', 'rounded-none');
   expect(card).not.toHaveClass('shadow-lg', 'shadow-xl', 'shadow-sm', 'hover:shadow-md', 'active:scale-[0.98]');
   expect(card.querySelector('[class*="bg-gradient"]')).toBeNull();
   expect(card.querySelector('[class*="shadow-"]')).toBeNull();
  },
 );

 it('uses the canonical enterprise KPI surface while loading', () => {
  render(<MetricCard title="loading metric" value="42" loading />);

  const card = screen.getByTestId('metric-card');
  expect(card).toHaveClass('bg-surface-1', 'border-border', 'rounded-none');
  expect(card).not.toHaveClass('shadow-lg', 'shadow-xl', 'shadow-sm');
 });
});
