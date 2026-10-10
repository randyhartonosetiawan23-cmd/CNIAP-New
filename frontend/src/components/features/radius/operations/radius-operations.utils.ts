import type { UserDevice } from '@/services/radius-api';

export function formatOperationalBytes(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value < 0) return '—';
  if (value === 0) return '0 B';
  const index = Math.min(4, Math.floor(Math.log(value) / Math.log(1024)));
  return `${(value / 1024 ** index).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${['B','KiB','MiB','GiB','TiB'][index]}`;
}
export function formatOperationalDate(value: string | null | undefined): string {
  if (!value || !Number.isFinite(new Date(value).getTime())) return 'Not recorded';
  return new Date(value).toLocaleString();
}
export function formatAccountRate(value: number | null | undefined): string {
  return value == null || !Number.isFinite(value) ? 'Not set on account' : `${(value / 1000).toLocaleString(undefined, { maximumFractionDigits: 3 })} Mbps`;
}
export function readQuotaNumber(value: unknown, ...keys: string[]): number | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  for (const key of keys) {
    const raw = data[key]; if (raw == null || raw === '') continue;
    const number = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
    if (Number.isFinite(number) && number >= 0) return number;
  }
  return null;
}
export function latestDeviceObservation(devices: UserDevice[] | undefined): string | null {
  const values = (devices ?? []).map(device => device.last_seen).filter((value): value is string => !!value && Number.isFinite(new Date(value).getTime()));
  return values.sort((a,b) => new Date(b).getTime() - new Date(a).getTime())[0] ?? null;
}
export function csvDownload(headers: string[], rows: unknown[][], name: string) {
  const cell = (value: unknown) => `"${String(value ?? '').replace(/"/g,'""')}"`;
  const blob = new Blob(['\uFEFF' + [headers, ...rows].map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob), anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 150);
}
export function workspaceSync(queries: { isError: boolean; isFetching: boolean; dataUpdatedAt: number }[]) {
  const stamps = queries.map(query => query.dataUpdatedAt);
  return { healthy: queries.some(query => query.isError) ? false : stamps.every(Boolean) ? true : null, refreshing: queries.some(query => query.isFetching), lastSync: stamps.every(Boolean) ? new Date(Math.min(...stamps)).toLocaleTimeString('en-GB', { hour12: false }) : 'Never' };
}
