// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add table footer structure and pagination accessibility coverage.
// REASON      : Session custom footers were rendered directly inside table rows and
//               shared pagination icon buttons had no accessible names.
// IMPACT      : Shared DataTable DOM and keyboard/screen-reader behavior only.
// REF         : RADIUS-SESSION-UI-A11Y-2026-09-19
// ============================================================

// [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add controlled-selection regression coverage for the shared DataTable.
// REASON  : Clearing NAS bulk selection in the parent left internal row checkboxes selected.
// IMPACT  : Shared table selection state and NAS bulk actions.
// REF     : NAS-DATATABLE-CONTROLLED-SELECTION-2026-07-20

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type Column } from './DataTable';

interface Row { id: number; name: string }

const rows: Row[] = [{ id: 1, name: 'NAS-1' }, { id: 2, name: 'NAS-2' }];
const columns: Column<Row>[] = [{ header: 'Name', accessorKey: 'name' }];

describe('DataTable controlled selection', () => {
 it('shows mixed select-all state and a visible checked marker in operational tables', async () => {
  const user = userEvent.setup();
  const { container } = render(<DataTable variant="operational" data={rows} columns={columns} enableRowSelection />);
  await user.click(screen.getByRole('checkbox', { name: 'Select row 1' }));
  expect(screen.getByRole('checkbox', { name: 'Select all rows on this page' })).toBePartiallyChecked();
  const marker = container.querySelector('input[aria-label="Select row 1"] + div svg')?.parentElement;
  expect(marker).toHaveClass('opacity-100');
  await user.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }));
  expect(screen.getByRole('checkbox', { name: 'Select row 2' })).toBeChecked();
 });
 it('synchronizes row checkboxes when the parent selection changes', () => {
  const onSelectionChange = vi.fn();
  const { rerender } = render(
   <DataTable data={rows} columns={columns} enableRowSelection _selectedRows={[rows[0]]} onSelectionChange={onSelectionChange} />,
  );
  const checkboxes = screen.getAllByRole('checkbox');
  expect(checkboxes[1]).toBeChecked();

  rerender(
   <DataTable data={rows} columns={columns} enableRowSelection _selectedRows={[]} onSelectionChange={onSelectionChange} />,
  );
  expect(screen.getAllByRole('checkbox')[1]).not.toBeChecked();
 });

 it('preserves internal selection when the parent does not control it', async () => {
  const user = userEvent.setup();
  const onSelectionChange = vi.fn();
  render(
   <DataTable data={rows} columns={columns} enableRowSelection onSelectionChange={onSelectionChange} />,
  );

  const firstRowCheckbox = screen.getAllByRole('checkbox')[1];
  await user.click(firstRowCheckbox);

  expect(firstRowCheckbox).toBeChecked();
  expect(onSelectionChange).toHaveBeenLastCalledWith([rows[0]]);
 });
});


// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Cover selection pruning and keyboard-accessible sorting/selection controls.
// REASON  : Hidden rows remained bulk-selected and table controls were not exposed to keyboard or assistive technology.
// IMPACT  : Shared DataTable safety and WCAG behavior used by the NAS inventory.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22

describe('DataTable safety and accessibility', () => {
 it('clears selection when the selected row is removed from the current data set', async () => {
  const user = userEvent.setup();
  const onSelectionChange = vi.fn();
  const { rerender } = render(
   <DataTable data={rows} columns={columns} enableRowSelection onSelectionChange={onSelectionChange} />,
  );

  await user.click(screen.getAllByRole('checkbox')[1]);
  expect(onSelectionChange).toHaveBeenLastCalledWith([rows[0]]);
  onSelectionChange.mockClear();

  rerender(
   <DataTable data={[rows[1]]} columns={columns} enableRowSelection onSelectionChange={onSelectionChange} />,
  );

  await waitFor(() => expect(onSelectionChange).toHaveBeenLastCalledWith([]));
 });

 it('exposes sortable headers as keyboard buttons with aria-sort state', async () => {
  const user = userEvent.setup();
  const sortableColumns: Column<Row>[] = [{ header: 'Name', accessorKey: 'name', sortable: true }];
  render(<DataTable data={rows} columns={sortableColumns} />);

  const sortButton = screen.getByRole('button', { name: 'Sort by Name' });
  const columnHeader = sortButton.closest('th');
  expect(columnHeader).toHaveAttribute('aria-sort', 'none');

  sortButton.focus();
  await user.keyboard('{Enter}');
  expect(columnHeader).toHaveAttribute('aria-sort', 'ascending');
 });

  it('gives select-all and row selection checkboxes accessible names', () => {
  render(<DataTable data={rows} columns={columns} enableRowSelection />);

  expect(screen.getByRole('checkbox', { name: 'Select all rows on this page' })).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'Select row 1' })).toBeInTheDocument();
   expect(screen.getByRole('checkbox', { name: 'Select row 2' })).toBeInTheDocument();
  });

  it('renders custom footer content inside a table cell', () => {
    render(
      <DataTable
        data={rows}
        columns={columns}
        footer={<div data-testid="custom-footer">Session footer</div>}
      />,
    );

    const footer = screen.getByTestId('custom-footer');
    expect(footer.closest('td')).toHaveAttribute('colspan', '1');
  });
  it('can keep the custom footer outside the horizontal table canvas while retaining pagination state', async () => {
    const user = userEvent.setup();
    const records = Array.from({ length: 25 }, (_, index) => ({ id: index + 1, name: `Row-${index + 1}` }));
    render(<DataTable data={records} columns={columns} pageSize={20} footerOutside
      footer={(table) => <td><button type="button" onClick={() => table.nextPage()}>Next outside</button></td>} />);
    const next = screen.getByRole('button', { name: 'Next outside' });
    expect(next.closest('table')).toBeNull();
    await user.click(next);
    expect(screen.getByText('Row-21')).toBeInTheDocument();
    expect(screen.queryByText('Row-1')).toBeNull();
  });

  it('names shared pagination controls for assistive technology', () => {
    render(
      <DataTable
        data={rows}
        columns={columns}
        totalCount={40}
        page={1}
        pageSize={2}
        onPageChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Previous page' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeInTheDocument();
    cleanup();
  });
});
