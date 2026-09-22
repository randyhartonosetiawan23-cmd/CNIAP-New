// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add a regression contract for stable enterprise interactions.
// REASON  : Interactive scale and rotate transforms caused layout jitter and inconsistent control behavior across dense screens.
// IMPACT  : Frontend interaction styling validation only; click handlers and data flows remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sourceRoot = resolve(process.cwd(), 'src');

function productionSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return productionSourceFiles(path);
    if (!/\.(ts|tsx)$/.test(entry.name) || /\.(test|spec)\.(ts|tsx)$/.test(entry.name)) return [];
    return [path];
  });
}

describe('interaction consistency contract', () => {
  it('does not resize or rotate controls and interactive content on hover or press', () => {
    for (const filePath of productionSourceFiles(sourceRoot)) {
      const contents = readFileSync(filePath, 'utf8');
      expect(contents).not.toMatch(/(?:hover|active|group-hover(?:\/[\w-]+)?):(?:scale|rotate)(?:-[\w\[\]./%-]+)?/);
      expect(contents).not.toMatch(/while(?:Hover|Tap)\s*=\s*\{\{[^}]*\b(?:scale|rotate)\b/);
      expect(contents).not.toMatch(/(?:^|[\s"'])scale-[\w\[\]./%-]+/m);
    }
  });

  it('uses property-specific transitions instead of transition-all', () => {
    for (const filePath of productionSourceFiles(sourceRoot)) {
      const sourceWithoutComments = readFileSync(filePath, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g, '');
      expect(sourceWithoutComments).not.toContain('transition-all');
    }
  });

  it('matches transition utilities to stateful opacity and transform changes', () => {
    const statefulLayoutClass = /(?:hover|active|focus(?:-within|-visible)?|group-hover(?:\/[\w-]+)?|group-focus(?:-within)?(?:\/[\w-]+)?|data-\[[^\]]+\]):(?:opacity|translate|scale|rotate)-[\w[\]./%-]+/;

    for (const filePath of productionSourceFiles(sourceRoot)) {
      const sourceWithoutComments = readFileSync(filePath, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g, '');

      for (const line of sourceWithoutComments.split(/\r?\n/)) {
        if (!line.includes('transition-colors') || !statefulLayoutClass.test(line)) continue;

        if (/(?:hover|active|focus(?:-within|-visible)?|group-hover(?:\/[\w-]+)?|group-focus(?:-within)?(?:\/[\w-]+)?|data-\[[^\]]+\]):opacity-/.test(line)) {
          expect(line).toMatch(/transition-(?:opacity|\[[^\]]*opacity[^\]]*\])/);
        }

        if (/(?:hover|active|focus(?:-within|-visible)?|group-hover(?:\/[\w-]+)?|group-focus(?:-within)?(?:\/[\w-]+)?|data-\[[^\]]+\]):(?:translate|scale|rotate)-/.test(line)) {
          expect(line).toMatch(/transition-(?:transform|\[[^\]]*(?:transform|translate|scale|rotate)[^\]]*\])/);
        }
      }
    }
  });
});
