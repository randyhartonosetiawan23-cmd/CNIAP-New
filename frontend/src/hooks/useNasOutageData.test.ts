// [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add cache-key regression coverage for paginated outage/event queries.
// REASON  : Different pages and limits previously shared one TanStack Query cache entry.
// IMPACT  : NAS audit timeline pagination and event diagnostics.
// REF     : NAS-OUTAGE-QUERY-KEYS-2026-07-20

import { describe, expect, it } from 'vitest';
import { nasOutageKeys } from './useNasOutageData';

describe('nasOutageKeys', () => {
 it('includes pagination in outage-list keys', () => {
  expect(nasOutageKeys.list(7, 1, 20)).not.toEqual(nasOutageKeys.list(7, 2, 20));
  expect(nasOutageKeys.list(7, 1, 20)).not.toEqual(nasOutageKeys.list(7, 1, 50));
 });

 it('includes limit in status-event keys', () => {
  expect(nasOutageKeys.events(7, 50)).not.toEqual(nasOutageKeys.events(7, 100));
 });
});
