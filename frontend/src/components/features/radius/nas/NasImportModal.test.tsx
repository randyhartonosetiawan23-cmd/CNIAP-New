// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add decision-safety regression coverage for NAS import file selection.
// REASON  : Tab changes discarded valid selections while invalid replacements left stale files executable.
// IMPACT  : NAS bulk-import operator intent and stale-input prevention.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NasImportModal } from './NasImportModal';

const toast = vi.hoisted(() => ({ showSuccess: vi.fn(), showError: vi.fn(), showInfo: vi.fn() }));

vi.mock('@/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('@/services/radius-api', () => ({
  exportNasXlsx: vi.fn(),
  getNasImportTemplate: vi.fn(),
  importNasBulk: vi.fn(),
}));

describe('NasImportModal file decisions', () => {
  it('preserves a selected manifest while the operator reviews export', () => {
    render(<NasImportModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
    const input = screen.getByLabelText(/Select infrastructure manifest/) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['nasname'], 'registry.csv', { type: 'text/csv' })] } });

    fireEvent.click(screen.getByRole('tab', { name: 'Registry Export' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Bulk Import' }));

    expect(screen.getByText('registry.csv')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Execute Import' })).toBeEnabled();
  });

  it('clears a previously selected manifest when its replacement is invalid', () => {
    render(<NasImportModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
    const input = screen.getByLabelText(/Select infrastructure manifest/) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['nasname'], 'registry.csv', { type: 'text/csv' })] } });
    fireEvent.change(input, { target: { files: [new File(['bad'], 'registry.txt', { type: 'text/plain' })] } });

    expect(screen.queryByText('registry.csv')).toBeNull();
    expect(screen.getByRole('button', { name: 'Execute Import' })).toBeDisabled();
  });
});
