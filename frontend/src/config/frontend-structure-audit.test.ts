// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add strict route-governance regression coverage.
// REASON  : React Router links and intentional operational routes were incorrectly reported as orphaned.
// IMPACT  : Frontend structure-audit test coverage only.
// REF     : UI-AUDIT-ORPHAN-ROUTES-2026-09-16

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('frontend structure audit', () => {
  it('classifies every static route and standard page structure', () => {
    const result = spawnSync(process.execPath, ['tools/frontend-structure-audit.mjs', '--strict'], {
      cwd: process.cwd(),
      encoding: 'utf8',
    });

    expect(result.status, result.stdout + result.stderr).toBe(0);

    const report = readFileSync(
      resolve(process.cwd(), '../obsidian/04-Frontend-Internal/STRUCTURE_INTEGRATION_AUDIT.md'),
      'utf8',
    );
    expect(report).toContain('- Orphan routes: 0');
    expect(report).toContain('- Structural violations: 0');
  });
});
