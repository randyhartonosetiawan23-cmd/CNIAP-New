// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for the authenticated enterprise visual contracts.
// REASON  : Shared primitives and bespoke registries had incompatible surfaces, density, and interaction depth.
// IMPACT  : Frontend visual-contract coverage for cards, headers, tables, forms, and registry controls.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Lock the shared KPI widget to the NAS density contract.
// REASON  : Runtime comparison found the shared widget taller and looser than the NAS observability cards.
// IMPACT  : Rendered KPI spacing and geometry only; values, trends, and data behavior remain unchanged.
// REF     : RADIUS-UI-LAYOUT-AUDIT-2026-09-19

import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { Card } from './Card';
import { BentoCard } from './BentoCard';
import { DateRangePicker } from './DateRangePicker';
import { IndustrialRegistry } from './IndustrialRegistry';
import { SearchFilter } from './SearchFilter';
import { TrendWidget } from './TrendWidget';
import { DataTable, type Column } from './DataTable';
import { IndustrialControlBar } from './IndustrialControlBar';
import { IndustrialMetricCard } from './IndustrialMetricCard';
import { Input } from './Input';
import { PageHeader } from '../layout/PageHeader';
import Textarea from './Textarea';

interface Row {
 id: number;
 name: string;
}

const columns: Column<Row>[] = [{ header: 'Name', accessorKey: 'name' }];

describe('authenticated enterprise visual contracts', () => {
 it('uses semantic tokens for the shared card surface', () => {
  render(<Card>Operations</Card>);

  expect(screen.getByText('Operations')).toHaveClass(
   'border-border',
   'bg-surface-1',
   'text-foreground',
   'rounded-none',
  );
 });

 it('uses the canonical page-header surface and scale', () => {
  render(
   <MemoryRouter>
    <PageHeader title="Network inventory" subtitle="Authoritative device registry" />
   </MemoryRouter>,
  );

  const header = screen.getByRole('heading', { name: 'Network inventory' }).closest('[data-ui-contract="page-header"]');
  expect(header).toHaveClass('border-border', 'bg-surface-1');
 });

 it('marks the shared data table and uses canonical table surfaces', () => {
  render(<DataTable data={[{ id: 1, name: 'NAS-1' }]} columns={columns} />);

  const table = screen.getByTestId('data-table');
  expect(table).toHaveClass('border-border', 'bg-surface-0');
  expect(table.querySelector('thead')).toHaveClass('bg-surface-1');
 });

 it('keeps form controls on the shared control scale', () => {
  render(
   <>
    <Input data-testid="enterprise-input" />
    <Textarea data-testid="enterprise-textarea" />
   </>,
  );

  expect(screen.getByTestId('enterprise-input')).toHaveClass('h-9', 'rounded-none', 'bg-surface-1');
  expect(screen.getByTestId('enterprise-textarea')).toHaveClass('rounded-none', 'bg-surface-1');
 });

 it('uses the same metric surface for the legacy industrial metric wrapper', () => {
  render(<IndustrialMetricCard title="Healthy nodes" value={12} icon={<span aria-hidden="true" />} />);

  const metric = screen.getByTestId('metric-card');
  expect(metric).toHaveClass('bg-surface-1', 'border-border', 'rounded-none');
 });

 it('keeps registry controls free of physical scale transforms', () => {
  render(
   <IndustrialControlBar
    query=""
    onQueryChange={vi.fn()}
    onRefresh={vi.fn()}
    onReset={vi.fn()}
    onToggleAdvanced={vi.fn()}
   />,
  );

  expect(screen.getByTestId('control-bar')).toHaveClass('border-border');
   expect(screen.getByRole('button', { name: 'Sync' })).not.toHaveClass('active:scale-95');
 });

 it('keeps bento cards flat without hover elevation or blur', () => {
  render(
   <BentoCard title="Traffic overview" subtitle="Last 24 hours">
    <span>18.4 Mbps</span>
   </BentoCard>,
  );

  const card = screen.getByTestId('bento-card');
  expect(card).toHaveClass('border-border', 'bg-surface-1', 'rounded-none');
  expect(card).not.toHaveClass('backdrop-blur-2xl', 'transition-all', 'shadow-2xl');
 });
 it('uses a flat semantic search surface', () => {
  render(<SearchFilter searchValue="" onSearchChange={vi.fn()} />);

  const search = screen.getByPlaceholderText('Search...');
  expect(search).toHaveClass('h-9', 'rounded-none', 'bg-surface-1');
  expect(search).not.toHaveClass('transition-all');
});

 it('uses the shared date-range control scale', () => {
  render(<DateRangePicker value={{ from: new Date('2026-09-01T00:00:00Z'), to: new Date('2026-09-07T23:59:59Z') }} onChange={vi.fn()} />);

  const trigger = screen.getByRole('button');
  expect(trigger).toHaveClass('h-9', 'rounded-none', 'border-border', 'bg-surface-1');
  expect(trigger).not.toHaveClass('transition-all');
 });

  it('keeps trend widgets flat and readable', () => {
   render(<TrendWidget title="Throughput" value="18.4" unit="Mbps" icon={<span aria-hidden="true" />} />);

   const widget = screen.getByTestId('trend-widget');
   expect(widget).toHaveClass('border-border', 'bg-surface-1', 'rounded-none', 'min-h-[118px]', 'p-3', 'gap-4');
   expect(screen.getByText('18.4')).toHaveClass('text-[22px]');
   expect(widget).not.toHaveClass('transition-all');
  });

 it('keeps registry shells on the shared surface contract', () => {
  render(<IndustrialRegistry><span>Registry content</span></IndustrialRegistry>);

  const registry = screen.getByTestId('industrial-registry');
  expect(registry).toHaveClass('border-border', 'bg-surface-1', 'rounded-none');
  expect(registry).not.toHaveClass('transition-all');
 });
 });
