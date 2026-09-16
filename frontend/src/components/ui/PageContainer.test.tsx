// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for stable page-container rendering.
// REASON  : A default float-in animation was applied to every routed page and introduced unnecessary motion and layout work.
// IMPACT  : Shared page-container rendering only; spacing and width contracts remain unchanged.
// REF     : UI-AUDIT-NAS-BASELINE-2026-09-16

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageContainer } from './PageContainer';

describe('PageContainer', () => {
  it('renders without a default entrance animation', () => {
    render(<PageContainer>Registry content</PageContainer>);

    expect(screen.getByText('Registry content')).not.toHaveClass('animate-float-in');
  });
});
