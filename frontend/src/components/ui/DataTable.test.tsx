// [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add controlled-selection regression coverage for the shared DataTable.
// REASON  : Clearing NAS bulk selection in the parent left internal row checkboxes selected.
// IMPACT  : Shared table selection state and NAS bulk actions.
// REF     : NAS-DATATABLE-CONTROLLED-SELECTION-2026-07-20

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type Column } from './DataTable';

interface Row { id: number; name: string }

const rows: Row[] = [{ id: 1, name: 'NAS-1' }, { id: 2, name: 'NAS-2' }];
const columns: Column<Row>[] = [{ header: 'Name', accessorKey: 'name' }];

describe('DataTable controlled selection', () => {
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
