// [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add client-side realtime reconciliation primitives for NAS telemetry.
// REASON  : The backend fan-out (nats_telemetry_consumer) now enforces
//           per-(nas, channel) monotonic ordering with a 2s skew tolerance;
//           the frontend needs the same watermark rule as defense-in-depth so
//           delayed frames from a second room or a reconnect replay cannot
//           overwrite fresher row state.
// IMPACT  : NAS live inventory updates (page.tsx WebSocket path).
// REF     : NAS-REALTIME-ORDERING-2026-08-21

import type { NasRow } from '../nas-inventory.types';

/** Tolerated producer clock skew before an older sample counts as stale. */
export const NAS_REALTIME_SKEW_TOLERANCE_MS = 2000;

/**
 * Parse a producer timestamp into epoch milliseconds.
 * Returns null for missing/invalid values — callers must fail open.
 */
export function parseEventTimestamp(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Stable watermark key for a telemetry frame. Returns null when the frame has
 * no NAS identity — such frames cannot be ordered and are always accepted.
 */
export function channelKeyOf(nasId: unknown, channel: unknown): string | null {
  if (nasId === null || nasId === undefined || nasId === '') return null;
  const ch =
    typeof channel === 'string' && channel.trim() !== ''
      ? channel.trim()
      : 'unknown';
  return `${String(nasId)}:${ch}`;
}

/**
 * Per-channel monotonic watermarks mirroring the backend guard:
 * - first sight of a key is always accepted;
 * - an event older than (watermark − skew) is dropped WITHOUT lowering the
 *   watermark;
 * - an event within the skew window is accepted but never regresses the mark;
 * - unusable timestamps fail open.
 */
export class NasChannelWatermarks {
  private readonly marks = new Map<string, number>();

  constructor(private readonly skewToleranceMs: number = NAS_REALTIME_SKEW_TOLERANCE_MS) {}

  /** Returns true when the event may be applied; false when it is stale. */
  accept(key: string | null, tsMs: number | null): boolean {
    if (key === null || tsMs === null) return true;
    const last = this.marks.get(key);
    if (last !== undefined && tsMs < last - this.skewToleranceMs) {
      return false;
    }
    if (last === undefined || tsMs > last) {
      this.marks.set(key, tsMs);
    }
    return true;
  }

  lastOf(key: string): number | undefined {
    return this.marks.get(key);
  }
}

// [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Reconcile typed memory/storage WebSocket updates, including null clears.
// REASON  : The realtime path ignored valid storage updates and retained stale values
//           when Rust explicitly reported discovery failure with null metrics.
// IMPACT  : NAS inventory/detail resource telemetry between polling refreshes.
// REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
export interface NasResourceTelemetryUpdate {
  memory_percent?: number | null;
  memory_metric_source?: string | null;
  memory_metric_reason?: string | null;
  storage_percent?: number | null;
  storage_size_bytes?: number | null;
  storage_metric_source?: string | null;
  storage_metric_reason?: string | null;
  storage_semantics?: string | null;
  snmp_profile_version?: string | null;
}

function hasOwn(data: NasResourceTelemetryUpdate, key: keyof NasResourceTelemetryUpdate): boolean {
  return Object.prototype.hasOwnProperty.call(data, key);
}

function mergePercent(current: number | null, update: unknown, present: boolean): number | null {
  if (!present) return current;
  if (update === null) return null;
  return typeof update === 'number' && Number.isFinite(update) && update >= 0 && update <= 100
    ? update
    : current;
}

function mergeStorageBytes(current: number | null, update: unknown, present: boolean): number | null {
  if (!present) return current;
  if (update === null) return null;
  return typeof update === 'number' && Number.isSafeInteger(update) && update >= 0
    ? update
    : current;
}

function mergeNullableText(
  current: string | null | undefined,
  update: unknown,
  present: boolean,
): string | null | undefined {
  if (!present) return current;
  if (update === null) return null;
  return typeof update === 'string' ? update : current;
}

export function mergeNasResourceTelemetry(
  nas: NasRow,
  data: NasResourceTelemetryUpdate,
): Pick<
  NasRow,
  | 'memory_percent'
  | 'memory_metric_source'
  | 'memory_metric_reason'
  | 'storage_percent'
  | 'storage_size_bytes'
  | 'storage_metric_source'
  | 'storage_metric_reason'
  | 'storage_semantics'
  | 'snmp_profile_version'
> {
  return {
    memory_percent: mergePercent(
      nas.memory_percent,
      data.memory_percent,
      hasOwn(data, 'memory_percent'),
    ),
    memory_metric_source: mergeNullableText(
      nas.memory_metric_source,
      data.memory_metric_source,
      hasOwn(data, 'memory_metric_source'),
    ),
    memory_metric_reason: mergeNullableText(
      nas.memory_metric_reason,
      data.memory_metric_reason,
      hasOwn(data, 'memory_metric_reason'),
    ),
    storage_percent: mergePercent(
      nas.storage_percent,
      data.storage_percent,
      hasOwn(data, 'storage_percent'),
    ),
    storage_size_bytes: mergeStorageBytes(
      nas.storage_size_bytes,
      data.storage_size_bytes,
      hasOwn(data, 'storage_size_bytes'),
    ),
    storage_metric_source: mergeNullableText(
      nas.storage_metric_source,
      data.storage_metric_source,
      hasOwn(data, 'storage_metric_source'),
    ),
    storage_metric_reason: mergeNullableText(
      nas.storage_metric_reason,
      data.storage_metric_reason,
      hasOwn(data, 'storage_metric_reason'),
    ),
    storage_semantics: mergeNullableText(
      nas.storage_semantics,
      data.storage_semantics,
      hasOwn(data, 'storage_semantics'),
    ),
    snmp_profile_version: mergeNullableText(
      nas.snmp_profile_version,
      data.snmp_profile_version,
      hasOwn(data, 'snmp_profile_version'),
    ),
  };
}
