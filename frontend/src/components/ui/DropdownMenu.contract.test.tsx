// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add the shared dropdown surface and density contract.
// REASON  : Dropdowns still used glassmorphism, oversized rounding, and heavy elevation unlike the NAS reference shell.
// IMPACT  : Dropdown presentation and keyboard focus coverage only; menu state and item callbacks remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-18

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './DropdownMenu';

describe('DropdownMenu visual contract', () => {
  it('uses the flat enterprise surface and compact item spacing', () => {
    render(
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Inspect</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    const content = screen.getByRole('menu');
    const item = screen.getByRole('menuitem', { name: 'Inspect' });

    expect(content).toHaveClass('rounded-none', 'border-border', 'bg-surface-1');
    expect(content).not.toHaveClass('backdrop-blur-xl', 'shadow-2xl');
    expect(item).toHaveClass('gap-1.5', 'rounded-none', 'py-1.5', 'text-foreground-secondary');
    expect(item).not.toHaveClass('gap-2', 'rounded-lg');
  });
});
