// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Define flat enterprise contracts for confirmation and bulk-action dialogs.
// REASON  : Destructive workflows still inherited glass surfaces, heavy elevation, and oversized controls.
// IMPACT  : Frontend modal visual-contract coverage only; confirmation and execution behavior remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BulkActionModal } from './BulkActionModal';
import { ConfirmActionModal } from './ConfirmActionModal';

describe('enterprise modal visual contracts', () => {
 it('keeps confirmation dialogs flat and semantically surfaced', () => {
  render(
   <ConfirmActionModal
    isOpen
    onClose={vi.fn()}
    title="Restart device"
    subtitle="Confirm the operational action"
    actionLabel="Confirm restart"
    onConfirm={vi.fn()}
   />,
  );

  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveClass('border-border', 'bg-surface-1', 'rounded-none');
  expect(dialog).not.toHaveClass('shadow-2xl', 'backdrop-blur-2xl');
 });

 it('keeps bulk-action dialogs flat while processing state remains readable', () => {
  render(
   <BulkActionModal
    isOpen
    onClose={vi.fn()}
    title="Synchronize devices"
    description="Apply the selected operation"
    items={[{ id: 'nas-1', label: 'NAS-1', status: 'pending' }]}
    onConfirm={vi.fn(async () => undefined)}
    isProcessing={false}
    progress={{ done: 0, total: 1 }}
   />,
  );

  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveClass('border-border', 'bg-surface-1', 'rounded-none');
  expect(dialog).not.toHaveClass('shadow-2xl', 'backdrop-blur-2xl');
 });
});
