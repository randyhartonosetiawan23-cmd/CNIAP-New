// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add the shared toast surface and motion contract.
// REASON  : Transient feedback still used glassmorphism, heavy elevation, and physical scale motion.
// IMPACT  : Toast presentation only; notification delivery, dismissal, and durations remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-18

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ToastProvider, useToast } from './Toast';

function ToastHarness() {
  const { success } = useToast();
  return (
    <button type="button" onClick={() => success('Saved', 'The NAS record is available.')}>Notify</button>
  );
}

describe('Toast visual contract', () => {
  it('uses a flat semantic surface without blur, elevation, or scale motion', async () => {
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));

    const title = await screen.findByText('Saved');
    const toast = title.closest('[class*="pointer-events-auto"]');

    if (!toast) throw new Error('Toast did not render');
    expect(toast).toHaveClass('rounded-none', 'bg-surface-1');
    expect(toast).not.toHaveClass('backdrop-blur-xl', 'shadow-lg');
    expect(toast).not.toHaveClass('scale-90', 'scale-1');
  });
});
