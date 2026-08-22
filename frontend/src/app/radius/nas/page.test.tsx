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
}));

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
vi.mock('@/hooks/useWebSocket', () => ({ useWebSocket: () => ({ isConnected: false }) }));
vi.mock('@/services/radius-api', () => ({
 fetchNasInventory: mocks.fetchNasInventory,
 getNasTelemetrySummary: mocks.getNasTelemetrySummary,
 getNetworkUsageTrends: mocks.getNetworkUsageTrends,
 getAuthLogs: mocks.getAuthLogs,
 exportNasXlsx: vi.fn(),
}));
vi.mock('@/services/nas-outage-api', () => ({ getNasSlaBulk: mocks.getNasSlaBulk }));
vi.mock('@/components/features/radius/nas/NasTable', () => ({
 NasTable: ({ data }: { data: NasRow[] }) => <div data-testid="nas-rows">{data.map((row) => row.shortname).join(',')}</div>,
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
vi.mock('@/components/features/radius/nas/NasFilterPanel', () => ({ NasFilterPanel: () => null }));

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
});

afterEach(() => {
 vi.useRealTimers();
});

describe('NasPage inventory lifecycle', () => {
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
});
