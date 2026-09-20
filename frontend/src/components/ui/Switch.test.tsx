// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover accessible naming for the shared switch control.
// REASON  : A reusable switch must expose a tested name when no native label wrapper is available.
// IMPACT  : Shared switch regression coverage only; toggle behavior remains unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-20

import * as React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Switch } from './Switch';

describe('Switch Component', () => {
 it('renders correctly in unchecked state', () => {
 render(<Switch checked={false} onCheckedChange={() => { }} />);
 const btnElement = screen.getByRole('switch');
 expect(btnElement).toBeInTheDocument();
 expect(btnElement).toHaveAttribute('aria-checked', 'false');
 // Unchecked styling
 expect(btnElement).toHaveClass('bg-surface-highlight');
 });

  it('renders correctly in checked state', () => {
 render(<Switch checked={true} onCheckedChange={() => { }} />);
 const btnElement = screen.getByRole('switch');
 expect(btnElement).toHaveAttribute('aria-checked', 'true');
 // Checked styling
 expect(btnElement).toHaveClass('bg-primary');
  });

  it('exposes an accessible name when provided', () => {
    render(<Switch checked={false} onCheckedChange={() => { }} aria-label="Enable two-factor authentication" />);

    expect(screen.getByRole('switch', { name: 'Enable two-factor authentication' })).toBeInTheDocument();
  });

 it('calls onCheckedChange when clicked', () => {
 const handleCheckedChange = vi.fn();
 render(<Switch checked={false} onCheckedChange={handleCheckedChange} />);

 const btnElement = screen.getByRole('switch');
 fireEvent.click(btnElement);

 expect(handleCheckedChange).toHaveBeenCalledWith(true);
 });

 it('does not call onCheckedChange when disabled', () => {
 const handleCheckedChange = vi.fn();
 render(<Switch checked={false} disabled onCheckedChange={handleCheckedChange} />);

 const btnElement = screen.getByRole('switch');
 expect(btnElement).toBeDisabled();
 expect(btnElement).toHaveClass('opacity-50', 'cursor-not-allowed');

 fireEvent.click(btnElement);
 expect(handleCheckedChange).not.toHaveBeenCalled();
 });
});
