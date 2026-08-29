// [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Lock client-side per-channel monotonic reconciliation semantics.
// REASON  : Mirrors the backend nats_telemetry_consumer guard so delayed or
//           replayed WebSocket frames cannot overwrite fresher NAS row state.
// IMPACT  : nas-realtime.ts watermark contract.
// REF     : NAS-REALTIME-ORDERING-2026-08-21

import { describe, expect, it } from 'vitest';

import type { NasRow } from '../nas-inventory.types';
import {
  NasChannelWatermarks,
  channelKeyOf,
  mergeNasResourceTelemetry,
  parseEventTimestamp,
} from './nas-realtime';

const T0 = Date.parse('2026-08-21T00:00:10.000Z');
const T_OLDER = Date.parse('2026-08-21T00:00:03.000Z'); // 7s behind → stale
const T_PROBE = Date.parse('2026-08-21T00:00:07.500Z'); // proves watermark kept
const T_SKEW = Date.parse('2026-08-21T00:00:09.000Z'); // 1s behind → tolerated

describe('parseEventTimestamp', () => {
  it('parses ISO strings and epoch numbers', () => {
    expect(parseEventTimestamp('2026-08-21T00:00:10Z')).toBe(T0);
    expect(parseEventTimestamp(T0)).toBe(T0);
  });

  it('fails open on unusable values', () => {
    expect(parseEventTimestamp(undefined)).toBeNull();
    expect(parseEventTimestamp('')).toBeNull();
    expect(parseEventTimestamp('not-a-date')).toBeNull();
    expect(parseEventTimestamp(Number.NaN)).toBeNull();
  });
});

describe('channelKeyOf', () => {
  it('builds nas:channel keys and defaults the channel', () => {
    expect(channelKeyOf(42, 'snmp')).toBe('42:snmp');
    expect(channelKeyOf('42', 'trap')).toBe('42:trap');
    expect(channelKeyOf(42, undefined)).toBe('42:unknown');
  });

  it('returns null without a NAS identity', () => {
    expect(channelKeyOf(null, 'snmp')).toBeNull();
    expect(channelKeyOf(undefined, 'snmp')).toBeNull();
    expect(channelKeyOf('', 'snmp')).toBeNull();
  });
});

describe('NasChannelWatermarks', () => {
  it('accepts the first event then drops older-beyond-skew without lowering the mark', () => {
    const wm = new NasChannelWatermarks();
    const key = '7:snmp';

    expect(wm.accept(key, T0)).toBe(true);
    expect(wm.accept(key, T_OLDER)).toBe(false);
    // The dropped event must not have lowered the watermark.
    expect(wm.accept(key, T_PROBE)).toBe(false);
    expect(wm.lastOf(key)).toBe(T0);
    // Within skew → accepted, watermark unchanged (never regresses).
    expect(wm.accept(key, T_SKEW)).toBe(true);
    expect(wm.lastOf(key)).toBe(T0);
  });

  it('advances the watermark for newer events', () => {
    const wm = new NasChannelWatermarks();
    const key = '7:snmp';
    wm.accept(key, T0);
    const newer = T0 + 5_000;
    expect(wm.accept(key, newer)).toBe(true);
    expect(wm.lastOf(key)).toBe(newer);
    expect(wm.accept(key, T0)).toBe(false); // now clearly stale
  });

  it('orders channels independently', () => {
    const wm = new NasChannelWatermarks();
    wm.accept('7:snmp', T0);
    // Older than the snmp watermark but first sight of the trap channel.
    expect(wm.accept('7:trap', T_OLDER)).toBe(true);
  });

  it('fails open for missing keys or unusable timestamps', () => {
    const wm = new NasChannelWatermarks();
    expect(wm.accept(null, T0)).toBe(true);
    expect(wm.accept('7:snmp', null)).toBe(true);
  });
});

describe('mergeNasResourceTelemetry', () => {
  const nas = {
    memory_percent: 80,
    memory_metric_source: 'catalog',
    memory_metric_reason: 'old-memory-reason',
    storage_percent: 70,
    storage_size_bytes: 1_024,
    storage_metric_source: 'catalog',
    storage_metric_reason: 'old-storage-reason',
    storage_semantics: 'legacy',
    snmp_profile_version: 'legacy-v0',
  } as NasRow;

  it('applies verified storage values and provenance from a realtime update', () => {
    expect(
      mergeNasResourceTelemetry(nas, {
        memory_percent: 4.75,
        memory_metric_source: 'host_resources_discovery',
        memory_metric_reason: null,
        storage_percent: 21.5,
        storage_size_bytes: 134_217_728,
        storage_metric_source: 'host_resources_discovery',
        storage_metric_reason: null,
        storage_semantics: 'aggregate_fixed_disk',
        snmp_profile_version: 'host-resources-v1',
      }),
    ).toEqual({
      memory_percent: 4.75,
      memory_metric_source: 'host_resources_discovery',
      memory_metric_reason: null,
      storage_percent: 21.5,
      storage_size_bytes: 134_217_728,
      storage_metric_source: 'host_resources_discovery',
      storage_metric_reason: null,
      storage_semantics: 'aggregate_fixed_disk',
      snmp_profile_version: 'host-resources-v1',
    });
  });

  it('honors explicit null clears and rejects malformed resource values', () => {
    const cleared = mergeNasResourceTelemetry(nas, {
      memory_percent: null,
      memory_metric_source: null,
      storage_percent: null,
      storage_size_bytes: null,
      storage_metric_source: null,
    });
    expect(cleared.memory_percent).toBeNull();
    expect(cleared.storage_percent).toBeNull();
    expect(cleared.storage_size_bytes).toBeNull();

    const invalid = mergeNasResourceTelemetry(nas, {
      memory_percent: 101,
      storage_percent: -1,
      storage_size_bytes: -1,
    });
    expect(invalid.memory_percent).toBe(80);
    expect(invalid.storage_percent).toBe(70);
    expect(invalid.storage_size_bytes).toBe(1_024);
  });
});
