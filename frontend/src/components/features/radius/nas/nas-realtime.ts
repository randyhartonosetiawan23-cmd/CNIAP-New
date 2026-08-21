// [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add client-side realtime reconciliation primitives for NAS telemetry.
// REASON  : The backend fan-out (nats_telemetry_consumer) now enforces
//           per-(nas, channel) monotonic ordering with a 2s skew tolerance;
//           the frontend needs the same watermark rule as defense-in-depth so
//           delayed frames from a second room or a reconnect replay cannot
//           overwrite fresher row state.
// IMPACT  : NAS live inventory updates (page.tsx WebSocket path).
// REF     : NAS-REALTIME-ORDERING-2026-08-21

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
