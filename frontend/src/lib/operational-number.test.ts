import { describe, expect, it } from 'vitest';
import { formatBytes, formatOperationalNumber } from './formatters';
import { formatProfileRate } from '@/components/features/radius/profiles/profile-workspace.utils';

describe('Operational numeric presentation', () => {
 it('uses English grouping and decimal separators for both counts and byte labels', () => {
  expect(formatOperationalNumber(1127275)).toBe('1,127,275');
  expect(formatOperationalNumber(213.6)).toBe('213.6');
  expect(formatBytes(35.08 * 1024 * 1024)).toBe('35.08 MB');
  expect(formatBytes(1536)).toBe('1.5 KB');
  expect(formatBytes(0)).toBe('0 B');
  expect(formatProfileRate(12750000)).toBe('12.75 Mbps');
 });
 it('keeps absent and invalid counts distinct from measured zero', () => {
  expect(formatOperationalNumber(null)).toBe('—');
  expect(formatOperationalNumber(Number.NaN)).toBe('—');
  expect(formatOperationalNumber(0)).toBe('0');
 });
});
