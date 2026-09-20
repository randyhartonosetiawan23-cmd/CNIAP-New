// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for NAS request ordering and one-way URL search initialization.
// REASON  : Slow superseded requests overwrote fresh rows and a static URL query repeatedly erased operator input.
// IMPACT  : NAS inventory correctness during search, refresh, and realtime parent rerenders.
// REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NasInventoryPage } from '@/services/radius-api';
import type { NasRow } from '@/components/features/radius/nas-inventory.types';
import NasPage from './page';

const mocks = vi.hoisted(() => ({
 searchParams: new URLSearchParams(),
 fetchNasInventory: vi.fn(),
 getNasTelemetrySummary: vi.fn(),
 getNetworkUsageTrends: vi.fn(),
 getAuthLogs: vi.fn(),
 getNasSlaBulk: vi.fn(),
 apiFetch: vi.fn(),
 showError: vi.fn(),
 isWebSocketConnected: true,
}));

type MockWebSocketOptions = {
 onEvent?: (event: unknown) => void;
};

vi.mock('@/lib/next-compat', () => ({
 useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
 useSearchParams: () => mocks.searchParams,
}));
vi.mock('@/lib/api-client', () => ({ apiFetch: mocks.apiFetch }));
vi.mock('@/lib/storage', () => ({
 readStoredJson: (_key: string, fallback: unknown) => fallback,
 writeStoredJson: vi.fn(),
}));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ showSuccess: vi.fn(), showError: mocks.showError }) }));
vi.mock('@/hooks/useConfirmAction', () => ({ useConfirmAction: () => ({ confirmDelete: vi.fn() }) }));
vi.mock('@/hooks/useWebSocket', () => ({
 useWebSocket: (_options: MockWebSocketOptions) => ({ isConnected: mocks.isWebSocketConnected }),
}));
vi.mock('@/services/radius-api', () => ({
 fetchNasInventory: mocks.fetchNasInventory,
 getNasTelemetrySummary: mocks.getNasTelemetrySummary,
 getNetworkUsageTrends: mocks.getNetworkUsageTrends,
 getAuthLogs: mocks.getAuthLogs,
 exportNasXlsx: vi.fn(),
}));
vi.mock('@/services/nas-outage-api', () => ({ getNasSlaBulk: mocks.getNasSlaBulk }));
const tableProbe = vi.hoisted(() => ({ latest: undefined as Record<string, unknown> | undefined }));
vi.mock('@/components/features/radius/nas/NasTable', () => ({
 NasTable: ({ data, ...props }: { data: NasRow[] } & Record<string, unknown>) => {
  tableProbe.latest = props;
  return (
  <div data-testid="nas-rows">
   {data.map((row) => `${row.shortname}:${row.cpu_percent}:${row.memory_percent}:${row.traffic_in_bps}`).join(',')}
  </div>
  );
 },
}));
vi.mock('@/components/features/radius/nas/NasBulkActions', () => ({ NasBulkActions: () => null }));
vi.mock('@/components/features/radius/nas/NasRegistrationModal', () => ({ NasRegistrationModal: () => null }));
vi.mock('@/components/features/radius/nas/NasImportModal', () => ({ NasImportModal: () => null }));
vi.mock('@/components/features/radius/nas/NasControlHeader', () => ({ NasControlHeader: () => null }));
const gridProbe = vi.hoisted(() => ({ latest: undefined as Record<string, unknown> | undefined }));
vi.mock('@/components/features/radius/nas/NasObservabilityGrid', () => ({
 NasObservabilityGrid: (props: Record<string, unknown>) => { gridProbe.latest = props; return null; },
}));
vi.mock('@/components/features/radius/nas/NasDetailModal', () => ({ NasDetailModal: () => null }));
vi.mock('@/components/features/radius/nas/NasFilterPanel', () => ({
 NasFilterPanel: ({ filters, onFiltersChange }: {
  filters: { registry: Record<string, unknown> };
  onFiltersChange: (filters: unknown) => void;
 }) => (
  <button
   type="button"
   onClick={() => onFiltersChange({
    ...filters,
    registry: { ...filters.registry, enabled: 'enabled' },
   })}
  >
   Apply registry filter
  </button>
 ),
}));

function deferred<T>() {
 let resolve!: (value: T) => void;
 const promise = new Promise<T>((done) => { resolve = done; });
 return { promise, resolve };
}

function page(label: string): NasInventoryPage {
 return {
  items: [{ id: label === 'Old' ? 1 : 2, nasname: `${label.toLowerCase()}.example`, shortname: label } as unknown as NasRow],
  meta: { next_cursor: null, has_more: false, total: 1, page_size: 100, snapshot_at: '2026-08-22T00:00:00Z' },
 };
}

async function advanceDebounce() {
 await act(async () => {
  vi.advanceTimersByTime(350);
  await Promise.resolve();
 });
}

