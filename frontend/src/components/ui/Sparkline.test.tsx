// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover unique gradient identities and decorative semantics for sparklines.
// REASON  : Shared gradient ids leaked the first instance color into sibling charts.
// IMPACT  : All inline trend visualizations using Sparkline.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Sparkline } from './Sparkline';

describe('Sparkline', () => {
 it('gives same-shaped instances distinct gradient ids', () => {
  const { container } = render(
   <>
    <Sparkline data={[1, 2, 3]} width={120} height={40} />
    <Sparkline data={[3, 2, 1]} width={120} height={40} />
   </>,
  );

  const gradients = container.querySelectorAll('linearGradient');
  expect(gradients).toHaveLength(2);
  const ids = Array.from(gradients).map((node) => node.getAttribute('id'));
  expect(new Set(ids).size).toBe(2);
 });

 it('marks the chart decorative for assistive technology', () => {
  const { container } = render(<Sparkline data={[1, 2, 3]} />);
  expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
 });
});
