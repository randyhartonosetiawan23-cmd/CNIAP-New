import type { ActiveSession, AccountingRecord, PostAuthLog, CoAAudit } from '@/services/radius-api';
import type { HotspotDevice } from '@/services/hotspot-api';
import { formatBytes, formatDuration, formatTimestamp } from '@/lib/formatters';

export type SessionDataState = 'loading' | 'ready' | 'error' | 'idle';
export type SessionDevice = HotspotDevice & { device_type?: string; is_randomized?: boolean };
export type SessionRecord =
  | { kind: 'active'; data: ActiveSession; observedAt?: number }
  | { kind: 'history'; data: AccountingRecord; observedAt?: number }
  | { kind: 'auth'; data: PostAuthLog; observedAt?: number }
  | { kind: 'device'; data: SessionDevice; observedAt?: number }
  | { kind: 'coa'; data: CoAAudit; observedAt?: number };

export function sessionIdentity(session: ActiveSession): string {
  return JSON.stringify([session.nas_ip_address, session.username, session.acct_session_id,
    session.acct_start_time, session.framed_ip_address, session.mac_address ?? null]);
}

export function sessionBytes(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? formatBytes(value) : 'Not recorded';
}

export function sessionDuration(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? formatDuration(value) : 'Not recorded';
}

export function recordedTotal<T>(rows: T[], field: keyof T): number | null {
  const values = rows.map((row) => row[field]).filter((value): value is T[keyof T] & number => typeof value === 'number' && Number.isFinite(value) && value >= 0);
  return rows.length > 0 && values.length === 0 ? null : values.reduce((total, value) => total + value, 0);
}

export function sessionTimestamp(value: string | Date | null | undefined): string {
  if (!value) return 'Not recorded';
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? formatTimestamp(date) : 'Not recorded';
}

export function authOutcome(log: Pick<PostAuthLog, 'reply_category' | 'is_success'>): 'Accepted' | 'Rejected' | 'Challenge' | 'Unknown' {
  if (log.reply_category === 'Access-Accept') return 'Accepted';
  if (log.reply_category === 'Access-Reject') return 'Rejected';
  if (log.reply_category === 'Challenge') return 'Challenge';
  return log.is_success === true ? 'Accepted' : 'Unknown';
}

export const deviceTypeLabels = {
  access_point: 'Access point', iot: 'IoT', phone: 'Phone', tablet: 'Tablet', laptop: 'Laptop',
  pc: 'Desktop / PC', printer: 'Printer', camera: 'IP camera', unknown: 'Unknown',
};
export type SessionDeviceType = keyof typeof deviceTypeLabels;
export function deviceType(value: unknown): SessionDeviceType {
  return typeof value === 'string' && Object.hasOwn(deviceTypeLabels, value) ? value as SessionDeviceType : 'unknown';
}

export function sessionCsv(headers: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  const escape = (value: string | number | boolean | null | undefined) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  return [headers, ...rows].map((row) => row.map(escape).join(',')).join('\r\n');
}

export function downloadSessionCsv(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]): void {
  const url = URL.createObjectURL(new Blob([sessionCsv(headers, rows)], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => { URL.revokeObjectURL(url); anchor.remove(); }, 100);
}

export function sessionContextHref(path: string): string {
  const base = (import.meta.env.VITE_BASE_PATH || '/cniap').replace(/\/$/, '');
  return `${base}${path}`;
}