beforeEach(() => {
 vi.useFakeTimers();
 mocks.searchParams = new URLSearchParams();
 mocks.fetchNasInventory.mockReset();
 mocks.getNasTelemetrySummary.mockReset().mockResolvedValue(null);
 mocks.getNetworkUsageTrends.mockReset().mockResolvedValue([]);
 mocks.getAuthLogs.mockReset().mockResolvedValue({ items: [] });
 mocks.getNasSlaBulk.mockReset().mockResolvedValue([]);
 mocks.apiFetch.mockReset().mockResolvedValue([]);
 mocks.showError.mockReset();
 mocks.isWebSocketConnected = true;
});

afterEach(() => {
 vi.useRealTimers();
});

describe('NasPage inventory lifecycle', () => {
 // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Require the server cursor to be the inventory's only pagination control.
 // REASON  : A second client-side paginator split the loaded cursor window and implied fleet-wide navigation.
 // IMPACT  : NAS inventory navigation clarity; server cursor behavior remains unchanged.
 // REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
 it('disables the nested client-side table paginator', async () => {
  mocks.fetchNasInventory.mockResolvedValue(page('New'));

  render(<NasPage />);
  await advanceDebounce();

  expect(tableProbe.latest?.hidePagination).toBe(true);
  expect(tableProbe.latest?.availableTotal).toBe(1);
 });

 // [DATE: 2026-08-25] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Cover background telemetry reconciliation while the WebSocket transport is open but silent.
 // REASON  : Transport OPEN does not prove that monitoring-room NAS events are authorized or fresh; suppressing REST polling froze CPU, memory, and traffic indefinitely.
 // IMPACT  : NAS inventory live telemetry fallback and operator-visible metric freshness.
 // REF     : NAS-FRONTEND-SILENT-WEBSOCKET-2026-08-25
 it('reconciles telemetry on cadence while the WebSocket is connected but silent', async () => {
  mocks.fetchNasInventory
   .mockResolvedValueOnce({
    items: [{ id: 84, nasname: 'router.example', shortname: 'Router', cpu_percent: 6, memory_percent: 4.8, traffic_in_bps: 100 } as NasRow],
    meta: { next_cursor: null, has_more: false, total: 1, page_size: 100, snapshot_at: '2026-08-25T00:00:00Z' },
   })
   .mockResolvedValueOnce({
    items: [{ id: 84, nasname: 'router.example', shortname: 'Router', cpu_percent: 7, memory_percent: 4.9, traffic_in_bps: 200 } as NasRow],
    meta: { next_cursor: null, has_more: false, total: 1, page_size: 100, snapshot_at: '2026-08-25T00:00:30Z' },
   });

  render(<NasPage />);
  await advanceDebounce();
  expect(screen.getByTestId('nas-rows')).toHaveTextContent('Router:6:4.8:100');

  await act(async () => {
   vi.advanceTimersByTime(30_000);
   await Promise.resolve();
  });

  expect(mocks.fetchNasInventory).toHaveBeenCalledTimes(2);
  expect(screen.getByTestId('nas-rows')).toHaveTextContent('Router:7:4.9:200');
 });

 it('keeps the newest request result when an older transport resolves last', async () => {
  const first = deferred<NasInventoryPage>();
  const second = deferred<NasInventoryPage>();
  mocks.fetchNasInventory.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  render(<NasPage />);
  await advanceDebounce();
  expect(mocks.fetchNasInventory).toHaveBeenCalledTimes(1);

  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'new' } });
  await advanceDebounce();
  expect(mocks.fetchNasInventory).toHaveBeenCalledTimes(2);

  await act(async () => { second.resolve(page('New')); await Promise.resolve(); });
  expect(screen.getByTestId('nas-rows')).toHaveTextContent('New');
  await act(async () => { first.resolve(page('Old')); await Promise.resolve(); });
  expect(screen.getByTestId('nas-rows')).toHaveTextContent('New');
 });

 it('renders raw hourly accounting history without synthetic scaling', async () => {
  mocks.getNetworkUsageTrends.mockResolvedValue([
   { time: '2026-08-22T16:00:00Z', download_mbps: 12, upload_mbps: 3, sessions: 4 },
   { time: '2026-08-22T17:00:00Z', download_mbps: 0, upload_mbps: 0, sessions: 0 },
  ]);
  mocks.fetchNasInventory.mockResolvedValue({
   items: [{ id: 9, nasname: 'live.example', shortname: 'Live', is_enabled: true, is_online: true, telemetry_channels: { flow: { state: 'healthy' } } } as unknown as NasRow],
   meta: { next_cursor: null, has_more: false, total: 1, page_size: 100, snapshot_at: '2026-08-22T00:00:00Z' },
  });
  mocks.getNasTelemetrySummary.mockResolvedValue(null);

  render(<NasPage />);
  await advanceDebounce();
  await act(async () => { await Promise.resolve(); });

  const trend = gridProbe.latest?.telemetryTrend as { traffic: number[]; sessions: number[] };
  expect(trend.traffic).toEqual([15, 0]);
  expect(trend.sessions).toEqual([4, 0]);
 });

 // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Cover numeric-string session totals returned by the NAS inventory boundary.
 // REASON  : Adding Redis hash strings directly produced concatenated KPI text such as "000000".
 // IMPACT  : NAS Active Sessions aggregate regression coverage.
 // REF     : NAS-ACTIVE-SESSIONS-NUMERIC-BOUNDARY-2026-08-22
 it('sums numeric-string active sessions without concatenating the values', async () => {
  mocks.fetchNasInventory.mockResolvedValue({
   items: [
    { id: 1, nasname: 'first.example', shortname: 'First', is_enabled: true, active_sessions: '2' },
    { id: 2, nasname: 'second.example', shortname: 'Second', is_enabled: true, active_sessions: '3' },
    { id: 3, nasname: 'disabled.example', shortname: 'Disabled', is_enabled: false, active_sessions: '99' },
   ] as unknown as NasRow[],
   meta: { next_cursor: null, has_more: false, total: 3, page_size: 100, snapshot_at: '2026-08-22T00:00:00Z' },
  });

  render(<NasPage />);
  await advanceDebounce();
  await act(async () => { await Promise.resolve(); });

  const stats = gridProbe.latest?.stats as { sessions: number };
  expect(stats.sessions).toBe(5);
 });

  it('applies a URL search once without resetting later operator input', async () => {
  mocks.searchParams = new URLSearchParams('search=url-router');
  mocks.fetchNasInventory.mockResolvedValue({
   items: [],
   meta: { next_cursor: null, has_more: false, total: 0, page_size: 100, snapshot_at: '2026-08-22T00:00:00Z' },
  });
  render(<NasPage />);
  await act(async () => { await Promise.resolve(); });
  const search = screen.getByRole('searchbox');
  expect(search).toHaveValue('url-router');

  fireEvent.change(search, { target: { value: 'operator-entry' } });
  await act(async () => { await Promise.resolve(); });

   expect(search).toHaveValue('operator-entry');
  });

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Cover registry filters in the toolbar's active-filter indicator.
  // REASON  : Registry constraints changed inventory results without appearing in the Filter badge or clear-state affordance.
  // IMPACT  : NAS inventory filter-state visibility regression coverage.
  // REF     : NAS-UI-POLISH-2026-09-20
  it('includes registry constraints in the toolbar filter count', async () => {
   mocks.fetchNasInventory.mockResolvedValue({
    items: [],
    meta: { next_cursor: null, has_more: false, total: 0, page_size: 100, snapshot_at: '2026-09-20T00:00:00Z' },
   });

   render(<NasPage />);
   fireEvent.click(screen.getByRole('button', { name: 'Apply registry filter' }));

   expect(screen.getByRole('button', { name: 'Filter, 1 active' })).toBeInTheDocument();
  });

  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Cover the registry heading and bounded desktop search width.
  // REASON  : The full-width search bar erased hierarchy and made the inventory toolbar look unchanged.
  // IMPACT  : NAS inventory toolbar regression coverage.
  // REF     : NAS-UI-POLISH-VISIBLE-2026-09-20
  it('presents a bounded device registry toolbar on wide screens', () => {
   mocks.fetchNasInventory.mockResolvedValue({
    items: [],
    meta: { next_cursor: null, has_more: false, total: 0, page_size: 100, snapshot_at: '2026-09-20T00:00:00Z' },
   });

   render(<NasPage />);

   expect(screen.getByRole('heading', { name: 'Device registry' })).toBeInTheDocument();
   expect(screen.getByRole('searchbox')).toHaveClass('lg:max-w-2xl');
  });

  // [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Cover stale load-more responses after a new inventory search starts.
  // REASON  : The cursor request had no generation guard and could append an old page to the newer search result.
  // IMPACT  : NAS inventory correctness during concurrent pagination and search changes.
  // REF     : CNIAP-0155
  it('does not append a superseded load-more response after a new search', async () => {
   const staleLoadMore = deferred<NasInventoryPage>();
   mocks.fetchNasInventory
    .mockResolvedValueOnce({
     items: [{ id: 1, nasname: 'initial.example', shortname: 'Initial' } as NasRow],
     meta: { next_cursor: 1, has_more: true, total: 2, page_size: 1, snapshot_at: '2026-08-28T00:00:00Z' },
    })
    .mockReturnValueOnce(staleLoadMore.promise)
    .mockResolvedValueOnce(page('Fresh'));

   render(<NasPage />);
   await advanceDebounce();
   expect(screen.getByTestId('nas-rows')).toHaveTextContent('Initial');

   fireEvent.click(screen.getByRole('button', { name: 'Load more (1/2)' }));
   expect(mocks.fetchNasInventory).toHaveBeenCalledTimes(2);

   fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'e' } });
   await advanceDebounce();
   expect(mocks.fetchNasInventory).toHaveBeenCalledTimes(3);
   expect(screen.getByTestId('nas-rows')).toHaveTextContent('Fresh');

   await act(async () => {
    staleLoadMore.resolve(page('Stale'));
    await Promise.resolve();
   });

   expect(screen.getByTestId('nas-rows')).toHaveTextContent('Fresh');
   expect(screen.getByTestId('nas-rows')).not.toHaveTextContent('Stale');
  });
});
