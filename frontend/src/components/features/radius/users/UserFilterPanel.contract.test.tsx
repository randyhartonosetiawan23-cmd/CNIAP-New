// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add a semantic contract for the user filter panel controls.
// REASON  : The pending panel used click-only div/button controls without explicit types, labels, or pressed state.
// IMPACT  : User filter panel keyboard and screen-reader behavior; filtering callbacks remain unchanged.
// REF     : UI-ACTION-CONSISTENCY-2026-09-17

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { UserFilterPanel } from './UserFilterPanel';
import type { UserFilters } from './user-management.types';

const filters: UserFilters = {
  query: 'operator',
  statuses: [],
  groups: [],
};

function renderPanel() {
  return render(
    <UserFilterPanel
      isOpen
      onClose={vi.fn()}
      filters={filters}
      onFiltersChange={vi.fn()}
      availableGroups={['network-ops']}
    />,
  );
}

describe('UserFilterPanel contract', () => {
  it('exposes semantic, typed controls with pressed state', () => {
    renderPanel();

    expect(screen.getByRole('button', { name: 'Close filter panel' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('button', { name: 'Close filters' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('button', { name: 'Active' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Disconnected' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'network-ops' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Reset filters' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('button', { name: 'Apply filters' })).toHaveAttribute('type', 'button');
  });

  it('reports status selection through the existing filter callback', () => {
    const onFiltersChange = vi.fn();

    render(
      <UserFilterPanel
        isOpen
        onClose={vi.fn()}
        filters={filters}
        onFiltersChange={onFiltersChange}
        availableGroups={[]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Active' }));

    expect(onFiltersChange).toHaveBeenCalledWith({
      ...filters,
      statuses: ['online'],
    });
  });
});
