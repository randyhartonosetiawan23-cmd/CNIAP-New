// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add decision-safety regression coverage for NAS import file selection.
// REASON  : Tab changes discarded valid selections while invalid replacements left stale files executable.
// IMPACT  : NAS bulk-import operator intent and stale-input prevention.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NasImportModal } from './NasImportModal';

const toast = vi.hoisted(() => ({ showSuccess: vi.fn(), showError: vi.fn(), showInfo: vi.fn() }));
const api = vi.hoisted(() => ({
  exportNasXlsx: vi.fn(),
  getNasImportTemplate: vi.fn(),
  importNasBulk: vi.fn(),
}));

vi.mock('@/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('@/services/radius-api', () => ({
  exportNasXlsx: api.exportNasXlsx,
  getNasImportTemplate: api.getNasImportTemplate,
  importNasBulk: api.importNasBulk,
}));

describe('NasImportModal file decisions', () => {
  it('keeps export pending state visible and prevents dismissal until completion', async () => {
    let finish!: () => void;
    api.exportNasXlsx.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    const onClose = vi.fn();
    render(<NasImportModal isOpen onClose={onClose} onSuccess={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Registry Export' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generate XLSX Manifest' }));
    expect(screen.getByRole('button', { name: /Generating export/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close NAS import and export' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    finish();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Generate XLSX Manifest' })).toBeEnabled());
  });
  it('connects both import and export tabs to their visible panels', () => {
    render(<NasImportModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
    const importTab = screen.getByRole('tab', { name: 'Bulk Import' });
    expect(screen.getByRole('tabpanel', { name: 'Bulk Import' }).id).toBe(importTab.getAttribute('aria-controls'));

    fireEvent.click(screen.getByRole('tab', { name: 'Registry Export' }));
    const exportTab = screen.getByRole('tab', { name: 'Registry Export' });
    expect(screen.getByRole('tabpanel', { name: 'Registry Export' }).id).toBe(exportTab.getAttribute('aria-controls'));
  });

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

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Require case-insensitive manifest extensions and truthful partial-result messaging.
  // REASON  : Valid uppercase files were rejected and partially persisted imports were described as atomic failures.
  // IMPACT  : NAS bulk-import selection and result-reporting regression coverage.
  // REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20
  it('accepts an uppercase CSV extension', () => {
    render(<NasImportModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
    const input = screen.getByLabelText(/Select infrastructure manifest/) as HTMLInputElement;

    fireEvent.change(input, { target: { files: [new File(['nasname'], 'REGISTRY.CSV', { type: 'text/csv' })] } });

    expect(screen.getByText('REGISTRY.CSV')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Execute Import' })).toBeEnabled();
  });

  it('reports persisted rows when an import only partially completes', async () => {
    api.importNasBulk.mockResolvedValueOnce({
      total_rows: 3,
      created: 2,
      skipped: 0,
      failed: 1,
      errors: [{ row: 4, nasname: 'edge-03', error: 'Database write failed' }],
    });
    render(<NasImportModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
    const input = screen.getByLabelText(/Select infrastructure manifest/) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['nasname'], 'registry.csv', { type: 'text/csv' })] } });

    fireEvent.click(screen.getByRole('button', { name: 'Execute Import' }));

    await waitFor(() => expect(screen.getByText(/2 rows were created and 1 failed/i)).toBeInTheDocument());
    expect(screen.queryByText(/No rows were committed/i)).toBeNull();
    expect(toast.showError).toHaveBeenCalledWith('Partial Import', expect.stringMatching(/2 assets were created/i));
  });
});
