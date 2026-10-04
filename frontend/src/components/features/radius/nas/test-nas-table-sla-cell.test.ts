// [2026-07-06] OpenCode
// CHANGE : Added unit coverage for SLA cell copy formatting and missing-data fallback.
// REASON : Ensure the redesigned Outage / SLA cell keeps sentence-case labels and stable accessibility text.
// IMPACT : NasTable UI copy, SLA formatting, and regression safety.
// REF : NAS-TABLE-SLA-UX-2026-07-06

import { describe, expect, it } from 'vitest';

import { formatNasSlaCell } from './NasTable';

describe('formatNasSlaCell', () => {
 it('identifies sub-target uptime as a breach without rounding away the difference', () => {
 const cell = formatNasSlaCell(99.899, 99.9);
 expect(cell.badge.label).toBe('Breached');
 expect(cell.valueLabel).toBe('99.899%');
 });
 it('formats at-risk SLA copy with clear target context', () => {
 const cell = formatNasSlaCell(99.8, 99.9);

 expect(cell.badge.label).toBe('Breached');
 expect(cell.badge.color).toBe('danger');
 expect(cell.valueLabel).toBe('99.800%');
 expect(cell.periodLabel).toBe('24h');
 expect(cell.targetLabel).toBe('target 99.9%');
 expect(cell.contextLabel).toBe('24h window · target 99.9%');
 expect(cell.ariaLabel).toContain('Breached SLA');
 });

 it('formats missing SLA data without leaking stale values', () => {
 const cell = formatNasSlaCell(null);

 expect(cell.badge.label).toBe('N/A');
 expect(cell.badge.color).toBe('neutral');
 expect(cell.valueLabel).toBe('---');
 expect(cell.periodLabel).toBe('24h');
 expect(cell.targetLabel).toBe('target 99.9%');
 expect(cell.contextLabel).toBe('24h window · target 99.9%');
 expect(cell.ariaLabel).toContain('SLA unavailable');
 });
});
