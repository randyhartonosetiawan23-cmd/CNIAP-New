// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add the visual-contract regression test for shared page headers.
// REASON  : Route pages drifted into incompatible bespoke header structures.
// IMPACT  : Frontend page-header test coverage only.
// REF     : UI-CONSISTENCY-CONTRACT-2026-09-16

import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { PageHeader } from './PageHeader';

describe('PageHeader visual contract', () => {
  it('marks the canonical page-heading surface for route-level consistency checks', () => {
    render(
      <MemoryRouter>
        <PageHeader title="Network inventory" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Network inventory' }).closest('[data-ui-contract]')).toHaveAttribute(
      'data-ui-contract',
      'page-header',
    );
  });
});
