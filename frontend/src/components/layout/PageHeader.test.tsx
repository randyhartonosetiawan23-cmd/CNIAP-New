// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for semantic page headings.
// REASON  : PageHeader must expose its primary title as a native level-one heading.
// IMPACT  : Shared frontend page-header accessibility and heading structure.
// REF     : CNIAP-0155

import { MemoryRouter } from 'react-router';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('renders the primary title as a native h1', () => {
    render(
      <MemoryRouter>
        <PageHeader title="System Reports" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'System Reports' }).tagName).toBe('H1');
  });

  it('exposes breadcrumbs as a labeled navigation landmark', () => {
    render(
      <MemoryRouter>
        <PageHeader
          title="System Reports"
          breadcrumbs={[{ label: 'Analytics' }, { label: 'Reports' }]}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(screen.getByText('Analytics')).toBeInTheDocument();
    expect(screen.getByText('Reports')).toBeInTheDocument();
  });
});
