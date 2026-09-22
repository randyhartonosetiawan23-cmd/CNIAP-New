// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add the rendered global toast surface contract.
// REASON  : GlobalProviders uses ToastContext, whose actual toast UI still diverged from the NAS shell baseline.
// IMPACT  : Global toast presentation and dismiss-button focus only; notification delivery and timing remain unchanged.
// REF     : UI-GLOBAL-TOAST-CONSISTENCY-2026-09-18

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ToastProvider, useToast } from '@/context/ToastContext';

function ToastHarness() {
  const { showSuccess } = useToast();
  return (
    <button type="button" onClick={() => showSuccess('Saved', 'The NAS record is available.')}>Notify</button>
  );
}

describe('global ToastContext visual contract', () => {
  it('uses the flat enterprise surface and accessible dismiss focus state', () => {
    render(
      <ToastProvider>
        <ToastHarness />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));

    const toast = screen.getByRole('alert');
    const dismiss = screen.getByRole('button', { name: 'Dismiss' });

    expect(toast).toHaveClass('rounded-none', 'bg-surface-1', 'border-success/30');
    expect(toast).not.toHaveClass('rounded-xl', 'shadow-lg', 'backdrop-blur-sm');
    expect(dismiss).toHaveClass('rounded-none', 'focus-visible:ring-2', 'focus-visible:ring-ring');
  });
});
